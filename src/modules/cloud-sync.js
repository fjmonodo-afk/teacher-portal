// Облачная синхронизация с Google Apps Script, разрешение конфликтов и выбор файлов с Google Диска

const CLOUD_API_URL_KEY = 'portal_cloud_api_url_v1';
const CLOUD_TOKEN_KEY = 'portal_cloud_token_v1';
let cachedDriveFolders = [];

function getCloudApiUrl() {
  return (localStorage.getItem(CLOUD_API_URL_KEY) || '').trim();
}
function getCloudToken() {
  return (localStorage.getItem(CLOUD_TOKEN_KEY) || '').trim();
}
function hasCloudCredentials() {
  return Boolean(getCloudApiUrl() && getCloudToken());
}
function requireCloudCredentials(silent = false) {
  if (hasCloudCredentials()) return true;
  if (!silent) {
    openCloudAuthModal();
    showToast('🔑 Укажите URL скрипта и секретный токен для работы с облаком и ИИ');
  }
  return false;
}

function openCloudAuthModal() {
  const uInp = document.getElementById('cloud-cfg-url');
  const tInp = document.getElementById('cloud-cfg-token');
  const st = document.getElementById('cloud-auth-test-status');
  if (uInp) uInp.value = getCloudApiUrl();
  if (tInp) { tInp.value = getCloudToken(); tInp.type = 'password'; }
  if (st) st.classList.add('hidden');
  const m = document.getElementById('cloud-auth-modal');
  if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
  if (window.lucide) lucide.createIcons();
}
function closeCloudAuthModal() {
  const m = document.getElementById('cloud-auth-modal');
  if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
}
function toggleCloudTokenVisibility() {
  const tInp = document.getElementById('cloud-cfg-token');
  if (tInp) tInp.type = tInp.type === 'password' ? 'text' : 'password';
}
async function testCloudAuthConnection() {
  const url = (document.getElementById('cloud-cfg-url')?.value || '').trim();
  const tok = (document.getElementById('cloud-cfg-token')?.value || '').trim();
  const st = document.getElementById('cloud-auth-test-status');
  if (!st) return;
  if (!url || !tok) {
    st.textContent = 'Заполните оба поля: URL и токен.';
    st.className = 'text-xs rounded-xl px-3 py-2 border border-red-500/40 bg-red-950/40 text-red-200';
    return;
  }
  st.textContent = 'Проверяю соединение с Google Apps Script...';
  st.className = 'text-xs rounded-xl px-3 py-2 border border-amber-400/40 bg-amber-950/30 text-amber-200';
  try {
    const res = await fetchWithTimeout(`${url}?action=meta&token=${encodeURIComponent(tok)}`, {}, 10000);
    const json = await res.json();
    if (json && json.ok) {
      const dt = json.updatedAt ? ` (последнее сохр.: ${new Date(json.updatedAt).toLocaleString('ru-RU')})` : '';
      st.textContent = '✅ Связь установлена! Токен принят' + dt;
      st.className = 'text-xs rounded-xl px-3 py-2 border border-emerald-500/40 bg-emerald-950/40 text-emerald-200';
    } else {
      st.textContent = '❌ Ошибка: ' + (json?.error || 'Неверный токен');
      st.className = 'text-xs rounded-xl px-3 py-2 border border-red-500/40 bg-red-950/40 text-red-200';
    }
  } catch (err) {
    st.textContent = '❌ Нет ответа: ' + (err.name === 'AbortError' ? 'Таймаут' : err.message);
    st.className = 'text-xs rounded-xl px-3 py-2 border border-red-500/40 bg-red-950/40 text-red-200';
  }
}
function saveCloudAuthForm(e) {
  e.preventDefault();
  const url = (document.getElementById('cloud-cfg-url')?.value || '').trim();
  const tok = (document.getElementById('cloud-cfg-token')?.value || '').trim();
  if (!url || !tok) return;
  localStorage.setItem(CLOUD_API_URL_KEY, url);
  localStorage.setItem(CLOUD_TOKEN_KEY, tok);
  closeCloudAuthModal();
  setCloudStatus('Доступ сохранён');
  showToast('🔑 Доступ к облаку сохранён локально');
  const hasLocalData = Boolean(localStorage.getItem(STORAGE_KEY));
  autoSyncFromCloudOnLoad(!hasLocalData);
}
function clearCloudAuthCredentials() {
  if (!confirm('Удалить сохранённый URL и токен доступа с этого устройства? Локальные данные портала останутся, но синхронизация и ИИ отключатся до нового входа.')) return;
  localStorage.removeItem(CLOUD_API_URL_KEY);
  localStorage.removeItem(CLOUD_TOKEN_KEY);
  closeCloudAuthModal();
  setCloudStatus('Нет подключения (укажите токен)');
  showToast('Ключи доступа удалены с этого устройства');
}

