// Личные кабинеты Supabase: авторизация (Email + Google), точечная синхронизация PostgreSQL (RLS) и единый ИИ-шлюз
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL_KEY = 'portal_supabase_url_v1';
const SUPABASE_ANON_KEY = 'portal_supabase_anon_v1';
const PERSONAL_GEMINI_KEY_STORAGE = 'portal_personal_gemini_key_v1';
const PERSONAL_GEMINI_MODEL_STORAGE = 'portal_personal_gemini_model_v1';

function getUserCloudUpdatedKey(userId) {
  return userId ? `${PORTAL_CLOUD_UPDATED_KEY}__${userId}` : PORTAL_CLOUD_UPDATED_KEY;
}

function parseAuthHashParams() {
  const h = String(window.location.hash || '');
  if (!h || h.length < 2) return {};
  const raw = h.startsWith('#') ? h.slice(1) : h;
  const params = new URLSearchParams(raw);
  const obj = {};
  for (const [k, v] of params.entries()) {
    obj[k] = v;
  }
  return obj;
}

function scrubUrlAuthHashIfPresent() {
  try {
    if (window.location.hash && /access_token=|refresh_token=|error_description=/i.test(window.location.hash)) {
      const cleanUrl = window.location.pathname + window.location.search;
      window.history.replaceState(null, '', cleanUrl);
    }
  } catch (_) {}
}

const ENV_SUPABASE_URL = (import.meta.env?.VITE_SUPABASE_URL || '').trim();
const ENV_SUPABASE_ANON = (import.meta.env?.VITE_SUPABASE_ANON_KEY || '').trim();

let _sbClient = null;
let _sbClientSignature = '';
let _sbSession = null;
let _sbUser = null;
let _sbSyncInFlight = false;
let _lastSyncedJournalSnapshots = new Map();
let _authModalTab = 'login';

function getSupabaseConfig() {
  const localUrl = (localStorage.getItem(SUPABASE_URL_KEY) || '').trim();
  const localAnon = (localStorage.getItem(SUPABASE_ANON_KEY) || '').trim();
  const url = localUrl || ENV_SUPABASE_URL;
  const anonKey = localAnon || ENV_SUPABASE_ANON;
  return {
    url,
    anonKey,
    isFromEnv: !localUrl && Boolean(ENV_SUPABASE_URL),
    configured: Boolean(url && anonKey),
  };
}

function getSupabaseClient() {
  const cfg = getSupabaseConfig();
  if (!cfg.configured) return null;
  const sig = `${cfg.url}__${cfg.anonKey}`;
  if (_sbClient && _sbClientSignature === sig) return _sbClient;
  _sbClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  _sbClientSignature = sig;
  return _sbClient;
}

function isSupabaseConfigured() {
  return getSupabaseConfig().configured;
}

function isSupabaseSignedIn() {
  return Boolean(_sbUser && _sbSession);
}

function getCurrentAuthUser() {
  return _sbUser;
}

function getPersonalGeminiKey() {
  return (localStorage.getItem(PERSONAL_GEMINI_KEY_STORAGE) || '').trim();
}

function getPersonalGeminiModel() {
  return (localStorage.getItem(PERSONAL_GEMINI_MODEL_STORAGE) || 'gemini-2.5-flash').trim();
}

function snapshotSyncedJournalMap(journalRecords) {
  _lastSyncedJournalSnapshots = new Map();
  Object.entries(journalRecords || {}).forEach(([jKey, recMap]) => {
    _lastSyncedJournalSnapshots.set(jKey, JSON.stringify(recMap || {}));
  });
}

function buildWorkspaceJsonForSupabase() {
  return {
    lessons: state.lessons,
    rosters: state.rosters,
    sorSochConfigs: state.sorSochConfigs,
    lessonMaterials: state.lessonMaterials,
    lessonNotesByDate: state.lessonNotesByDate,
    completedByDate: state.completedByDate,
    edumarkSyncedByDate: state.edumarkSyncedByDate,
    ktpOffsets: state.ktpOffsets,
    customKtp: state.customKtp,
    ktpCourseMeta: state.ktpCourseMeta,
    notesMigratedToDate: state.notesMigratedToDate,
    completedMigratedToDate: state.completedMigratedToDate,
    sorGradesMigrated: state.sorGradesMigrated,
    bellEnabled: state.bellEnabled,
    driveFiles: state.driveFiles,
    aiReflections: state.aiReflections,
    aiSources: state.aiSources,
    showGaps: state.showGaps,
  };
}

