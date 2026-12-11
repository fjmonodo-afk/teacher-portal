// Главная точка входа портала учителя (Vite + модули + Supabase v21)
import './styles/main.css';
import './modules/icons.js';

// 1. Базовые данные и конфигурации
import './data/ktp-database.js';
import './data/defaults.js';

// 2. Состояние, хранилище и профиль
import './modules/state-storage.js';
import './modules/profile-ktp.js';

// 3. Рабочие модули интерфейса
import './modules/schedule.js';
import './modules/journal.js';
import './modules/reports.js';
import './modules/drive-library.js';
import './modules/ai-assistant.js';
import './modules/pwa.js';
import './modules/cloud-sync.js';
import './modules/supabase-auth.js';

function initPortal() {
  const wasEmptyDevice = !localStorage.getItem(getActiveStorageKey()) && !localStorage.getItem('teacher_portal_khomin_2026_2027_v1');
  loadState();
  state.selectedMonday = getMondayOfWeek(new Date());
  const gapsToggle = document.getElementById('toggle-gaps');
  if (gapsToggle) gapsToggle.checked = state.showGaps;

  applyProfileToUI();
  initPwaManifestAndIcon();
  updateBellIcon();
  updateKtpOffsetBadge();
  updateOnlyTodayBtnUI();
  if (typeof initCloudAutosaveUI === 'function') initCloudAutosaveUI();
  if (typeof updateAuthUI === 'function') updateAuthUI();
  updateSidebarCounters();
  renderAll();
  renderDriveRepository();
  populateAiLessonSelector();
  renderAiMemoryList();
  renderAiSourcesList();
  renderAiCoachChat();

  updateStorageMeter();
  registerOfflineServiceWorker();

  (async () => {
    const restoredFromIdb = wasEmptyDevice ? await restoreMainStateFromIdbIfEmpty() : false;
    const sbSignedIn = (typeof initSupabaseAuth === 'function') ? await initSupabaseAuth() : false;

    if (!sbSignedIn && typeof autoSyncFromCloudOnLoad === 'function') {
      await autoSyncFromCloudOnLoad(wasEmptyDevice && !restoredFromIdb);
    }

    if (
      wasEmptyDevice &&
      !restoredFromIdb &&
      !sbSignedIn &&
      !hasCloudCredentials() &&
      !(state.profile && state.profile.onboardingDone)
    ) {
      openOnboardingModal(false);
    }
  })();

  setInterval(updateLiveClockAndStatus, 1000);
}

if (document.readyState === 'complete') {
  initPortal();
} else {
  window.addEventListener('load', initPortal);
}