function setCloudStatus(text) {
  const el = document.getElementById('cloud-status');
  if (el) el.textContent = text;
}

async function fetchWithTimeout(url, options = {}, ms = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

const PORTAL_CLOUD_UPDATED_KEY = 'portal_cloud_updated_at';
let isCloudDirty = false;

function buildCleanPortalDump() {
  const rawState = localStorage.getItem(STORAGE_KEY);
  let parsedState = null;
  try { parsedState = rawState ? JSON.parse(rawState) : null; } catch (_) {}
  return {
    format: 'portal-compact-v2',
    state: parsedState,
    autosave: localStorage.getItem(CLOUD_AUTOSAVE_KEY)
  };
}

function extractPortalStateFromDump(dump) {
  if (!dump || typeof dump !== 'object') return null;
  if (dump.format === 'portal-compact-v2' && dump.state && typeof dump.state === 'object') {
    return dump.state;
  }
  if (Object.prototype.hasOwnProperty.call(dump, STORAGE_KEY) && dump[STORAGE_KEY]) {
    try {
      return typeof dump[STORAGE_KEY] === 'string' ? JSON.parse(dump[STORAGE_KEY]) : dump[STORAGE_KEY];
    } catch (_) { return null; }
  }
  return null;
}

function applyCleanPortalDump(dump) {
  let restored = 0;
  const stateObj = extractPortalStateFromDump(dump);
  if (stateObj && typeof stateObj === 'object') {
    if (Array.isArray(stateObj.lessons)) {
      stateObj.lessons = deduplicateLessonsList(stateObj.lessons);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stateObj));
    restored++;
  }
  const autoVal = (dump && dump.format === 'portal-compact-v2')
    ? dump.autosave
    : (dump && Object.prototype.hasOwnProperty.call(dump, CLOUD_AUTOSAVE_KEY) ? dump[CLOUD_AUTOSAVE_KEY] : null);
  if (autoVal !== null && autoVal !== undefined) {
    localStorage.setItem(CLOUD_AUTOSAVE_KEY, String(autoVal));
    restored++;
  }
  return restored;
}

let _pendingCloudConflict = null;