function hasMeaningfulLocalData() {
  const hasGrades = state.journalRecords && Object.keys(state.journalRecords).length > 0;
  const hasRoster = state.rosters && Object.values(state.rosters).some(arr => Array.isArray(arr) && arr.length > 0);
  const hasMaterials = state.lessonMaterials && Object.keys(state.lessonMaterials).length > 0;
  const hasNotes = state.lessonNotesByDate && Object.keys(state.lessonNotesByDate).length > 0;
  const hasCustomKtp = state.customKtp && Object.keys(state.customKtp).length > 0;
  const hasProfile = state.profile && state.profile.fullName && state.profile.fullName !== 'Учитель';
  return Boolean(hasGrades || hasRoster || hasMaterials || hasNotes || hasCustomKtp || hasProfile);
}

// ==========================================
// ТОЧЕЧНОЕ СОХРАНЕНИЕ И ЗАГРУЗКА (SUPABASE POSTGRESQL + RLS)
// ==========================================
async function supabaseSaveWorkspace(opts = {}) {
  const sb = getSupabaseClient();
  if (!sb || !_sbUser) {
    if (!opts.silent) {
      openAuthModal('login');
      showToast('Войдите в личный кабинет для синхронизации');
    }
    return false;
  }
  if (!navigator.onLine) {
    setCloudStatus('Офлайн — отправлю при появлении сети');
    return false;
  }
  if (_sbSyncInFlight) return false;
  _sbSyncInFlight = true;
  if (typeof flushPendingSaveState === 'function') flushPendingSaveState();
  setCloudStatus('Синхронизация (Supabase)...');

  try {
    const userId = _sbUser.id;
    const p = getTeacherProfile();

    // 1. Сохраняем профиль педагога
    const profileRow = {
      user_id: userId,
      full_name: p.fullName,
      short_name: p.shortName,
      school_name: p.schoolName,
      city: p.city,
      academic_year: p.academicYear,
      subjects: p.subjects,
      quarters: p.quarters,
      onboarding_done: Boolean(state.profile?.onboardingDone),
    };
    const { error: profErr } = await sb
      .from('teacher_profiles')
      .upsert(profileRow, { onConflict: 'user_id' });
    if (profErr) throw profErr;

    // 2. Сохраняем рабочее пространство (без массива оценок — он синхронизируется точечно ниже)
    const { error: wsErr } = await sb
      .from('portal_workspaces')
      .upsert({
        user_id: userId,
        state_json: buildWorkspaceJsonForSupabase(),
      }, { onConflict: 'user_id' });
    if (wsErr) throw wsErr;

    // 3. Точечная синхронизация журнала: отправляем ТОЛЬКО изменённые уроки (journal_key)
    const curRecords = state.journalRecords || {};
    const changedRows = [];
    const deletedKeys = [];
    const forceFullJournal = Boolean(opts.fullJournal || _lastSyncedJournalSnapshots.size === 0);

    Object.entries(curRecords).forEach(([jKey, recMap]) => {
      const serialized = JSON.stringify(recMap || {});
      if (forceFullJournal || _lastSyncedJournalSnapshots.get(jKey) !== serialized) {
        changedRows.push({
          user_id: userId,
          journal_key: jKey,
          records: recMap || {},
        });
      }
    });

    if (!forceFullJournal) {
      _lastSyncedJournalSnapshots.forEach((_, oldKey) => {
        if (!Object.prototype.hasOwnProperty.call(curRecords, oldKey)) {
          deletedKeys.push(oldKey);
        }
      });
    }

    // Батчами по 100 строк (на случай первой миграции большого журнала)
    for (let i = 0; i < changedRows.length; i += 100) {
      const batch = changedRows.slice(i, i + 100);
      const { error: jErr } = await sb
        .from('journal_entries')
        .upsert(batch, { onConflict: 'user_id,journal_key' });
      if (jErr) throw jErr;
    }

    if (deletedKeys.length > 0) {
      const { error: delErr } = await sb
        .from('journal_entries')
        .delete()
        .eq('user_id', userId)
        .in('journal_key', deletedKeys);
      if (delErr) throw delErr;
    }

    snapshotSyncedJournalMap(curRecords);
    const nowIso = new Date().toISOString();
    localStorage.setItem(PORTAL_CLOUD_UPDATED_KEY, nowIso);
    markCloudDirty(false);
    const timeLabel = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    const deltaInfo = changedRows.length > 0 ? ` • ур.: ${changedRows.length}` : '';
    setCloudStatus(`Supabase: сохранено в ${timeLabel}${deltaInfo}`);
    if (!opts.silent) {
      showToast(`☁️ Сохранено в личный кабинет (${changedRows.length ? `обновлено уроков: ${changedRows.length}` : 'профиль и настройки'})`);
    }
    return true;
  } catch (err) {
    setCloudStatus('Ошибка Supabase: ' + (err?.message || String(err)));
    if (!opts.silent) showToast('❌ Ошибка сохранения: ' + (err?.message || String(err)));
    return false;
  } finally {
    _sbSyncInFlight = false;
  }
}

