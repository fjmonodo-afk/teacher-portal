// Профиль учителя, мастер первого запуска (3 шага), редактор/импортёр КТП и сдвиги КТП

// ==========================================
// 5. ПОДСТАНОВКА ТЕМЫ ИЗ КТП ДЛЯ УРОКА И ДАТЫ
// ==========================================
function getLessonKtpInfo(lesson, dateObj) {
    const dayId = Number(lesson.day);
    const cls = (lesson.className || '').toUpperCase();
    const isLitDay = (dayId === 2 || dayId === 4);

    let subjectName = lesson.subject;
    if (!subjectName) {
        if (cls === '5В') {
            subjectName = dayId === 5 ? 'Чтение и развитие речи' : 'Русский язык';
        } else {
            subjectName = isLitDay ? 'Русская литература' : 'Русский язык';
        }
    }

    const courseKey = resolveKtpCourseKey(cls, subjectName, lesson.shift === 'home', dayId);
    const list = getKtpList(courseKey);
    if (!courseKey || !list.length) {
        return { subjectName, courseKey, ktpEntry: null };
    }
    const targetStr = formatDateDDMMYYYY(dateObj);

    let foundIdx = list.findIndex(item => item[1] === targetStr);

    if (foundIdx === -1) {
        const targetTime = dateObj.getTime();
        const oneDayMs = 24 * 60 * 60 * 1000;
        foundIdx = list.findIndex(item => {
            if (/СОР|СОЧ/i.test(item[2] || '')) return false; // СОР/СОЧ привязываем строго к своей дате
            const itemDate = parseDDMMYYYY(item[1]);
            return Math.abs(itemDate.getTime() - targetTime) <= oneDayMs;
        });
    }

    const offsetKey = `${cls}_${courseKey}`;
    const offset = Number((state.ktpOffsets && state.ktpOffsets[offsetKey]) || 0);
    let found = null;
    if (foundIdx !== -1) {
        const shiftedIdx = Math.max(0, Math.min(list.length - 1, foundIdx + offset));
        found = list[shiftedIdx];
    }

    return {
        subjectName,
        courseKey,
        offset,
        ktpEntry: found ? { num: found[0], date: found[1], topic: found[2] } : null
    };
}

function getClassStyle(className) {
    const cls = (className || '').toUpperCase();
    if (cls === '5В') {
        return {
            border: 'border-orange-500/35',
            bg: 'bg-orange-950/20',
            accent: 'border-l-orange-500',
            badgeBg: 'bg-orange-500',
            badgeText: 'text-neutral-950'
        };
    }
    if (cls === '7Б') {
        return {
            border: 'border-red-500/35',
            bg: 'bg-red-950/20',
            accent: 'border-l-red-500',
            badgeBg: 'bg-red-600',
            badgeText: 'text-white'
        };
    }
    if (cls === '6В') {
        return {
            border: 'border-amber-400/35',
            bg: 'bg-amber-950/20',
            accent: 'border-l-amber-400',
            badgeBg: 'bg-amber-400',
            badgeText: 'text-neutral-950'
        };
    }
    if (cls === '6Г') {
        return {
            border: 'border-yellow-500/35',
            bg: 'bg-yellow-950/20',
            accent: 'border-l-yellow-500',
            badgeBg: 'bg-yellow-400',
            badgeText: 'text-neutral-950'
        };
    }
    return {
        border: 'border-zinc-700',
        bg: 'bg-neutral-900',
        accent: 'border-l-amber-400',
        badgeBg: 'bg-zinc-200',
        badgeText: 'text-neutral-950'
    };
}

