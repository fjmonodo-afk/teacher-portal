// Supabase Edge Function: ai-proxy
// Проверяет JWT пользователя, контролирует дневной лимит и безопасно проксирует запросы к Gemini API.
//
// Секреты (задаются в Supabase Dashboard -> Edge Functions -> Secrets или через CLI):
//   GEMINI_API_KEY       — ваш серверный ключ Google AI Studio
//   DAILY_AI_LIMIT       — дневной лимит запросов на одного учителя (по умолчанию 40)
//   GEMINI_MODEL         — модель Gemini (по умолчанию gemini-2.5-flash)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const authHeader = req.headers.get('Authorization') ?? '';

    if (!authHeader.startsWith('Bearer ')) {
      return jsonResponse({ ok: false, error: 'Требуется авторизация в личном кабинете' }, 401);
    }

    // 1. Проверяем JWT пользователя через Supabase Auth
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: authErr } = await userClient.auth.getUser();
    if (authErr || !userData?.user) {
      return jsonResponse({ ok: false, error: 'Сессия истекла — войдите в аккаунт заново' }, 401);
    }
    const userId = userData.user.id;

    // 2. Разбираем тело запроса
    const payload = await req.json();
    const systemPrompt = typeof payload.systemPrompt === 'string' ? payload.systemPrompt : '';
    const contents = Array.isArray(payload.contents) ? payload.contents : [];
    const personalKey = typeof payload.userApiKey === 'string' ? payload.userApiKey.trim() : '';

    if (!contents.length) {
      return jsonResponse({ ok: false, error: 'Пустой запрос к ИИ' }, 400);
    }

    const dailyLimit = Math.max(1, Number(Deno.env.get('DAILY_AI_LIMIT') ?? '40'));
    const modelName = (Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash').trim();

    let apiKeyToUse = personalKey;
    let remaining: number | null = null;

    // 3. Если используется общий серверный ключ — проверяем и инкрементируем дневной лимит
    if (!apiKeyToUse) {
      apiKeyToUse = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();
      if (!apiKeyToUse) {
        return jsonResponse({
          ok: false,
          error: 'На сервере не задан GEMINI_API_KEY. Укажите личный API-ключ в настройках аккаунта или добавьте секрет GEMINI_API_KEY в Supabase.',
        }, 503);
      }

      if (supabaseServiceKey) {
        const adminClient = createClient(supabaseUrl, supabaseServiceKey);
        const todayIso = new Date().toISOString().slice(0, 10);

        const { data: usageRow } = await adminClient
          .from('ai_usage_daily')
          .select('request_count')
          .eq('user_id', userId)
          .eq('usage_date', todayIso)
          .maybeSingle();

        const currentCount = usageRow?.request_count ?? 0;
        if (currentCount >= dailyLimit) {
          return jsonResponse({
            ok: false,
            error: `Дневной лимит ИИ (${dailyLimit} запросов) исчерпан. Вы можете указать свой бесплатный Gemini API-ключ в настройках личного кабинета.`,
            remaining: 0,
            limit: dailyLimit,
          }, 429);
        }

        const nextCount = currentCount + 1;
        await adminClient.from('ai_usage_daily').upsert({
          user_id: userId,
          usage_date: todayIso,
          request_count: nextCount,
        }, { onConflict: 'user_id,usage_date' });
        remaining = Math.max(0, dailyLimit - nextCount);
      }
    }

    // 4. Запрос в Google Gemini API
    const geminiBody: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature: 0.65,
        maxOutputTokens: 2048,
      },
    };
    if (systemPrompt) {
      geminiBody.systemInstruction = { parts: [{ text: systemPrompt }] };
    }

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKeyToUse)}`;
    const geminiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(geminiBody),
    });

    const geminiJson = await geminiRes.json();
    if (!geminiRes.ok) {
      const errMsg = geminiJson?.error?.message || `HTTP ${geminiRes.status}`;
      return jsonResponse({ ok: false, error: errMsg, raw: geminiJson }, geminiRes.status);
    }

    const parts = geminiJson?.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .map((p: { text?: string }) => (typeof p?.text === 'string' ? p.text : ''))
      .filter(Boolean)
      .join('\n')
      .trim();

    if (!text) {
      return jsonResponse({ ok: false, error: 'ИИ вернул пустой ответ', raw: geminiJson }, 502);
    }

    return jsonResponse({ ok: true, text, remaining, limit: dailyLimit });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return jsonResponse({ ok: false, error: msg }, 500);
  }
});