async function supabaseLoadWorkspace(opts = {}) {
  const sb = getSupabaseClient();
  if (!sb || !_sbUser) {
    if (!opts.silent) openAuthModal('login');
    return false;
  }
  setCloudStatus('Загрузка из Supabase...');

  try {
    const userId = _sbUser.id;
    if (typeof setActiveStorageUser === 'function') {
      setActiveStorageUser(userId);
    }
    const uKey = getActiveStorageKey();
    const uUpdatedKey = getUserCloudUpdatedKey(userId);

    const [profRes, wsRes, jRes] = await Promise.all([
      sb.from('teacher_profiles').select('*').eq('user_id', userId).maybeSingle(),
      sb.from('portal_workspaces').select('state_json, updated_at').eq('user_id', userId).maybeSingle(),
      sb.from('journal_entries').select('journal_key, records, updated_at').eq('user_id', userId),
    ]);

    if (profRes.error) throw profRes.error;
    if (wsRes.error) throw wsRes.error;
    if (jRes.error) throw jRes.error;

    const remoteProfile = profRes.data;
    const remoteWs = wsRes.data;
    const remoteJournalRows = Array.isArray(jRes.data) ? jRes.data : [];
    const hasRemoteData = Boolean(remoteProfile || remoteWs || remoteJournalRows.length > 0);

    // Если в облаке по этому аккаунту ещё нет данных — стартуем с чистого рабочего пространства учителя
    if (!hasRemoteData) {
      resetInMemoryStateToEmpty();
      const metaName = _sbUser.user_metadata?.full_name || _sbUser.user_metadata?.name || '';
      if (metaName) {
        state.profile.fullName = metaName;
        state.profile.shortName = makeShortTeacherName(metaName);
      }
      saveState();
      applyProfileToUI();
      updateSidebarCounters();
      renderAll();
      renderDriveRepository();
      populateAiLessonSelector();
      renderAiMemoryList();
      renderAiSourcesList();
      markCloudDirty(false);
      setCloudStatus('Новый кабинет готов — добавьте классы и КТП');
      return true;
    }

    if (!opts.silent && typeof pushAutoSnapshot === 'function') {
      await pushAutoSnapshot('Перед загрузкой из Supabase');
    }

    const remoteStateObj = (remoteWs && remoteWs.state_json && typeof remoteWs.state_json === 'object')
      ? JSON.parse(JSON.stringify(remoteWs.state_json))
      : {};

    if (remoteProfile) {
      remoteStateObj.profile = {
        fullName: remoteProfile.full_name || DEFAULT_PROFILE.fullName,
        shortName: remoteProfile.short_name || DEFAULT_PROFILE.shortName,
        schoolName: remoteProfile.school_name || DEFAULT_PROFILE.schoolName,
        city: remoteProfile.city || '',
        academicYear: remoteProfile.academic_year || DEFAULT_PROFILE.academicYear,
        subjects: Array.isArray(remoteProfile.subjects) ? remoteProfile.subjects : DEFAULT_PROFILE.subjects,
        quarters: (remoteProfile.quarters && typeof remoteProfile.quarters === 'object') ? remoteProfile.quarters : DEFAULT_PROFILE.quarters,
        onboardingDone: Boolean(remoteProfile.onboarding_done),
      };
    }

    const assembledJournal = {};
    remoteJournalRows.forEach(row => {
      if (row && row.journal_key) {
        assembledJournal[row.journal_key] = row.records || {};
      }
    });
    remoteStateObj.journalRecords = assembledJournal;

    let finalStateObj = remoteStateObj;
    if (opts.mergeLocal && isCloudDirty) {
      const localRaw = localStorage.getItem(uKey);
      const localObj = localRaw ? JSON.parse(localRaw) : {};
      finalStateObj = mergePortalStateObjects(localObj, remoteStateObj);
    }

    if (Array.isArray(finalStateObj.lessons)) {
      finalStateObj.lessons = deduplicateLessonsList(finalStateObj.lessons);
    }

    localStorage.setItem(uKey, JSON.stringify(finalStateObj));
    snapshotSyncedJournalMap(finalStateObj.journalRecords || {});
    if (remoteWs?.updated_at) {
      localStorage.setItem(uUpdatedKey, String(remoteWs.updated_at));
    }

    loadState();
    applyProfileToUI();
    updateBellIcon();
    updateKtpOffsetBadge();
    initCloudAutosaveUI();
    updateSidebarCounters();
    renderAll();
    renderDriveRepository();
    populateAiLessonSelector();
    renderAiMemoryList();
    renderAiSourcesList();
    if (state.activeMainSection === 'grades_reports') renderGradesAndReportsSection();
    markCloudDirty(false);

    const timeLabel = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    setCloudStatus(`Supabase: синхронизировано (${timeLabel})`);
    if (!opts.silent) showToast('☁️ Данные загружены из личного кабинета Supabase');
    return true;
  } catch (err) {
    setCloudStatus('Ошибка загрузки Supabase: ' + (err?.message || String(err)));
    if (!opts.silent) showToast('❌ Не удалось загрузить данные: ' + (err?.message || String(err)));
    return false;
  }
}