// ==========================================
// 10. СПРАВОЧНИК КТП И ЭКСПОРТ / СБРОС
// ==========================================
function openKtpBrowserModal() {
    const modal = document.getElementById('ktp-browser-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    const courses = getAllKtpCourses();
    if (!courses.some(c => c.key === state.ktpBrowserCourse) && courses.length) {
        state.ktpBrowserCourse = courses[0].key;
    }
    renderKtpCourseTabs();
    renderKtpBrowserTable();
    if (window.lucide) lucide.createIcons();
}

function closeKtpBrowserModal() {
    const modal = document.getElementById('ktp-browser-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function renderKtpCourseTabs() {
    const box = document.getElementById('ktp-course-tabs');
    if (!box) return;
    const courses = getAllKtpCourses();
    box.innerHTML = courses.map(c => {
        const active = c.key === state.ktpBrowserCourse;
        return `<button type="button" onclick="selectKtpCourse('${escapeJsArg(c.key)}')" data-ktp-tab="${escapeHtml(c.key)}" class="ktp-tab-btn px-3 py-1.5 rounded-xl text-xs font-bold transition ${active ? 'bg-amber-400 text-neutral-950' : 'bg-neutral-800 text-zinc-300 hover:bg-neutral-700'}">${escapeHtml(c.label)} (${c.count} ч)${c.isEdited && c.builtin ? ' ✎' : ''}</button>`;
    }).join('');
}

function selectKtpCourse(courseKey) {
    state.ktpBrowserCourse = courseKey;
    renderKtpCourseTabs();
    renderKtpBrowserTable();
}

function ensureEditableKtpList(courseKey) {
    if (!state.customKtp) state.customKtp = {};
    if (!Array.isArray(state.customKtp[courseKey])) {
        state.customKtp[courseKey] = JSON.parse(JSON.stringify(KTP_DATABASE[courseKey] || []));
    }
    return state.customKtp[courseKey];
}

function toggleKtpImportPanel() {
    const p = document.getElementById('ktp-import-panel');
    if (!p) return;
    p.classList.toggle('hidden');
    const cur = getAllKtpCourses().find(c => c.key === state.ktpBrowserCourse);
    const lbl = document.getElementById('ktp-import-target-name');
    if (lbl) lbl.textContent = cur ? cur.label : state.ktpBrowserCourse;
}

function openCreateCustomKtpCourse() {
    const clsPat = prompt('Для какого класса или параллели создаём КТП? (например: 8А или 8 для всей параллели):', '');
    if (clsPat === null || !clsPat.trim()) return;
    const prof = getTeacherProfile();
    const subj = prompt('Название предмета (точно как в расписании):', prof.subjects[0] || 'Математика');
    if (subj === null || !subj.trim()) return;
    const cleanCls = clsPat.trim().toUpperCase();
    const cleanSubj = subj.trim();
    const key = `custom_ktp_${Date.now()}`;
    if (!state.ktpCourseMeta) state.ktpCourseMeta = {};
    if (!state.customKtp) state.customKtp = {};
    state.ktpCourseMeta[key] = {
        label: `${cleanCls} • ${cleanSubj}`,
        classPattern: cleanCls,
        subjectName: cleanSubj
    };
    state.customKtp[key] = [];
    state.ktpBrowserCourse = key;
    saveState();
    renderKtpCourseTabs();
    renderKtpBrowserTable();
    const p = document.getElementById('ktp-import-panel');
    if (p && p.classList.contains('hidden')) toggleKtpImportPanel();
    showToast(`Создан курс КТП: ${cleanCls} • ${cleanSubj}. Теперь вставьте строки из Excel!`);
}

function normalizeKtpDateStr(rawDate) {
    const s = String(rawDate || '').trim();
    // YYYY-MM-DD -> DD.MM.YYYY
    const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (iso) return `${iso[3].padStart(2, '0')}.${iso[2].padStart(2, '0')}.${iso[1]}`;
    // DD.MM.YYYY or DD/MM/YYYY or DD.MM.YY or DD.MM
    const dm = s.match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?$/);
    if (dm) {
        const dd = dm[1].padStart(2, '0');
        const mm = dm[2].padStart(2, '0');
        let yy = dm[3] ? (dm[3].length === 2 ? '20' + dm[3] : dm[3]) : String(inferAcademicYearForMonth(Number(mm)));
        return `${dd}.${mm}.${yy}`;
    }
    return s;
}

function parseKtpImportRows(rawText) {
    const lines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const rows = [];
    let autoNum = 1;
    for (const line of lines) {
        let parts = null;
        if (line.includes('\t')) parts = line.split('\t').map(x => x.trim());
        else if (line.includes(';')) parts = line.split(';').map(x => x.trim());
        else if (line.includes('|')) parts = line.replace(/^\||\|$/g, '').split('|').map(x => x.trim());

        let num = autoNum, dateStr = '', topic = '';
        if (parts && parts.length >= 3) {
            const p0Num = parseInt(parts[0].replace(/[^\d]/g, ''), 10);
            if (!isNaN(p0Num) && /\d{1,2}[./-]\d{1,2}/.test(parts[1])) {
                num = p0Num;
                dateStr = normalizeKtpDateStr(parts[1]);
                topic = parts.slice(2).join(' ').trim();
            } else if (/\d{1,2}[./-]\d{1,2}/.test(parts[0])) {
                dateStr = normalizeKtpDateStr(parts[0]);
                topic = parts.slice(1).join(' ').trim();
            } else {
                continue; // заголовок таблицы
            }
        } else if (parts && parts.length === 2 && /\d{1,2}[./-]\d{1,2}/.test(parts[0])) {
            dateStr = normalizeKtpDateStr(parts[0]);
            topic = parts[1];
        } else {
            const m = line.match(/^(?:(\d+)[.)]?\s+)?(\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?|\d{4}-\d{2}-\d{2})\s+(.+)$/);
            if (!m) continue;
            if (m[1]) num = parseInt(m[1], 10);
            dateStr = normalizeKtpDateStr(m[2]);
            topic = m[3].trim();
        }
        if (dateStr && topic) {
            rows.push([num, dateStr, topic]);
            autoNum = num + 1;
        }
    }
    return rows;
}

