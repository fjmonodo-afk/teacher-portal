# Портал учителя (v21 • Vite + Supabase: личные кабинеты, PostgreSQL RLS и ИИ-шлюз)

Многопользовательский портал расписания, КТП, электронного журнала (ФО / СОР / СОЧ), отчётов и ИИ-методиста.

## Что нового в v21 (Этап 4)
- **Личные кабинеты учителей (Supabase Auth):** вход по почте/паролю и через Google OAuth.
- **Изоляция данных в PostgreSQL (Row Level Security):** таблицы `teacher_profiles`, `portal_workspaces`, `journal_entries` и `ai_usage_daily` — каждый педагог имеет доступ строго к своим классам и оценкам.
- **Точечная синхронизация журнала:** при изменении оценки на телефоне или ПК обновляется только конкретный урок (`journal_key`), без перезаписи всей базы.
- **Автомиграция при первом входе:** если в браузере уже есть твоя старая база из v19/v20/GAS, при первом входе в новый аккаунт Supabase она переносится в него автоматически.
- **Серверный ИИ-шлюз (`supabase/functions/ai-proxy`):** хранит общий `GEMINI_API_KEY` на сервере с дневной квотой (по умолчанию 40 запросов/день на учителя), плюс каждый педагог при желании может вписать свой личный ключ Gemini в настройках кабинета.

## Быстрый запуск Supabase (10 минут)

1. Создай бесплатный проект на [supabase.com](https://supabase.com).
2. Открой **SQL Editor → New query**, вставь содержимое файла `supabase/schema.sql` и нажми **Run**.
3. В Supabase открой **Project Settings → API** и скопируй:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public** ключ (`eyJhbGci...`)
4. В репозитории GitHub открой **Settings → Secrets and variables → Actions → New repository secret** и добавь два секрета:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. В Supabase открой **Authentication → URL Configuration** и добавь в **Site URL** и **Redirect URLs** адрес своего сайта GitHub Pages (`https://<логин>.github.io/teacher-portal/`).
6. *(Для ИИ-методиста)* Разверни Edge Function `supabase/functions/ai-proxy/index.ts` в Supabase (через Dashboard → Edge Functions или Supabase CLI) и добавь секрет `GEMINI_API_KEY` в **Edge Functions → Secrets**.