async function migrateLocalDataToSupabase() {
  if (!isSupabaseSignedIn()) {
    showToast('Сначала войдите в личный кабинет');
    return;
  }
  if (!confirm('Отправить все текущие локальные данные (классы, журнал, материалы, КТП, профиль) в ваш аккаунт Supabase?')) return;
  const ok = await supabaseSaveWorkspace({ fullJournal: true, silent: false });
  if (ok) closeAuthModal();
}

// ==========================================
// ЕДИНЫЙ ИИ-ШЛЮЗ (Личный ключ -> Supabase Edge Function -> Google Apps Script)
// ==========================================
function hasAnyAiBackend() {
  return Boolean(getPersonalGeminiKey() || isSupabaseSignedIn() || hasCloudCredentials());
}

async function callPortalAiBackend({ systemPrompt = '', contents = [] } = {}) {
  const personalKey = getPersonalGeminiKey();

  // 1) Если учитель указал личный ключ Gemini в настройках — вызываем Gemini напрямую
  if (personalKey) {
    const model = getPersonalGeminiModel();
    const body = {
      contents,
      generationConfig: { temperature: 0.65, maxOutputTokens: 2048 },
    };
    if (systemPrompt) {
      body.systemInstruction = { parts: [{ text: systemPrompt }] };
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(personalKey)}`;
    const resp = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, 35000);
    const json = await resp.json();
    if (!resp.ok) {
      return { ok: false, error: json?.error?.message || `HTTP ${resp.status}`, raw: json };
    }
    const text = (json?.candidates?.[0]?.content?.parts || [])
      .map(p => (typeof p?.text === 'string' ? p.text : ''))
      .filter(Boolean)
      .join('\n')
      .trim();
    return text ? { ok: true, text } : { ok: false, error: 'ИИ вернул пустой ответ', raw: json };
  }

  // 2) Если пользователь авторизован в Supabase — вызываем Edge Function ai-proxy
  if (isSupabaseSignedIn()) {
    const cfg = getSupabaseConfig();
    const sb = getSupabaseClient();
    let accessToken = _sbSession?.access_token || '';
    if (sb) {
      const { data } = await sb.auth.getSession();
      if (data?.session?.access_token) {
        _sbSession = data.session;
        accessToken = data.session.access_token;
      }
    }
    const fnUrl = `${cfg.url.replace(/\/+$/, '')}/functions/v1/ai-proxy`;
    const resp = await fetchWithTimeout(fnUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
        'apikey': cfg.anonKey,
      },
      body: JSON.stringify({ systemPrompt, contents }),
    }, 35000);
    const json = await resp.json();
    if (json && json.ok && typeof json.remaining === 'number' && json.remaining <= 5) {
      showToast(`ℹ️ Осталось ИИ-запросов на сегодня: ${json.remaining}`);
    }
    return json;
  }

  // 3) Обратная совместимость с Google Apps Script
  if (hasCloudCredentials()) {
    const resp = await fetchWithTimeout(getCloudApiUrl(), {
      method: 'POST',
      body: JSON.stringify({
        token: getCloudToken(),
        action: 'ai',
        systemPrompt,
        contents,
      }),
    }, 35000);
    return await resp.json();
  }

  openAuthModal('login');
  return {
    ok: false,
    error: 'Войдите в личный кабинет Supabase или укажите личный Gemini API-ключ в настройках.',
  };
}

// ==========================================
// UI ЛИЧНОГО КАБИНЕТА И АВТОРИЗАЦИИ
// ==========================================
function updateAuthUI() {
  const sbBtn = document.getElementById('sidebar-account-btn');
  const sbName = document.getElementById('sidebar-account-label');
  const sbSub = document.getElementById('sidebar-account-sub');
  const sbDot = document.getElementById('sidebar-account-dot');
  const hdrBtn = document.getElementById('header-account-btn');
  const hdrText = document.getElementById('header-account-text');
  const cloudAccBtn = document.getElementById('cloud-account-btn');

  if (_sbUser) {
    const email = _sbUser.email || 'Учитель';
    const metaName = _sbUser.user_metadata?.full_name || _sbUser.user_metadata?.name || '';
    const displayShort = metaName ? metaName.split(' ')[0] : email.split('@')[0];
    if (sbName) sbName.textContent = metaName || email.split('@')[0];
    if (sbSub) sbSub.textContent = `${email} • Кабинет активен`;
    if (sbDot) sbDot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0';
    if (sbBtn) {
      sbBtn.title = `Аккаунт: ${email} (нажмите для управления или выхода)`;
      sbBtn.className = 'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-emerald-950/35 hover:bg-emerald-950/55 border border-emerald-500/40 text-left transition';
    }
    if (hdrBtn) hdrBtn.classList.add('hidden');
    if (hdrText) hdrText.textContent = displayShort;
    if (cloudAccBtn) cloudAccBtn.textContent = `👤 ${displayShort} (Активен)`;
  } else {
    const cfg = getSupabaseConfig();
    if (sbName) sbName.textContent = 'Личный кабинет';
    if (sbSub) sbSub.textContent = cfg.configured ? 'Войти или создать аккаунт' : 'Подключить Supabase';
    if (sbDot) sbDot.className = `w-2.5 h-2.5 rounded-full ${cfg.configured ? 'bg-amber-400' : 'bg-zinc-600'} shrink-0`;
    if (sbBtn) {
      sbBtn.title = 'Войти или зарегистрироваться в личном кабинете';
      sbBtn.className = 'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-zinc-800 hover:border-amber-400/40 text-left transition';
    }
    if (hdrText) hdrText.textContent = 'Войти';
    if (hdrBtn) {
      hdrBtn.classList.remove('hidden');
      hdrBtn.className = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-amber-300 border border-amber-400/35 text-xs font-bold transition';
    }
    if (cloudAccBtn) cloudAccBtn.textContent = '👤 Личный кабинет (Supabase)';
  }

  // Обновляем блок статуса внутри модалки аккаунта
  const signedInBox = document.getElementById('auth-signed-in-panel');
  const formsBox = document.getElementById('auth-forms-panel');
  const userEmailEl = document.getElementById('auth-current-email');
  if (signedInBox && formsBox) {
    if (_sbUser && _authModalTab !== 'settings') {
      signedInBox.classList.remove('hidden');
      formsBox.classList.add('hidden');
      if (userEmailEl) userEmailEl.textContent = _sbUser.email || '';
    } else if (_authModalTab !== 'settings') {
      signedInBox.classList.add('hidden');
      formsBox.classList.remove('hidden');
    }
  }
}

function setAuthStatusBanner(msg, kind = 'info') {
  const el = document.getElementById('auth-status-banner');
  if (!el) return;
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  const styles = {
    info: 'border-amber-400/40 bg-amber-950/35 text-amber-200',
    ok: 'border-emerald-500/45 bg-emerald-950/40 text-emerald-200',
    err: 'border-red-500/45 bg-red-950/45 text-red-200',
  };
  el.className = `text-xs rounded-xl px-3.5 py-2.5 border leading-relaxed ${styles[kind] || styles.info}`;
  el.textContent = msg;
}

function switchAuthModalTab(tab) {
  _authModalTab = tab;
  setAuthStatusBanner('');
  ['login', 'register', 'settings'].forEach(t => {
    const btn = document.getElementById(`auth-tab-${t}`);
    if (btn) {
      btn.className = t === tab
        ? 'flex-1 py-2 px-3 rounded-lg text-xs font-extrabold bg-amber-400 text-neutral-950 transition'
        : 'flex-1 py-2 px-3 rounded-lg text-xs font-semibold text-zinc-400 hover:text-white transition';
    }
  });

  const signedInBox = document.getElementById('auth-signed-in-panel');
  const formsBox = document.getElementById('auth-forms-panel');
  const loginForm = document.getElementById('auth-login-form');
  const regForm = document.getElementById('auth-register-form');
  const setForm = document.getElementById('auth-settings-form');

  if (tab === 'settings') {
    if (signedInBox) signedInBox.classList.add('hidden');
    if (formsBox) formsBox.classList.add('hidden');
    if (setForm) setForm.classList.remove('hidden');
    const cfg = getSupabaseConfig();
    const uEl = document.getElementById('sb-cfg-url');
    const kEl = document.getElementById('sb-cfg-anon');
    const gEl = document.getElementById('sb-cfg-gemini-key');
    const mEl = document.getElementById('sb-cfg-gemini-model');
    if (uEl) uEl.value = cfg.url;
    if (kEl) kEl.value = cfg.anonKey;
    if (gEl) gEl.value = getPersonalGeminiKey();
    if (mEl) mEl.value = getPersonalGeminiModel();
  } else {
    if (setForm) setForm.classList.add('hidden');
    if (_sbUser) {
      if (signedInBox) signedInBox.classList.remove('hidden');
      if (formsBox) formsBox.classList.add('hidden');
    } else {
      if (signedInBox) signedInBox.classList.add('hidden');
      if (formsBox) formsBox.classList.remove('hidden');
      if (loginForm) loginForm.classList.toggle('hidden', tab !== 'login');
      if (regForm) regForm.classList.toggle('hidden', tab !== 'register');
    }
  }
}

function openAuthModal(defaultTab = null) {
  const modal = document.getElementById('auth-modal');
  if (!modal) return;
  const tab = defaultTab || (isSupabaseConfigured() ? 'login' : 'settings');
  switchAuthModalTab(tab);
  updateAuthUI();
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (window.lucide) lucide.createIcons();
}

function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

async function handleSupabaseEmailLogin(e) {
  e.preventDefault();
  const sb = getSupabaseClient();
  if (!sb) {
    switchAuthModalTab('settings');
    setAuthStatusBanner('Сначала укажите Project URL и Anon Key вашего проекта Supabase во вкладке «Сервер и ИИ».', 'err');
    return;
  }
  const email = (document.getElementById('auth-login-email')?.value || '').trim();
  const password = document.getElementById('auth-login-password')?.value || '';
  if (!email || !password) return;

  setAuthStatusBanner('Вхожу в личный кабинет...', 'info');
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    _sbSession = data.session;
    _sbUser = data.user;
    updateAuthUI();
    setAuthStatusBanner('✅ Вход выполнен! Синхронизирую данные...', 'ok');
    await supabaseLoadWorkspace({ silent: false, mergeLocal: true });
    setTimeout(() => closeAuthModal(), 500);
  } catch (err) {
    setAuthStatusBanner('Ошибка входа: ' + (err?.message || 'Проверьте почту и пароль'), 'err');
  }
}

async function handleSupabaseEmailRegister(e) {
  e.preventDefault();
  const sb = getSupabaseClient();
  if (!sb) {
    switchAuthModalTab('settings');
    setAuthStatusBanner('Сначала укажите Project URL и Anon Key вашего проекта Supabase.', 'err');
    return;
  }
  const fullName = (document.getElementById('auth-reg-name')?.value || '').trim();
  const email = (document.getElementById('auth-reg-email')?.value || '').trim();
  const password = document.getElementById('auth-reg-password')?.value || '';
  if (!email || password.length < 6) {
    setAuthStatusBanner('Пароль должен быть не короче 6 символов.', 'err');
    return;
  }

  setAuthStatusBanner('Создаю аккаунт учителя...', 'info');
  try {
    const redirectTo = window.location.origin + window.location.pathname;
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectTo,
        data: { full_name: fullName || 'Учитель' },
      },
    });
    if (error) throw error;

    if (fullName && (!state.profile || state.profile.fullName === 'Учитель')) {
      state.profile = {
        ...getTeacherProfile(),
        fullName,
        shortName: makeShortTeacherName(fullName),
      };
      saveState();
      applyProfileToUI();
    }

    if (data.session && data.user) {
      _sbSession = data.session;
      _sbUser = data.user;
      updateAuthUI();
      setAuthStatusBanner('✅ Аккаунт создан! Синхронизирую данные...', 'ok');
      await supabaseLoadWorkspace({ silent: false });
      setTimeout(() => closeAuthModal(), 600);
    } else {
      setAuthStatusBanner('📩 Письмо для подтверждения отправлено на ' + email + '. Перейдите по ссылке в письме и затем войдите.', 'ok');
    }
  } catch (err) {
    setAuthStatusBanner('Ошибка регистрации: ' + (err?.message || String(err)), 'err');
  }
}

async function handleSupabaseGoogleLogin() {
  const sb = getSupabaseClient();
  if (!sb) {
    switchAuthModalTab('settings');
    setAuthStatusBanner('Сначала подключите Supabase во вкладке «Сервер и ИИ».', 'err');
    return;
  }
  setAuthStatusBanner('Перенаправляю на вход через Google...', 'info');
  try {
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    if (error) throw error;
  } catch (err) {
    setAuthStatusBanner('Ошибка Google OAuth: ' + (err?.message || String(err)), 'err');
  }
}

async function handleSupabasePasswordReset() {
  const sb = getSupabaseClient();
  if (!sb) {
    setAuthStatusBanner('Supabase не подключён.', 'err');
    return;
  }
  const email = (document.getElementById('auth-login-email')?.value || '').trim();
  if (!email) {
    setAuthStatusBanner('Введите вашу почту в поле выше, затем нажмите «Забыли пароль?».', 'info');
    return;
  }
  try {
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
    setAuthStatusBanner(`📩 Ссылка для сброса пароля отправлена на ${email}.`, 'ok');
  } catch (err) {
    setAuthStatusBanner('Ошибка: ' + (err?.message || String(err)), 'err');
  }
}

async function handleSupabaseSignOut() {
  const sb = getSupabaseClient();
  if (!confirm('Выйти из личного кабинета? Перед выходом несохранённые изменения будут отправлены в облако.')) return;
  try {
    if (isCloudDirty && navigator.onLine) {
      await supabaseSaveWorkspace({ silent: true });
    }
    if (sb) await sb.auth.signOut();
  } catch (_) {}
  _sbSession = null;
  _sbUser = null;
  _lastSyncedJournalSnapshots.clear();
  if (typeof setActiveStorageUser === 'function') {
    setActiveStorageUser(null);
  }
  applyProfileToUI();
  updateSidebarCounters();
  renderAll();
  renderDriveRepository();
  populateAiLessonSelector();
  renderAiMemoryList();
  renderAiSourcesList();
  updateAuthUI();
  setCloudStatus('Вышли из аккаунта');
  closeAuthModal();
  showToast('Вы вышли из личного кабинета');
}

function saveSupabaseSettingsForm(e) {
  e.preventDefault();
  const url = (document.getElementById('sb-cfg-url')?.value || '').trim().replace(/\/+$/, '');
  const anon = (document.getElementById('sb-cfg-anon')?.value || '').trim();
  const geminiKey = (document.getElementById('sb-cfg-gemini-key')?.value || '').trim();
  const geminiModel = (document.getElementById('sb-cfg-gemini-model')?.value || 'gemini-2.5-flash').trim();

  if (url && anon) {
    localStorage.setItem(SUPABASE_URL_KEY, url);
    localStorage.setItem(SUPABASE_ANON_KEY, anon);
  } else {
    localStorage.removeItem(SUPABASE_URL_KEY);
    localStorage.removeItem(SUPABASE_ANON_KEY);
  }

  if (geminiKey) localStorage.setItem(PERSONAL_GEMINI_KEY_STORAGE, geminiKey);
  else localStorage.removeItem(PERSONAL_GEMINI_KEY_STORAGE);

  localStorage.setItem(PERSONAL_GEMINI_MODEL_STORAGE, geminiModel || 'gemini-2.5-flash');

  _sbClient = null;
  _sbClientSignature = '';
  updateAuthUI();

  if (isSupabaseConfigured()) {
    setAuthStatusBanner('✅ Настройки Supabase сохранены! Теперь можно войти или зарегистрироваться.', 'ok');
    showToast('✅ Подключение к Supabase сохранено');
    setTimeout(() => switchAuthModalTab('login'), 450);
  } else {
    setAuthStatusBanner('Настройки обновлены.', 'info');
    showToast('Настройки сохранены');
  }
}

async function initSupabaseAuth() {
  updateAuthUI();
  const sb = getSupabaseClient();
  if (!sb) return false;

  try {
    const hashObj = parseAuthHashParams();
    if (hashObj.error_description) {
      showToast('Ошибка входа: ' + decodeURIComponent(hashObj.error_description.replace(/\+/g, ' ')));
    }
    if (hashObj.access_token && hashObj.refresh_token) {
      const { data: setSessData, error: setSessErr } = await sb.auth.setSession({
        access_token: hashObj.access_token,
        refresh_token: hashObj.refresh_token,
      });
      scrubUrlAuthHashIfPresent();
      if (!setSessErr && setSessData?.session?.user) {
        _sbSession = setSessData.session;
        _sbUser = setSessData.session.user;
        if (typeof setActiveStorageUser === 'function') {
          setActiveStorageUser(_sbUser.id);
        }
        updateAuthUI();
        await supabaseLoadWorkspace({ silent: false, mergeLocal: true });
      }
    }

    const { data } = await sb.auth.getSession();
    scrubUrlAuthHashIfPresent();
    if (data?.session?.user) {
      const isNewUser = !_sbUser || _sbUser.id !== data.session.user.id;
      _sbSession = data.session;
      _sbUser = data.session.user;
      if (isNewUser && typeof setActiveStorageUser === 'function') {
        setActiveStorageUser(_sbUser.id);
      }
      updateAuthUI();
      if (isNewUser) {
        await supabaseLoadWorkspace({ silent: true, mergeLocal: true });
      }
    }

    sb.auth.onAuthStateChange(async (event, session) => {
      const prevUserId = _sbUser?.id || null;
      _sbSession = session || null;
      _sbUser = session?.user || null;
      scrubUrlAuthHashIfPresent();
      if (_sbUser && _sbUser.id !== prevUserId && typeof setActiveStorageUser === 'function') {
        setActiveStorageUser(_sbUser.id);
      }
      updateAuthUI();

      if (event === 'SIGNED_IN' && _sbUser && _sbUser.id !== prevUserId) {
        await supabaseLoadWorkspace({ silent: false, mergeLocal: true });
      }
      if (event === 'SIGNED_OUT') {
        _lastSyncedJournalSnapshots.clear();
        if (typeof setActiveStorageUser === 'function') {
          setActiveStorageUser(null);
        }
        applyProfileToUI();
        updateSidebarCounters();
        renderAll();
        renderDriveRepository();
        populateAiLessonSelector();
        renderAiMemoryList();
        renderAiSourcesList();
        setCloudStatus('Вышли из аккаунта');
      }
    });
    return isSupabaseSignedIn();
  } catch (err) {
    setCloudStatus('Supabase недоступен: офлайн-режим');
    return false;
  }
}

// Регистрация публичного API модуля в глобальной области и ES-экспорт
Object.assign(globalThis, {
  SUPABASE_URL_KEY,
  SUPABASE_ANON_KEY,
  PERSONAL_GEMINI_KEY_STORAGE,
  PERSONAL_GEMINI_MODEL_STORAGE,
  getSupabaseConfig,
  getSupabaseClient,
  isSupabaseConfigured,
  isSupabaseSignedIn,
  getCurrentAuthUser,
  getPersonalGeminiKey,
  getPersonalGeminiModel,
  supabaseSaveWorkspace,
  supabaseLoadWorkspace,
  migrateLocalDataToSupabase,
  hasAnyAiBackend,
  callPortalAiBackend,
  updateAuthUI,
  setAuthStatusBanner,
  switchAuthModalTab,
  openAuthModal,
  closeAuthModal,
  handleSupabaseEmailLogin,
  handleSupabaseEmailRegister,
  handleSupabaseGoogleLogin,
  handleSupabasePasswordReset,
  handleSupabaseSignOut,
  saveSupabaseSettingsForm,
  initSupabaseAuth,
});

export {
  SUPABASE_URL_KEY,
  SUPABASE_ANON_KEY,
  PERSONAL_GEMINI_KEY_STORAGE,
  PERSONAL_GEMINI_MODEL_STORAGE,
  getSupabaseConfig,
  getSupabaseClient,
  isSupabaseConfigured,
  isSupabaseSignedIn,
  getCurrentAuthUser,
  getPersonalGeminiKey,
  getPersonalGeminiModel,
  supabaseSaveWorkspace,
  supabaseLoadWorkspace,
  migrateLocalDataToSupabase,
  hasAnyAiBackend,
  callPortalAiBackend,
  updateAuthUI,
  setAuthStatusBanner,
  switchAuthModalTab,
  openAuthModal,
  closeAuthModal,
  handleSupabaseEmailLogin,
  handleSupabaseEmailRegister,
  handleSupabaseGoogleLogin,
  handleSupabasePasswordReset,
  handleSupabaseSignOut,
  saveSupabaseSettingsForm,
  initSupabaseAuth,
};