function mergePortalStateObjects(localObj, remoteObj) {
  const merged = JSON.parse(JSON.stringify(remoteObj || {}));
  const loc = localObj || {};

  merged.journalRecords = merged.journalRecords || {};
  Object.entries(loc.journalRecords || {}).forEach(([jKey, recMap]) => {
    if (!merged.journalRecords[jKey]) {
      merged.journalRecords[jKey] = JSON.parse(JSON.stringify(recMap));
    } else {
      Object.entries(recMap || {}).forEach(([stId, lRec]) => {
        const rRec = merged.journalRecords[jKey][stId] || { status: 'present', grade: null, sorGrade: null, comment: '' };
        merged.journalRecords[jKey][stId] = {
          status: (lRec.status && lRec.status !== 'present') ? lRec.status : (rRec.status || 'present'),
          grade: typeof lRec.grade === 'number' ? lRec.grade : (typeof rRec.grade === 'number' ? rRec.grade : null),
          sorGrade: typeof lRec.sorGrade === 'number' ? lRec.sorGrade : (typeof rRec.sorGrade === 'number' ? rRec.sorGrade : null),
          comment: (lRec.comment && lRec.comment.trim()) ? lRec.comment : (rRec.comment || '')
        };
      });
    }
  });

  if (loc.profile && typeof loc.profile === 'object') {
    merged.profile = { ...(merged.profile || {}), ...loc.profile };
  }
  ['sorSochConfigs', 'lessonMaterials', 'lessonNotesByDate', 'completedByDate', 'edumarkSyncedByDate', 'ktpOffsets', 'customKtp', 'ktpCourseMeta'].forEach(dictKey => {
    merged[dictKey] = { ...(merged[dictKey] || {}), ...(loc[dictKey] || {}) };
  });

  ['driveFiles', 'aiReflections', 'aiSources'].forEach(arrKey => {
    const byId = new Map();
    (Array.isArray(merged[arrKey]) ? merged[arrKey] : []).forEach(it => { if (it && it.id) byId.set(it.id, it); });
    (Array.isArray(loc[arrKey]) ? loc[arrKey] : []).forEach(it => { if (it && it.id) byId.set(it.id, it); });
    merged[arrKey] = Array.from(byId.values());
  });

  if (Array.isArray(loc.lessons) && loc.lessons.length > 0) {
    merged.lessons = deduplicateLessonsList([...loc.lessons, ...(Array.isArray(merged.lessons) ? merged.lessons : [])]);
  }
  if (loc.rosters && typeof loc.rosters === 'object') {
    merged.rosters = { ...(merged.rosters || {}), ...loc.rosters };
  }
  return merged;
}

function openCloudConflictModal(remoteUpdated, localUpdated, remoteDump) {
  _pendingCloudConflict = { remoteUpdated, localUpdated, remoteDump };
  const det = document.getElementById('cloud-conflict-details');
  if (det) {
    const fmtTs = (v) => {
      if (!v) return 'неизвестно';
      const d = new Date(isNaN(Number(v)) ? v : Number(v));
      return isNaN(d.getTime()) ? String(v) : d.toLocaleString('ru-RU');
    };
    det.innerHTML = `
      <div>📱 <strong>Версия в облаке:</strong> <span class="text-emerald-400">${escapeHtml(fmtTs(remoteUpdated))}</span></div>
      <div>💻 <strong>Ваша последняя синхронизация:</strong> <span class="text-amber-300">${escapeHtml(fmtTs(localUpdated))}</span></div>
    `;
  }
  const modal = document.getElementById('cloud-conflict-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons();
  }
}

function closeCloudConflictModal() {
  const modal = document.getElementById('cloud-conflict-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  _pendingCloudConflict = null;
}

async function resolveCloudConflict(action) {
  const info = _pendingCloudConflict;
  closeCloudConflictModal();
  if (!info) return;

  if (action === 'force_push') {
    await cloudSave({ force: true });
    return;
  }

  if (typeof pushAutoSnapshot === 'function') {
    await pushAutoSnapshot('Перед разрешением конфликта с облаком');
  }

  if (action === 'pull') {
    const count = applyCleanPortalDump(info.remoteDump);
    if (count > 0) {
      if (info.remoteUpdated) localStorage.setItem(PORTAL_CLOUD_UPDATED_KEY, String(info.remoteUpdated));
      markCloudDirty(false);
      setCloudStatus('Загружена версия из облака...');
      setTimeout(() => location.reload(), 350);
    }
    return;
  }

  if (action === 'merge') {
    try {
      const localRaw = localStorage.getItem(STORAGE_KEY);
      const localObj = localRaw ? JSON.parse(localRaw) : {};
      const remoteObj = extractPortalStateFromDump(info.remoteDump) || {};
      const mergedObj = mergePortalStateObjects(localObj, remoteObj);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mergedObj));
      loadState();
      renderAll();
      await cloudSave({ force: true });
      showToast('🔀 Данные объединены и сохранены в облако');
    } catch (err) {
      setCloudStatus('Ошибка объединения: ' + err.message);
    }
  }
}

