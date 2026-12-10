// Навигация бокового меню и библиотека ссылок Google Диска

// ==========================================
// 16. ПЕРЕКЛЮЧЕНИЕ РАЗДЕЛОВ БОКОВОГО МЕНЮ
// ==========================================
function switchMainSection(sectionKey) {
    state.activeMainSection = sectionKey;
    const sections = ['schedule', 'drive', 'ai_coach', 'grades_reports'];
    sections.forEach(sec => {
        const el = document.getElementById(`section-${sec}`);
        if (!el) return;
        if (sec === sectionKey) {
            el.classList.remove('hidden');
        } else {
            el.classList.add('hidden');
        }
    });

    const titleMap = {
        schedule: 'Расписание и КТП',
        drive: 'Хранилище • Google Диск',
        ai_coach: 'ИИ-методист и рефлексия',
        grades_reports: 'Оценки (СОР/СОЧ, четверть, год) и отчёты'
    };
    const headerTitle = document.getElementById('header-main-title');
    if (headerTitle) {
        headerTitle.textContent = titleMap[sectionKey] || 'Расписание и КТП';
    }

    document.querySelectorAll('.nav-section-btn').forEach(btn => {
        const target = btn.getAttribute('data-nav-section');
        const isMobile = btn.closest('.lg\\:hidden');
        if (target === sectionKey) {
            btn.className = isMobile
                ? 'nav-section-btn flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold bg-amber-400 text-neutral-950'
                : 'nav-section-btn w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-bold bg-amber-400 text-neutral-950 shadow-sm transition';
        } else {
            btn.className = isMobile
                ? 'nav-section-btn flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-semibold bg-neutral-950 text-zinc-300 border border-zinc-800'
                : 'nav-section-btn w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold text-zinc-300 hover:bg-neutral-800 hover:text-white transition';
        }
    });

    if (sectionKey === 'drive') {
        renderDriveRepository();
    } else if (sectionKey === 'ai_coach') {
        populateAiLessonSelector();
        renderAiMemoryList();
        renderAiSourcesList();
        renderAiCoachChat();
    } else if (sectionKey === 'grades_reports') {
        renderGradesAndReportsSection();
    }
    if (window.lucide) lucide.createIcons();
}

function updateSidebarCounters() {
    const driveCnt = document.getElementById('nav-drive-count');
    const aiCnt = document.getElementById('nav-ai-count');
    const repCnt = document.getElementById('nav-reports-count');
    if (driveCnt) driveCnt.textContent = state.driveFiles.length;
    if (aiCnt) aiCnt.textContent = state.aiReflections.length + state.aiSources.length;
    const clsCount = Object.keys(state.rosters || {}).length || 4;
    if (repCnt) repCnt.textContent = String(clsCount);
}

// ==========================================
// 17. ХРАНИЛИЩЕ И БИБЛИОТЕКА GOOGLE ДИСКА
// ==========================================
function setDriveFilterClass(cls) {
    state.driveFilterClass = cls;
    document.querySelectorAll('.drive-cls-btn').forEach(btn => {
        const val = btn.getAttribute('data-drive-cls');
        if (val === cls) {
            btn.className = 'drive-cls-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-400 text-neutral-950';
        } else {
            const cMap = { '7Б': 'text-red-400', '6В': 'text-amber-300', '6Г': 'text-yellow-400', '5В': 'text-orange-400', 'Общее': 'text-zinc-300' };
            btn.className = `drive-cls-btn px-3 py-1.5 rounded-xl text-xs font-semibold bg-neutral-950 ${cMap[val] || 'text-zinc-300'} border border-zinc-800 hover:bg-neutral-800`;
        }
    });
    renderDriveRepository();
}