function runKtpBulkImport(mode) {
    const ta = document.getElementById('ktp-import-textarea');
    if (!ta || !ta.value.trim()) {
        showToast('Вставьте строки КТП в поле импорта');
        return;
    }
    const parsed = parseKtpImportRows(ta.value);
    if (!parsed.length) {
        showToast('Не удалось распознать строки. Формат: № [Tab] ДД.ММ.ГГГГ [Tab] Тема');
        return;
    }
    if (typeof pushAutoSnapshot === 'function') pushAutoSnapshot(`Импорт КТП (${state.ktpBrowserCourse})`);
    const list = ensureEditableKtpList(state.ktpBrowserCourse);
    if (mode === 'replace') {
        state.customKtp[state.ktpBrowserCourse] = parsed;
    } else {
        const startNum = list.length + 1;
        parsed.forEach((r, i) => list.push([r[0] || (startNum + i), r[1], r[2]]));
    }
    ta.value = '';
    saveState();
    renderKtpCourseTabs();
    renderKtpBrowserTable();
    renderAll();
    showToast(`Импортировано тем КТП: ${parsed.length}`);
}

function addKtpRowInteractive() {
    const list = ensureEditableKtpList(state.ktpBrowserCourse);
    const nextNum = list.length + 1;
    const dateIn = prompt('Дата урока (ДД.ММ.ГГГГ):', formatDateDDMMYYYY(new Date()));
    if (dateIn === null || !dateIn.trim()) return;
    const topicIn = prompt('Тема урока по КТП:', '');
    if (topicIn === null || !topicIn.trim()) return;
    list.push([nextNum, normalizeKtpDateStr(dateIn), topicIn.trim()]);
    saveState();
    renderKtpCourseTabs();
    renderKtpBrowserTable();
    renderAll();
    showToast('Строка добавлена в КТП');
}

function editKtpRowInteractive(rowIdx) {
    const list = ensureEditableKtpList(state.ktpBrowserCourse);
    const item = list[rowIdx];
    if (!item) return;
    const newDate = prompt(`Дата урока №${item[0]} (ДД.ММ.ГГГГ):`, item[1]);
    if (newDate === null) return;
    const newTopic = prompt(`Тема урока №${item[0]}:`, item[2]);
    if (newTopic === null) return;
    list[rowIdx] = [item[0], normalizeKtpDateStr(newDate) || item[1], newTopic.trim() || item[2]];
    saveState();
    renderKtpCourseTabs();
    renderKtpBrowserTable();
    renderAll();
    showToast('Строка КТП обновлена');
}

function deleteKtpRowInteractive(rowIdx) {
    const list = ensureEditableKtpList(state.ktpBrowserCourse);
    if (!list[rowIdx]) return;
    if (!confirm(`Удалить урок №${list[rowIdx][0]} (${list[rowIdx][1]}) из КТП?`)) return;
    list.splice(rowIdx, 1);
    list.forEach((it, idx) => { it[0] = idx + 1; });
    saveState();
    renderKtpCourseTabs();
    renderKtpBrowserTable();
    renderAll();
    showToast('Строка удалена из КТП');
}

function resetOrDeleteCurrentKtpCourse() {
    const key = state.ktpBrowserCourse;
    const isBuiltin = Boolean(BUILTIN_KTP_META[key]);
    if (isBuiltin) {
        if (!confirm('Вернуть этот встроенный курс КТП к исходному виду?')) return;
        if (state.customKtp) delete state.customKtp[key];
        showToast('Курс КТП сброшен к исходному');
    } else {
        if (!confirm('Удалить этот пользовательский курс КТП целиком?')) return;
        if (state.customKtp) delete state.customKtp[key];
        if (state.ktpCourseMeta) delete state.ktpCourseMeta[key];
        const left = getAllKtpCourses();
        state.ktpBrowserCourse = left.length ? left[0].key : '6_rus';
        showToast('Пользовательский курс КТП удалён');
    }
    saveState();
    renderKtpCourseTabs();
    renderKtpBrowserTable();
    renderAll();
}

function copyCurrentKtpForExcel() {
    const list = getKtpList(state.ktpBrowserCourse);
    if (!list.length) {
        showToast('В этом курсе пока нет строк');
        return;
    }
    const tsv = ['№\tДата\tТема урока', ...list.map(r => `${r[0]}\t${r[1]}\t${r[2]}`)].join('\n');
    copyTextSafe(tsv);
    showToast(`Скопировано строк КТП: ${list.length} (можно вставить в Excel)`);
}