async function cloudSave(opts = {}) {
  if (typeof isSupabaseSignedIn === 'function' && isSupabaseSignedIn()) {
    return await supabaseSaveWorkspace(opts);
  }
  if (!requireCloudCredentials(Boolean(opts.silent))) {
    setCloudStatus('Укажите токен (🔑)');
    return;
  }
  if (!navigator.onLine) {
    setCloudStatus('Офлайн — отправлю при появлении сети');
    return;
  }
  const apiUrl = getCloudApiUrl();
  const apiToken = getCloudToken();
  setCloudStatus('Сохранение...');
  try {
    if (!opts.force) {
      const localUpdated = localStorage.getItem(PORTAL_CLOUD_UPDATED_KEY) || '';
      if (localUpdated) {
        try {
          // Быстрая проверка метки времени (~60 байт вместо скачивания всей базы)
          const metaRes = await fetchWithTimeout(`${apiUrl}?action=meta&token=${encodeURIComponent(apiToken)}`, {}, 5000);
          const metaJson = await metaRes.json();
          const remoteUpdated = (metaJson && metaJson.ok && metaJson.updatedAt) ? String(metaJson.updatedAt) : '';
          if (remoteUpdated && remoteUpdated > localUpdated) {
            const fullRes = await fetchWithTimeout(`${apiUrl}?action=load&token=${encodeURIComponent(apiToken)}`, {}, 9000);
            const fullJson = await fullRes.json();
            if (fullJson && fullJson.ok && fullJson.data) {
              const remoteDump = JSON.parse(fullJson.data);
              const localRawStr = localStorage.getItem(STORAGE_KEY) || '';
              const remoteStateObj = extractPortalStateFromDump(remoteDump);
              const remoteRawStr = remoteStateObj ? JSON.stringify(remoteStateObj) : '';
              if (remoteRawStr && remoteRawStr === localRawStr) {
                localStorage.setItem(PORTAL_CLOUD_UPDATED_KEY, remoteUpdated);
              } else {
                setCloudStatus('Конфликт версий — выберите действие');
                openCloudConflictModal(remoteUpdated, localUpdated, remoteDump);
                return;
              }
            }
          }
        } catch (_) {}
      }
    }

    const dump = buildCleanPortalDump();
    const res = await fetchWithTimeout(apiUrl, {
      method: 'POST',
      body: JSON.stringify({ token: apiToken, payload: dump })
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Ошибка сохранения');
    if (json.updatedAt) localStorage.setItem(PORTAL_CLOUD_UPDATED_KEY, String(json.updatedAt));
    setCloudStatus('Сохранено в ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }));
    markCloudDirty(false);
  } catch (e) {
    setCloudStatus('Ошибка: ' + (e.name === 'AbortError' ? 'Таймаут ответа' : e.message));
  }
}

function cloudSaveBeaconFallback() {
  if (!hasCloudCredentials() || !isCloudDirty || !isCloudAutosaveEnabled() || !navigator.onLine) return;
  try {
    if (typeof flushPendingSaveState === 'function') flushPendingSaveState();
    const dump = buildCleanPortalDump();
    const bodyStr = JSON.stringify({ token: getCloudToken(), payload: dump });
    if (navigator.sendBeacon) {
      const blob = new Blob([bodyStr], { type: 'text/plain;charset=UTF-8' });
      navigator.sendBeacon(getCloudApiUrl(), blob);
    }
  } catch (_) {}
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && isCloudDirty && isCloudAutosaveEnabled()) {
    runCloudAutosaveTick();
  }
});
window.addEventListener('pagehide', () => {
  if (isCloudDirty && isCloudAutosaveEnabled()) {
    cloudSaveBeaconFallback();
  }
});
window.addEventListener('online', () => {
  setCloudStatus('Сеть восстановлена');
  if (isCloudDirty && isCloudAutosaveEnabled()) {
    runCloudAutosaveTick();
  }
});
window.addEventListener('offline', () => {
  setCloudStatus('Офлайн-режим (данные сохраняются локально)');
});

async function cloudLoad() {
  if (typeof isSupabaseSignedIn === 'function' && isSupabaseSignedIn()) {
    return await supabaseLoadWorkspace({ silent: false });
  }
  if (!requireCloudCredentials()) {
    setCloudStatus('Укажите токен (🔑)');
    return;
  }
  setCloudStatus('Загрузка...');
  try {
    const url = `${getCloudApiUrl()}?action=load&token=${encodeURIComponent(getCloudToken())}`;
    const res = await fetchWithTimeout(url);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Ошибка загрузки');
    if (!json.data) {
      setCloudStatus('В облаке пока пусто');
      return;
    }
    if (typeof pushAutoSnapshot === 'function') {
      await pushAutoSnapshot('Перед загрузкой из облака');
    }
    const dump = JSON.parse(json.data);
    const count = applyCleanPortalDump(dump);
    if (count === 0) {
      setCloudStatus('В облаке нет данных портала');
      return;
    }
    if (json.updatedAt) localStorage.setItem(PORTAL_CLOUD_UPDATED_KEY, String(json.updatedAt));
    markCloudDirty(false);
    setCloudStatus('Загружено, обновляю...');
    setTimeout(() => location.reload(), 400);
  } catch (e) {
    setCloudStatus('Ошибка: ' + (e.name === 'AbortError' ? 'Таймаут ответа' : e.message));
  }
}

async function autoSyncFromCloudOnLoad(wasEmptyDevice) {
  if (typeof isSupabaseSignedIn === 'function' && isSupabaseSignedIn()) {
    return;
  }
  if (!hasCloudCredentials()) {
    setCloudStatus('Нажмите 🔑 для входа в облако');
    return;
  }
  try {
    const apiUrl = getCloudApiUrl();
    const apiToken = getCloudToken();
    const localUpdated = localStorage.getItem(PORTAL_CLOUD_UPDATED_KEY) || '';

    // Если на устройстве уже есть данные, сначала проверяем лёгкий ?action=meta
    if (!wasEmptyDevice && localUpdated) {
      try {
        const mRes = await fetchWithTimeout(`${apiUrl}?action=meta&token=${encodeURIComponent(apiToken)}`, {}, 6000);
        const mJson = await mRes.json();
        if (mJson && mJson.ok && mJson.updatedAt && String(mJson.updatedAt) <= localUpdated) {
          return;
        }
      } catch (_) {}
    }

    const url = `${apiUrl}?action=load&token=${encodeURIComponent(apiToken)}`;
    const res = await fetchWithTimeout(url, {}, 12000);
    const json = await res.json();
    if (!json || !json.ok || !json.data) return;

    const remoteUpdated = json.updatedAt ? String(json.updatedAt) : '';
    const shouldPull = wasEmptyDevice || (remoteUpdated && remoteUpdated > localUpdated && !isCloudDirty);
    if (!shouldPull) return;

    const dump = JSON.parse(json.data);
    const count = applyCleanPortalDump(dump);
    if (count > 0) {
      if (remoteUpdated) localStorage.setItem(PORTAL_CLOUD_UPDATED_KEY, remoteUpdated);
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
      markCloudDirty(false);
      setCloudStatus('Синхронизировано в ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }));
      showToast('☁️ Данные подгружены из облака');
    }
  } catch (_) {
    // Тихо игнорируем при отсутствии сети
  }
}

let cloudAutosaveTimer = null;
let cloudSavingInFlight = false;
const CLOUD_AUTOSAVE_KEY = 'portal_cloud_autosave_enabled';
const CLOUD_AUTOSAVE_INTERVAL_MS = 60000;

function isCloudAutosaveEnabled() {
  const stored = localStorage.getItem(CLOUD_AUTOSAVE_KEY);
  if (stored === null) return true;
  return stored === '1';
}

function initCloudAutosaveUI() {
  if (localStorage.getItem(CLOUD_AUTOSAVE_KEY) === null) {
    localStorage.setItem(CLOUD_AUTOSAVE_KEY, '1');
  }
  const cb = document.getElementById('cloud-autosave-toggle');
  if (cb) cb.checked = isCloudAutosaveEnabled();
}

function toggleCloudAutosave(enabled) {
  localStorage.setItem(CLOUD_AUTOSAVE_KEY, enabled ? '1' : '0');
  if (enabled && isCloudDirty) {
    scheduleMinuteCloudSave();
  } else if (!enabled) {
    clearTimeout(cloudAutosaveTimer);
    cloudAutosaveTimer = null;
  }
  setCloudStatus(enabled ? 'Автосохранение раз в 1 мин: ВКЛ' : 'Автосохранение: ВЫКЛ');
}

async function runCloudAutosaveTick() {
  const canSync = (typeof isSupabaseSignedIn === 'function' && isSupabaseSignedIn()) || hasCloudCredentials();
  if (!canSync || !isCloudAutosaveEnabled() || !isCloudDirty || cloudSavingInFlight) return;
  cloudSavingInFlight = true;
  try {
    await cloudSave({ silent: true });
  } finally {
    cloudSavingInFlight = false;
  }
}

function scheduleMinuteCloudSave() {
  if (!isCloudAutosaveEnabled() || !isCloudDirty) return;
  if (cloudAutosaveTimer) return;
  cloudAutosaveTimer = setTimeout(async () => {
    cloudAutosaveTimer = null;
    await runCloudAutosaveTick();
  }, CLOUD_AUTOSAVE_INTERVAL_MS);
}

function markCloudDirty(isDirty) {
  isCloudDirty = Boolean(isDirty);
  const dot = document.getElementById('cloud-dirty-dot');
  if (dot) dot.style.display = isDirty ? 'block' : 'none';
  if (isCloudDirty && isCloudAutosaveEnabled()) {
    scheduleMinuteCloudSave();
  } else if (!isCloudDirty && cloudAutosaveTimer) {
    clearTimeout(cloudAutosaveTimer);
    cloudAutosaveTimer = null;
  }
}

setInterval(() => {
  if (document.visibilityState === 'visible') {
    runCloudAutosaveTick();
  }
}, CLOUD_AUTOSAVE_INTERVAL_MS);

function importFullBackupJson(inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(String(reader.result || '{}'));
      if (typeof pushAutoSnapshot === 'function') {
        await pushAutoSnapshot('Перед импортом из .json');
      }
      if (parsed && Object.prototype.hasOwnProperty.call(parsed, STORAGE_KEY)) {
        applyCleanPortalDump(parsed);
        setCloudStatus('Импортировано, обновляю...');
        setTimeout(() => location.reload(), 350);
        return;
      }
      if (typeof importFullBackupJsonFile === 'function') {
        importFullBackupJsonFile(file);
        setCloudStatus('Бэкап восстановлен');
        return;
      }
      throw new Error('Неизвестный формат JSON');
    } catch (e) {
      setCloudStatus('Ошибка чтения JSON: ' + e.message);
    }
  };
  reader.readAsText(file, 'utf-8');
  inputEl.value = '';
}