function openAddDriveFileModal(fileId = null) {
    const modal = document.getElementById('drive-file-modal');
    const titleEl = document.getElementById('drive-modal-title');
    if (fileId) {
        const item = state.driveFiles.find(f => f.id === fileId);
        if (!item) return;
        titleEl.textContent = 'Редактировать материал';
        document.getElementById('drive-edit-id').value = item.id;
        document.getElementById('drive-file-title').value = item.title;
        document.getElementById('drive-file-class').value = item.className;
        document.getElementById('drive-file-type').value = item.type;
        document.getElementById('drive-file-url').value = item.url;
        document.getElementById('drive-file-desc').value = item.desc || '';
    } else {
        titleEl.textContent = 'Добавить материал в хранилище';
        document.getElementById('drive-edit-id').value = '';
        document.getElementById('drive-file-title').value = '';
        document.getElementById('drive-file-class').value = '7Б';
        document.getElementById('drive-file-type').value = 'presentation';
        document.getElementById('drive-file-url').value = '';
        document.getElementById('drive-file-desc').value = '';
    }
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeAddDriveFileModal() {
    const modal = document.getElementById('drive-file-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function saveDriveFileForm(e) {
    e.preventDefault();
    const editId = document.getElementById('drive-edit-id').value;
    const title = document.getElementById('drive-file-title').value.trim();
    const className = document.getElementById('drive-file-class').value;
    const type = document.getElementById('drive-file-type').value;
    const url = document.getElementById('drive-file-url').value.trim();
    const desc = document.getElementById('drive-file-desc').value.trim();

    if (editId) {
        const idx = state.driveFiles.findIndex(f => f.id === editId);
        if (idx !== -1) {
            state.driveFiles[idx] = { ...state.driveFiles[idx], title, className, type, url, desc };
        }
        showToast('Материал обновлён');
    } else {
        state.driveFiles.unshift({
            id: `drv-${Date.now()}`,
            title,
            className,
            type,
            url,
            desc
        });
        showToast('Файл добавлен в библиотеку');
    }
    saveState();
    closeAddDriveFileModal();
    renderDriveRepository();
}

function deleteDriveFile(fileId) {
    state.driveFiles = state.driveFiles.filter(f => f.id !== fileId);
    saveState();
    renderDriveRepository();
    showToast('Файл удалён из списка');
}

function attachDriveFileToLesson(fileId) {
    const file = state.driveFiles.find(f => f.id === fileId);
    if (!file) return;
    const candidates = state.lessons.filter(l => file.className === 'Общее' || l.className === file.className);
    const targetLesson = candidates[0] || state.lessons[0];
    if (!targetLesson) {
        showToast('Нет подходящего урока в расписании');
        return;
    }
    const dObj = getDateForDayOfWeek(state.selectedMonday, targetLesson.day);
    const dateISO = toInputDateValue(dObj);
    const matKey = getMaterialsKey(dateISO, targetLesson.id);
    const curMat = getLessonMaterials(dateISO, targetLesson.id);
    curMat.presentations.push({ title: file.title, url: file.url });
    state.lessonMaterials[matKey] = curMat;
    saveState();
    showToast(`Прикреплено к уроку ${targetLesson.className} (${formatDateShort(dObj)})`);
}

function renderDriveRepository() {
    const grid = document.getElementById('drive-files-grid');
    if (!grid) return;

    const typeFilter = document.getElementById('drive-type-filter')?.value || 'ALL';
    const query = (document.getElementById('drive-search-input')?.value || '').toLowerCase().trim();

    const filtered = state.driveFiles.filter(item => {
        if (state.driveFilterClass !== 'ALL' && item.className !== state.driveFilterClass) return false;
        if (typeFilter !== 'ALL' && item.type !== typeFilter) return false;
        if (query && !item.title.toLowerCase().includes(query) && !(item.desc || '').toLowerCase().includes(query)) return false;
        return true;
    });

    if (filtered.length === 0) {
        grid.innerHTML = `
            <div class="col-span-full bg-neutral-900 border border-dashed border-zinc-800 rounded-2xl p-10 text-center text-zinc-400 text-sm">
                По выбранным фильтрам файлов пока нет. Нажмите «Добавить файл / ссылку», чтобы сохранить презентацию с Google Диска.
            </div>
        `;
        return;
    }

    const typeMeta = {
        presentation: { label: 'Презентация', icon: 'presentation', color: 'text-red-400 bg-red-600/15 border-red-500/30' },
        handout: { label: 'Раздатка', icon: 'file-text', color: 'text-orange-400 bg-orange-500/15 border-orange-500/30' },
        sor: { label: 'СОР / СОЧ', icon: 'file-check-2', color: 'text-amber-300 bg-amber-400/15 border-amber-400/30' },
        folder: { label: 'Папка Диска', icon: 'folder', color: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30' },
        video: { label: 'Видео / Аудио', icon: 'play-circle', color: 'text-sky-400 bg-sky-500/15 border-sky-500/30' }
    };

    grid.innerHTML = filtered.map(item => {
        const meta = typeMeta[item.type] || typeMeta.presentation;
        return `
            <div class="bg-neutral-900 border border-zinc-800 hover:border-amber-400/40 rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-sm transition">
                <div class="space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                        <span class="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-lg border ${meta.color}">
                            <i data-lucide="${meta.icon}" class="w-3.5 h-3.5"></i>
                            <span>${meta.label}</span>
                        </span>
                        <span class="text-xs font-extrabold px-2 py-0.5 rounded-md bg-neutral-950 border border-zinc-800 text-amber-300">
                            ${escapeHtml(item.className)}
                        </span>
                    </div>
                    <h3 class="text-sm font-bold text-white leading-snug">${escapeHtml(item.title)}</h3>
                    ${item.desc ? `<p class="text-xs text-zinc-400 leading-relaxed line-clamp-2">${escapeHtml(item.desc)}</p>` : ''}
                </div>

                <div class="pt-3 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5">
                        <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold inline-flex items-center gap-1 transition">
                            <span>Открыть</span>
                            <i data-lucide="external-link" class="w-3 h-3"></i>
                        </a>
                        <button type="button" onclick="attachDriveFileToLesson('${item.id}')" class="px-2.5 py-1.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-amber-300 border border-amber-400/30 text-xs font-semibold transition" title="Прикрепить к ближайшему уроку класса">
                            + К уроку
                        </button>
                    </div>
                    <div class="flex items-center gap-1">
                        <button type="button" onclick="openAddDriveFileModal('${item.id}')" class="p-1.5 rounded-lg text-zinc-400 hover:text-amber-400 hover:bg-neutral-800 transition" title="Редактировать">
                            <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" onclick="deleteDriveFile('${item.id}')" class="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-neutral-800 transition" title="Удалить">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
    if (window.lucide) lucide.createIcons();
}


// Регистрация публичного API модуля в глобальной области и ES-экспорт
Object.assign(globalThis, {
  switchMainSection,
  updateSidebarCounters,
  setDriveFilterClass,
  openAddDriveFileModal,
  closeAddDriveFileModal,
  saveDriveFileForm,
  deleteDriveFile,
  attachDriveFileToLesson,
  renderDriveRepository,
});

export {
  switchMainSection,
  updateSidebarCounters,
  setDriveFilterClass,
  openAddDriveFileModal,
  closeAddDriveFileModal,
  saveDriveFileForm,
  deleteDriveFile,
  attachDriveFileToLesson,
  renderDriveRepository,
};