function renderKtpBrowserTable() {
    const tbody = document.getElementById('ktp-browser-tbody');
    if (!tbody) return;
    const list = getKtpList(state.ktpBrowserCourse);
    const curCourse = getAllKtpCourses().find(c => c.key === state.ktpBrowserCourse);
    const statusLbl = document.getElementById('ktp-course-status-label');
    const resetBtn = document.getElementById('ktp-reset-course-btn');
    const impTarget = document.getElementById('ktp-import-target-name');
    if (impTarget && curCourse) impTarget.textContent = curCourse.label;
    if (statusLbl && curCourse) {
        statusLbl.textContent = `${curCourse.label} • Тем: ${list.length}${curCourse.isEdited ? (curCourse.builtin ? ' • Изменено вами' : ' • Пользовательский курс') : ' • Базовый шаблон'}`;
    }
    if (resetBtn && curCourse) {
        if (curCourse.isEdited) {
            resetBtn.classList.remove('hidden');
            resetBtn.textContent = curCourse.builtin ? '↺ Сбросить к базовому' : '🗑 Удалить курс';
        } else {
            resetBtn.classList.add('hidden');
        }
    }

    const query = (document.getElementById('ktp-search-input')?.value || '').toLowerCase().trim();
    const indexed = list.map((item, origIdx) => ({ item, origIdx }));
    const filtered = query
        ? indexed.filter(({ item }) => String(item[0]).includes(query) || String(item[1]).toLowerCase().includes(query) || String(item[2]).toLowerCase().includes(query))
        : indexed;

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="py-8 text-center text-zinc-500">Тем пока нет. Нажмите «Импорт КТП» или «+ Добавить строку» выше.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(({ item, origIdx }) => {
        const isSum = /СОР|СОЧ/i.test(item[2]);
        const isoDate = toInputDateValue(parseDDMMYYYY(item[1]));
        return `
            <tr class="hover:bg-neutral-900/90 transition">
                <td class="py-2 px-3 font-bold text-amber-400">${item[0]}</td>
                <td class="py-2 px-3 text-zinc-300 tabular-nums">${escapeHtml(item[1])}</td>
                <td class="py-2 px-3 ${isSum ? 'text-red-300 font-semibold' : 'text-zinc-200'}">${escapeHtml(item[2])}</td>
                <td class="py-2 px-3 text-right whitespace-nowrap space-x-1">
                    <button type="button" onclick="editKtpRowInteractive(${origIdx})" class="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-700 text-zinc-300 hover:text-amber-300 border border-zinc-700 text-xs transition" title="Редактировать дату/тему">✏️</button>
                    <button type="button" onclick="deleteKtpRowInteractive(${origIdx})" class="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-red-600 text-zinc-400 hover:text-white border border-zinc-700 text-xs transition" title="Удалить строку">🗑</button>
                    <button type="button" onclick="jumpToDate('${isoDate}'); closeKtpBrowserModal();" class="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-amber-400 text-amber-300 hover:text-neutral-950 border border-amber-400/30 text-xs font-bold transition">
                        Перейти
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

// ==========================================
// 10.5. ПРОФИЛЬ УЧИТЕЛЯ И МАСТЕР ПЕРВОГО ЗАПУСКА (V19)
// ==========================================
function applyProfileToUI() {
    const p = getTeacherProfile();
    document.title = `Личный кабинет учителя — Расписание и КТП (${p.academicYear})`;
    const sub = document.getElementById('sidebar-profile-subtitle');
    if (sub) sub.textContent = `${p.shortName} • ${p.academicYear}`;
    const hdrBadge = document.getElementById('header-school-badge');
    if (hdrBadge) hdrBadge.textContent = p.schoolName;
    const foot = document.getElementById('footer-school-label');
    if (foot) foot.textContent = `${p.schoolFull} • Личный органайзер учителя`;
    const repBadge = document.getElementById('reports-school-badge');
    if (repBadge) repBadge.textContent = `${p.schoolName} • Шаблон анализа`;
    const ktpTitle = document.getElementById('ktp-modal-title-year');
    if (ktpTitle) ktpTitle.textContent = `Календарно-тематическое планирование (${p.academicYear})`;

    // Обновляем списки предметов в фильтрах и подсказках
    const allSubjects = Array.from(new Set([
        ...p.subjects,
        ...(state.lessons || []).map(l => l.subject).filter(Boolean)
    ]));
    const dl = document.getElementById('subject-suggestions');
    if (dl) dl.innerHTML = allSubjects.map(s => `<option value="${escapeHtml(s)}"></option>`).join('');
    const repSel = document.getElementById('reports-subject-filter');
    if (repSel) {
        const cur = repSel.value || 'ALL';
        repSel.innerHTML = `<option value="ALL">Все предметы класса</option>` + allSubjects.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
        if (allSubjects.includes(cur)) repSel.value = cur;
    }
    const qSel = document.getElementById('quarter-subject-select');
    if (qSel) {
        const cur = qSel.value;
        qSel.innerHTML = allSubjects.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
        if (allSubjects.includes(cur)) qSel.value = cur;
    }
    // Подсказки классов
    const allClasses = Array.from(new Set([
        ...(state.lessons || []).map(l => l.className).filter(Boolean),
        ...Object.keys(state.rosters || {})
    ]));
    const cDl = document.getElementById('class-suggestions');
    if (cDl) cDl.innerHTML = allClasses.map(c => `<option value="${escapeHtml(c)}"></option>`).join('');
}

function openProfileModal() {
    const p = getTeacherProfile();
    const setV = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
    setV('prof-full-name', p.fullName === 'Учитель' ? '' : p.fullName);
    setV('prof-short-name', p.shortName === 'Педагог' ? '' : p.shortName);
    setV('prof-school-name', p.schoolName);
    setV('prof-city', p.city);
    setV('prof-academic-year', p.academicYear);
    setV('prof-subjects', p.subjects.join(', '));
    for (let q = 1; q <= 4; q++) {
        const [s, e] = getQuarterBounds(q);
        setV(`prof-q${q}-start`, toInputDateValue(s));
        setV(`prof-q${q}-end`, toInputDateValue(e));
    }
    const m = document.getElementById('profile-modal');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
    if (window.lucide) lucide.createIcons();
}

function closeProfileModal() {
    const m = document.getElementById('profile-modal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
}

function saveProfileForm(e) {
    e.preventDefault();
    const fullName = (document.getElementById('prof-full-name')?.value || '').trim() || 'Учитель';
    const shortIn = (document.getElementById('prof-short-name')?.value || '').trim();
    const schoolName = (document.getElementById('prof-school-name')?.value || '').trim() || 'Общеобразовательная школа';
    const city = (document.getElementById('prof-city')?.value || '').trim();
    const academicYear = (document.getElementById('prof-academic-year')?.value || '').trim() || '2026–2027';
    const subjRaw = (document.getElementById('prof-subjects')?.value || '').trim();
    const subjects = subjRaw ? subjRaw.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean) : DEFAULT_PROFILE.subjects;
    const quarters = {};
    for (let q = 1; q <= 4; q++) {
        const s = document.getElementById(`prof-q${q}-start`)?.value || DEFAULT_PROFILE.quarters[q][0];
        const en = document.getElementById(`prof-q${q}-end`)?.value || DEFAULT_PROFILE.quarters[q][1];
        quarters[q] = [s, en];
    }
    state.profile = {
        fullName,
        shortName: shortIn || makeShortTeacherName(fullName),
        schoolName,
        city,
        academicYear,
        subjects,
        quarters,
        onboardingDone: true
    };
    saveState();
    applyProfileToUI();
    renderAll();
    if (state.activeMainSection === 'grades_reports') renderGradesAndReportsSection();
    closeProfileModal();
    showToast('✅ Профиль и настройки школы сохранены');
}

let _onbStep = 1;
function openOnboardingModal(forceOpen = false) {
    if (!forceOpen && state.profile && state.profile.onboardingDone) return;
    _onbStep = 1;
    const p = getTeacherProfile();
    const setV = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
    setV('onb-full-name', p.fullName === 'Учитель' ? '' : p.fullName);
    setV('onb-school-name', p.schoolName === 'Общеобразовательная школа' ? '' : p.schoolName);
    setV('onb-city', p.city);
    setV('onb-year', p.academicYear);
    setV('onb-subjects', p.subjects.join(', '));
    renderOnbStepUI();
    const m = document.getElementById('onboarding-modal');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
    if (window.lucide) lucide.createIcons();
}

function closeOnboardingModal(markDone = true) {
    if (markDone) {
        state.profile = { ...getTeacherProfile(), onboardingDone: true };
        saveState();
    }
    const m = document.getElementById('onboarding-modal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
}

function renderOnbStepUI() {
    const titles = {
        1: 'Шаг 1 из 3 • Профиль педагога и школа',
        2: 'Шаг 2 из 3 • Ваши классы и списки учеников',
        3: 'Шаг 3 из 3 • Базовое расписание уроков'
    };
    const sub = document.getElementById('onb-step-subtitle');
    if (sub) sub.textContent = titles[_onbStep] || '';
    for (let s = 1; s <= 3; s++) {
        const el = document.getElementById(`onb-step-${s}`);
        const ind = document.getElementById(`onb-ind-${s}`);
        if (el) el.classList.toggle('hidden', s !== _onbStep);
        if (ind) ind.className = `flex-1 h-1.5 rounded-full ${s <= _onbStep ? 'bg-amber-400' : 'bg-zinc-800'}`;
    }
    const prevBtn = document.getElementById('onb-prev-btn');
    const nextBtn = document.getElementById('onb-next-btn');
    if (prevBtn) prevBtn.classList.toggle('hidden', _onbStep === 1);
    if (nextBtn) nextBtn.textContent = _onbStep === 3 ? 'Завершить ✓' : 'Далее →';
    if (_onbStep === 2) renderOnbClassesSummary();
    if (_onbStep === 3) renderOnbLessonsSummary();
}

function onbGoStep(delta) {
    if (_onbStep === 1 && delta > 0) {
        const fn = (document.getElementById('onb-full-name')?.value || '').trim();
        const sn = (document.getElementById('onb-school-name')?.value || '').trim();
        const ct = (document.getElementById('onb-city')?.value || '').trim();
        const yr = (document.getElementById('onb-year')?.value || '').trim();
        const sb = (document.getElementById('onb-subjects')?.value || '').trim();
        const cur = getTeacherProfile();
        state.profile = {
            ...cur,
            fullName: fn || cur.fullName,
            shortName: fn ? makeShortTeacherName(fn) : cur.shortName,
            schoolName: sn || cur.schoolName,
            city: ct || cur.city,
            academicYear: yr || cur.academicYear,
            subjects: sb ? sb.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean) : cur.subjects
        };
        saveState();
        applyProfileToUI();
    }
    if (_onbStep === 3 && delta > 0) {
        closeOnboardingModal(true);
        applyProfileToUI();
        renderAll();
        showToast('🎉 Портал настроен и готов к работе!');
        return;
    }
    _onbStep = Math.max(1, Math.min(3, _onbStep + delta));
    renderOnbStepUI();
}

function onbAddClassWithRoster() {
    const clsInp = document.getElementById('onb-class-name');
    const rosInp = document.getElementById('onb-class-roster');
    const cls = (clsInp?.value || '').trim().toUpperCase();
    if (!cls) { showToast('Укажите название класса (например, 8А)'); return; }
    const names = (rosInp?.value || '').split(/\r?\n/).map(s => s.replace(/^\d+[.)]\s*/, '').trim()).filter(Boolean);
    state.rosters[cls] = names.map((name, idx) => ({ id: `${cls}_st_${Date.now()}_${idx}`, name }));
    if (clsInp) clsInp.value = '';
    if (rosInp) rosInp.value = '';
    saveState();
    renderOnbClassesSummary();
    showToast(`Класс ${cls} сохранён (${names.length} уч.)`);
}

function renderOnbClassesSummary() {
    const box = document.getElementById('onb-classes-summary');
    if (!box) return;
    const keys = Object.keys(state.rosters || {});
    if (!keys.length) {
        box.innerHTML = '<span class="text-zinc-500">Классы ещё не добавлены</span>';
        return;
    }
    box.innerHTML = keys.map(c => `<span class="px-2.5 py-1 rounded-lg bg-neutral-950 border border-zinc-800 text-amber-300 font-bold">${escapeHtml(c)}: ${(state.rosters[c] || []).length} уч.</span>`).join('');
}

function onbClearDefaultLessons() {
    if (!confirm('Очистить текущее расписание, чтобы составить своё с нуля?')) return;
    state.lessons = [];
    saveState();
    renderOnbLessonsSummary();
    showToast('Расписание очищено');
}

function onbAddScheduleLesson() {
    const day = Number(document.getElementById('onb-les-day')?.value || 1);
    const start = document.getElementById('onb-les-start')?.value || '08:00';
    const cls = (document.getElementById('onb-les-class')?.value || '').trim().toUpperCase();
    const subj = (document.getElementById('onb-les-subj')?.value || '').trim();
    if (!cls) { showToast('Укажите класс'); return; }
    const startM = timeToMinutes(start);
    const shift = startM < 13 * 60 + 30 ? '1' : '2';
    state.lessons.push({
        id: `custom-${Date.now()}-${Math.floor(Math.random()*1000)}`,
        day, shift, number: 1, start, end: minutesToTime(startM + 40),
        className: cls, subject: subj, note: '', completed: false
    });
    if (!state.rosters[cls]) state.rosters[cls] = [];
    saveState();
    renderOnbLessonsSummary();
    showToast(`Добавлен урок: ${cls} (${start})`);
}

function renderOnbLessonsSummary() {
    const box = document.getElementById('onb-lessons-summary');
    if (!box) return;
    if (!state.lessons.length) {
        box.textContent = 'Уроков пока нет — добавьте их выше или позже на главной странице.';
        return;
    }
    const dayShort = { 1: 'Пн', 2: 'Вт', 3: 'Ср', 4: 'Чт', 5: 'Пт' };
    box.innerHTML = state.lessons
        .slice()
        .sort((a, b) => Number(a.day) - Number(b.day) || timeToMinutes(a.start) - timeToMinutes(b.start))
        .map(l => `<div>• <strong>${dayShort[l.day] || l.day}</strong> ${l.start}–${l.end} — <span class="text-amber-300 font-bold">${escapeHtml(l.className)}</span> ${escapeHtml(l.subject || '')}</div>`)
        .join('');
}

function exportSchedule() {
    const mon = state.selectedMonday;
    const fri = getDateForDayOfWeek(mon, 5);
    const lines = [
        `РАСПИСАНИЕ И КТП УЧИТЕЛЯ (${getTeacherProfile().shortName.toUpperCase()}, ${getTeacherProfile().schoolName.toUpperCase()})`,
        `Учебная неделя: ${formatDateDDMMYYYY(mon)} — ${formatDateDDMMYYYY(fri)} (${getAcademicQuarterLabel(mon)})`,
        `====================================================================`,
        ``
    ];

    DAYS_CONFIG.forEach(day => {
        const dDate = getDateForDayOfWeek(mon, day.id);
        const dateISO = toInputDateValue(dDate);
        lines.push(`>>> ${day.name.toUpperCase()} (${formatDateDDMMYYYY(dDate)}) — ${day.subjectHint}`);
        const dayLessons = state.lessons
            .filter(l => Number(l.day) === day.id)
            .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

        if (dayLessons.length === 0) {
            lines.push(`  Уроков нет`);
        } else {
            dayLessons.forEach(l => {
                const ktpInfo = getLessonKtpInfo(l, dDate);
                const mat = getLessonMaterials(dateISO, l.id);
                lines.push(`  • ${l.start}–${l.end} | Класс ${l.className} | ${ktpInfo.subjectName}`);
                if (ktpInfo.ktpEntry) {
                    lines.push(`    Тема КТП (№${ktpInfo.ktpEntry.num}): ${ktpInfo.ktpEntry.topic}`);
                }
                if (mat.homework) {
                    lines.push(`    Д/З: ${mat.homework}`);
                }
                const dNote = getLessonNoteForDate(l, dateISO);
                if (dNote) {
                    lines.push(`    Заметка: ${dNote}`);
                }
            });
        }
        lines.push(``);
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Расписание_КТП_${toInputDateValue(mon)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Файл расписания на неделю скачан');
}

function openResetModal() {
    const modal = document.getElementById('reset-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeResetModal() {
    const modal = document.getElementById('reset-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function confirmResetSchedule() {
    if (typeof pushAutoSnapshot === 'function') pushAutoSnapshot('Перед сбросом расписания');
    state.lessons = JSON.parse(JSON.stringify(DEFAULT_LESSONS));
    state.rosters = buildInitialRosters();
    state.journalRecords = {};
    state.sorSochConfigs = {};
    state.lessonMaterials = {};
    state.lessonNotesByDate = {};
    state.completedByDate = {};
    state.edumarkSyncedByDate = {};
    state.ktpOffsets = {};
    state.driveFiles = JSON.parse(JSON.stringify(DEFAULT_DRIVE_FILES));
    state.aiReflections = [];
    state.aiSources = [];
    saveState();
    closeResetModal();
    renderAll();
    renderDriveRepository();
    renderAiMemoryList();
    renderAiSourcesList();
    showToast('Расписание, хранилище и память сброшены к исходным');
}


function updateKtpOffsetBadge() {
    const badge = document.getElementById('ktp-offset-badge');
    if (!badge) return;
    const activeCount = Object.values(state.ktpOffsets || {}).filter(v => Number(v) !== 0).length;
    if (activeCount > 0) {
        badge.textContent = String(activeCount);
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
}

function openKtpOffsetModal() {
    const modal = document.getElementById('ktp-offset-modal');
    if (!modal) return;
    renderKtpOffsetList();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons();
}

function closeKtpOffsetModal() {
    const modal = document.getElementById('ktp-offset-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function changeKtpOffset(key, delta) {
    if (!state.ktpOffsets) state.ktpOffsets = {};
    const cur = Number(state.ktpOffsets[key] || 0);
    state.ktpOffsets[key] = Math.max(-15, Math.min(15, cur + delta));
    saveState();
    renderKtpOffsetList();
    updateKtpOffsetBadge();
    renderAll();
}

function resetAllKtpOffsets() {
    state.ktpOffsets = {};
    saveState();
    renderKtpOffsetList();
    updateKtpOffsetBadge();
    renderAll();
    showToast('Сдвиги КТП сброшены');
}

function getDynamicKtpOffsetSlots() {
    const seen = new Set();
    const slots = [];
    (state.lessons || []).forEach(l => {
        const dObj = getDateForDayOfWeek(state.selectedMonday || new Date(), l.day);
        const info = getLessonKtpInfo(l, dObj);
        if (!info.courseKey) return;
        const cls = (l.className || '').toUpperCase();
        const key = `${cls}_${info.courseKey}`;
        if (seen.has(key)) return;
        seen.add(key);
        slots.push({ key, label: `${cls}${l.shift === 'home' ? ' (Надомное)' : ''} • ${info.subjectName}` });
    });
    return slots.length > 0 ? slots : KTP_OFFSET_SLOTS;
}

function renderKtpOffsetList() {
    const box = document.getElementById('ktp-offset-list');
    if (!box) return;
    box.innerHTML = getDynamicKtpOffsetSlots().map(slot => {
        const val = Number((state.ktpOffsets && state.ktpOffsets[slot.key]) || 0);
        const valText = val > 0 ? `+${val}` : String(val);
        const valCls = val === 0 ? 'text-zinc-400' : 'text-amber-300 font-extrabold';
        return `
            <div class="flex items-center justify-between gap-3 bg-neutral-950 border border-zinc-800 rounded-xl px-3.5 py-2.5">
                <span class="text-xs sm:text-sm font-semibold text-zinc-200">${slot.label}</span>
                <div class="flex items-center gap-2 shrink-0">
                    <button type="button" onclick="changeKtpOffset('${slot.key}', -1)" class="w-7 h-7 rounded-lg bg-neutral-800 hover:bg-red-600 text-white font-bold transition">−</button>
                    <span class="w-10 text-center text-sm tabular-nums ${valCls}">${valText}</span>
                    <button type="button" onclick="changeKtpOffset('${slot.key}', 1)" class="w-7 h-7 rounded-lg bg-neutral-800 hover:bg-emerald-600 text-white font-bold transition">+</button>
                </div>
            </div>
        `;
    }).join('');
}


// Регистрация публичного API модуля в глобальной области и ES-экспорт
Object.assign(globalThis, {
  getLessonKtpInfo,
  getClassStyle,
  openKtpBrowserModal,
  closeKtpBrowserModal,
  renderKtpCourseTabs,
  selectKtpCourse,
  ensureEditableKtpList,
  toggleKtpImportPanel,
  openCreateCustomKtpCourse,
  normalizeKtpDateStr,
  parseKtpImportRows,
  runKtpBulkImport,
  addKtpRowInteractive,
  editKtpRowInteractive,
  deleteKtpRowInteractive,
  resetOrDeleteCurrentKtpCourse,
  copyCurrentKtpForExcel,
  renderKtpBrowserTable,
  applyProfileToUI,
  openProfileModal,
  closeProfileModal,
  saveProfileForm,
  openOnboardingModal,
  closeOnboardingModal,
  renderOnbStepUI,
  onbGoStep,
  onbAddClassWithRoster,
  renderOnbClassesSummary,
  onbClearDefaultLessons,
  onbAddScheduleLesson,
  renderOnbLessonsSummary,
  exportSchedule,
  openResetModal,
  closeResetModal,
  confirmResetSchedule,
  updateKtpOffsetBadge,
  openKtpOffsetModal,
  closeKtpOffsetModal,
  changeKtpOffset,
  resetAllKtpOffsets,
  getDynamicKtpOffsetSlots,
  renderKtpOffsetList,
});

export {
  getLessonKtpInfo,
  getClassStyle,
  openKtpBrowserModal,
  closeKtpBrowserModal,
  renderKtpCourseTabs,
  selectKtpCourse,
  ensureEditableKtpList,
  toggleKtpImportPanel,
  openCreateCustomKtpCourse,
  normalizeKtpDateStr,
  parseKtpImportRows,
  runKtpBulkImport,
  addKtpRowInteractive,
  editKtpRowInteractive,
  deleteKtpRowInteractive,
  resetOrDeleteCurrentKtpCourse,
  copyCurrentKtpForExcel,
  renderKtpBrowserTable,
  applyProfileToUI,
  openProfileModal,
  closeProfileModal,
  saveProfileForm,
  openOnboardingModal,
  closeOnboardingModal,
  renderOnbStepUI,
  onbGoStep,
  onbAddClassWithRoster,
  renderOnbClassesSummary,
  onbClearDefaultLessons,
  onbAddScheduleLesson,
  renderOnbLessonsSummary,
  exportSchedule,
  openResetModal,
  closeResetModal,
  confirmResetSchedule,
  updateKtpOffsetBadge,
  openKtpOffsetModal,
  closeKtpOffsetModal,
  changeKtpOffset,
  resetAllKtpOffsets,
  getDynamicKtpOffsetSlots,
  renderKtpOffsetList,
};