function populateDriveAttachSelect() {
  const sel = document.getElementById('drive-attach-lesson');
  if (!sel || typeof state === 'undefined' || !state.selectedMonday) return;
  const opts = [];
  DAYS_CONFIG.forEach(day => {
    const dDate = getDateForDayOfWeek(state.selectedMonday, day.id);
    const dateISO = toInputDateValue(dDate);
    state.lessons
      .filter(l => Number(l.day) === day.id)
      .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))
      .forEach(l => {
        opts.push(`<option value="${dateISO}__${l.id}">${day.short} (${formatDateShort(dDate)}) • ${l.className} • ${l.start}</option>`);
      });
  });
  sel.innerHTML = opts.join('');
}

let _drivePickerForMaterialsModal = false;

async function openDrivePickerForCurrentMaterials() {
  _drivePickerForMaterialsModal = true;
  populateDriveAttachSelect();
  const ctx = state.activeMaterialsContext;
  const sel = document.getElementById('drive-attach-lesson');
  if (ctx && sel) {
    const targetVal = `${ctx.dateISO}__${ctx.lessonId}`;
    if (!Array.from(sel.options).some(o => o.value === targetVal)) {
      const opt = document.createElement('option');
      opt.value = targetVal;
      opt.textContent = `${ctx.dateDisplay} • ${ctx.className} • ${ctx.subjectName}`;
      sel.insertBefore(opt, sel.firstChild);
    }
    sel.value = targetVal;
  }
  document.getElementById('drive-modal').classList.add('open');
  if (cachedDriveFolders.length === 0) await loadDriveFiles(false);
}

