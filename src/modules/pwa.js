// PWA-манифест, установка на Android / APK и регистрация Service Worker

// ==========================================
// 15. PWA-МАНИФЕСТ, ИКОНКА И ЭКСПОРТ ДЛЯ .APK
// ==========================================
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const wrap = document.getElementById('pwa-install-btn-wrap');
    if (wrap) wrap.classList.remove('hidden');
});

function initPwaManifestAndIcon() {
    try {
        const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#dc2626"/></linearGradient></defs><rect width="512" height="512" rx="112" fill="#0a0a0a"/><rect x="36" y="36" width="440" height="440" rx="92" fill="url(#g)"/><text x="256" y="295" font-family="sans-serif" font-size="165" font-weight="900" fill="#0a0a0a" text-anchor="middle">КТП</text></svg>`;
        const iconUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgIcon);
        const iconLink = document.getElementById('pwa-icon-link');
        if (iconLink) iconLink.href = iconUrl;

        const manifestObj = {
            name: 'Личный портал учителя: Расписание и КТП 2026–2027',
            short_name: 'КТП и Расписание',
            start_url: '.',
            display: 'standalone',
            background_color: '#0a0a0a',
            theme_color: '#0a0a0a',
            orientation: 'portrait-primary',
            icons: [
                {
                    src: iconUrl,
                    sizes: '512x512',
                    type: 'image/svg+xml',
                    purpose: 'any maskable'
                }
            ]
        };
        const manifestBlob = new Blob([JSON.stringify(manifestObj)], { type: 'application/manifest+json' });
        const manifestLink = document.getElementById('pwa-manifest-link');
        if (manifestLink) manifestLink.href = URL.createObjectURL(manifestBlob);
    } catch (err) {
        // Игнорируем ограничения песочницы
    }
}

function openInstallAppModal() {
    const modal = document.getElementById('install-app-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons();
}

function closeInstallAppModal() {
    const modal = document.getElementById('install-app-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

async function triggerNativePwaInstall() {
    if (!deferredInstallPrompt) {
        showToast('Откройте меню браузера (⋮) и нажмите «Добавить на главный экран»');
        return;
    }
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice && choice.outcome === 'accepted') {
        showToast('Приложение устанавливается на экран!');
    }
    deferredInstallPrompt = null;
    const wrap = document.getElementById('pwa-install-btn-wrap');
    if (wrap) wrap.classList.add('hidden');
}

function downloadStandaloneHtml() {
    const htmlContent = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'index.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Файл index.html скачан');
}

function registerOfflineServiceWorker() {
    if ('serviceWorker' in navigator && /^https?:/i.test(location.protocol)) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
}


// Регистрация публичного API модуля в глобальной области и ES-экспорт
Object.assign(globalThis, {
  initPwaManifestAndIcon,
  openInstallAppModal,
  closeInstallAppModal,
  triggerNativePwaInstall,
  downloadStandaloneHtml,
  registerOfflineServiceWorker,
});

export {
  initPwaManifestAndIcon,
  openInstallAppModal,
  closeInstallAppModal,
  triggerNativePwaInstall,
  downloadStandaloneHtml,
  registerOfflineServiceWorker,
};