function attachSchoolDriveFileToLesson(fileName, fileUrl) {
  if (_drivePickerForMaterialsModal && state.activeMaterialsContext) {
    const rows = Array.from(document.querySelectorAll('#mat-presentations-list .pres-link-row'));
    const emptyRow = rows.find(r => {
      const t = r.querySelector('.pres-title-input')?.value.trim();
      const u = r.querySelector('.pres-url-input')?.value.trim();
      return !t && !u;
    });
    if (emptyRow) {
      emptyRow.querySelector('.pres-title-input').value = fileName;
      emptyRow.querySelector('.pres-url-input').value = fileUrl;
    } else {
      addPresentationLinkRow(fileName, fileUrl);
    }
    _drivePickerForMaterialsModal = false;
    document.getElementById('drive-modal').classList.remove('open');
    showToast(`📁 «${fileName}» добавлен в материалы урока`);
    return;
  }

  const sel = document.getElementById('drive-attach-lesson');
  if (!sel || !sel.value) {
    showToast('Выберите урок в списке сверху');
    return;
  }
  const [dateISO, lessonId] = sel.value.split('__');
  const matKey = getMaterialsKey(dateISO, lessonId);
  const curMat = getLessonMaterials(dateISO, lessonId);
  curMat.presentations.push({ title: fileName, url: fileUrl });
  state.lessonMaterials[matKey] = curMat;
  saveState();
  renderAll();
  showToast(`Файл «${fileName}» прикреплён к уроку`);
}

async function openDriveModal() {
  _drivePickerForMaterialsModal = false;
  populateDriveAttachSelect();
  document.getElementById('drive-modal').classList.add('open');
  if (cachedDriveFolders.length === 0) await loadDriveFiles(false);
}

async function loadDriveFiles(force) {
  const box = document.getElementById('drive-list');
  box.textContent = 'Загрузка файлов с Google Диска...';
  try {
    if (!requireCloudCredentials()) { box.textContent = 'Укажите URL скрипта и токен в настройках облака (🔑).'; return; }
    const url = `${getCloudApiUrl()}?action=files&token=${encodeURIComponent(getCloudToken())}`;
    const res = await fetchWithTimeout(url);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Не удалось получить файлы');
    cachedDriveFolders = json.folders || [];
    renderDriveList();
  } catch (e) {
    box.textContent = 'Ошибка загрузки файлов: ' + (e.name === 'AbortError' ? 'Превышено время ожидания ответа Apps Script' : e.message);
  }
}

function renderDriveList() {
  const q = (document.getElementById('drive-filter').value || '').toLowerCase().trim();
  const box = document.getElementById('drive-list');
  box.innerHTML = '';

  cachedDriveFolders.forEach(group => {
    const matched = group.files.filter(f => !q || f.name.toLowerCase().includes(q) || group.folder.toLowerCase().includes(q));
    if (!matched.length) return;

    const wrap = document.createElement('div');
    wrap.className = 'drive-group';
    wrap.innerHTML = `<h4>${escapeHtml(group.folder)} (${matched.length})</h4>`;

    matched.forEach(file => {
      const row = document.createElement('div');
      row.className = 'drive-item';
      row.style.gap = '8px';

      const a = document.createElement('a');
      a.href = file.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.style.cssText = 'flex:1;text-decoration:none;color:#0f172a;font-weight:500;';
      a.textContent = file.name;

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;align-items:center;gap:6px;flex-shrink:0;';

      const attachBtn = document.createElement('button');
      attachBtn.type = 'button';
      attachBtn.textContent = '+ К уроку';
      attachBtn.style.cssText = 'background:#fef3c7;color:#92400e;border:1px solid #f59e0b;border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700;cursor:pointer;';
      attachBtn.onclick = () => attachSchoolDriveFileToLesson(file.name, file.url);

      const openLink = document.createElement('a');
      openLink.href = file.url;
      openLink.target = '_blank';
      openLink.rel = 'noopener noreferrer';
      openLink.textContent = 'Открыть ↗';
      openLink.style.cssText = 'color:#3b82f6;font-size:12px;text-decoration:none;font-weight:600;';

      actions.appendChild(attachBtn);
      actions.appendChild(openLink);
      row.appendChild(a);
      row.appendChild(actions);
      wrap.appendChild(row);
    });

    box.appendChild(wrap);
  });

  if (!box.innerHTML) {
    box.textContent = 'Файлы не найдены.';
  }
}


// Регистрация публичного API модуля в глобальной области и ES-экспорт
Object.assign(globalThis, {
  CLOUD_API_URL_KEY,
  CLOUD_TOKEN_KEY,
  getCloudApiUrl,
  getCloudToken,
  hasCloudCredentials,
  requireCloudCredentials,
  openCloudAuthModal,
  closeCloudAuthModal,
  toggleCloudTokenVisibility,
  testCloudAuthConnection,
  saveCloudAuthForm,
  clearCloudAuthCredentials,
  setCloudStatus,
  fetchWithTimeout,
  PORTAL_CLOUD_UPDATED_KEY,
  buildCleanPortalDump,
  extractPortalStateFromDump,
  applyCleanPortalDump,
  mergePortalStateObjects,
  openCloudConflictModal,
  closeCloudConflictModal,
  resolveCloudConflict,
  cloudSave,
  cloudSaveBeaconFallback,
  cloudLoad,
  autoSyncFromCloudOnLoad,
  CLOUD_AUTOSAVE_KEY,
  CLOUD_AUTOSAVE_INTERVAL_MS,
  isCloudAutosaveEnabled,
  initCloudAutosaveUI,
  toggleCloudAutosave,
  runCloudAutosaveTick,
  scheduleMinuteCloudSave,
  markCloudDirty,
  importFullBackupJson,
  populateDriveAttachSelect,
  openDrivePickerForCurrentMaterials,
  attachSchoolDriveFileToLesson,
  openDriveModal,
  loadDriveFiles,
  renderDriveList,
});

export {
  CLOUD_API_URL_KEY,
  CLOUD_TOKEN_KEY,
  getCloudApiUrl,
  getCloudToken,
  hasCloudCredentials,
  requireCloudCredentials,
  openCloudAuthModal,
  closeCloudAuthModal,
  toggleCloudTokenVisibility,
  testCloudAuthConnection,
  saveCloudAuthForm,
  clearCloudAuthCredentials,
  setCloudStatus,
  fetchWithTimeout,
  PORTAL_CLOUD_UPDATED_KEY,
  buildCleanPortalDump,
  extractPortalStateFromDump,
  applyCleanPortalDump,
  mergePortalStateObjects,
  openCloudConflictModal,
  closeCloudConflictModal,
  resolveCloudConflict,
  cloudSave,
  cloudSaveBeaconFallback,
  cloudLoad,
  autoSyncFromCloudOnLoad,
  CLOUD_AUTOSAVE_KEY,
  CLOUD_AUTOSAVE_INTERVAL_MS,
  isCloudAutosaveEnabled,
  initCloudAutosaveUI,
  toggleCloudAutosave,
  runCloudAutosaveTick,
  scheduleMinuteCloudSave,
  markCloudDirty,
  importFullBackupJson,
  populateDriveAttachSelect,
  openDrivePickerForCurrentMaterials,
  attachSchoolDriveFileToLesson,
  openDriveModal,
  loadDriveFiles,
  renderDriveList,
};
