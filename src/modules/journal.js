// Журнал урока (ФО 1-10, СОР/СОЧ), сводная ведомость, голосовой ввод, карточка ученика и режим «На доску»

// ==========================================
// 12. ЖУРНАЛ УРОКА (ФО 1–10 И НАСТРАИВАЕМЫЕ СОР / СОЧ)
// ==========================================
function getJournalKey(dateISO, lessonId) {
    return `${dateISO}__${lessonId}`;
}

function getAssessmentKindForKey(key, ktpTopic = '') {
    const cfg = state.sorSochConfigs[key];
    if (cfg) {
        if (cfg.kind === 'FO' || cfg.enabled === false) return 'FO';
        if (cfg.kind === 'SOR' || cfg.kind === 'SOCH') return cfg.kind;
        if (cfg.enabled) return /СОЧ/i.test(ktpTopic || '') ? 'SOCH' : 'SOR';
    }
    if (/(^|[^А-Яа-яЁёA-Za-z])СОЧ([^А-Яа-яЁёA-Za-z]|$)/i.test(ktpTopic || '')) return 'SOCH';
    if (/(^|[^А-Яа-яЁёA-Za-z])СОР([^А-Яа-яЁёA-Za-z]|$)/i.test(ktpTopic || '')) return 'SOR';
    return 'FO';
}

function getLessonSorConfig(key, ktpTopic = '') {
    const saved = state.sorSochConfigs[key];
    const kind = getAssessmentKindForKey(key, ktpTopic);
    if (saved) {
        return {
            enabled: Boolean(saved.enabled && kind !== 'FO'),
            maxScore: saved.maxScore || (kind === 'SOCH' ? 20 : 15),
            kind
        };
    }
    const isSorByTopic = kind === 'SOR' || kind === 'SOCH';
    return { enabled: isSorByTopic, maxScore: kind === 'SOCH' ? 20 : 15, kind };
}

function toggleSorMode(enabled) {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const cur = getLessonSorConfig(key, ctx.ktpTopic);
    const nextKind = enabled ? (cur.kind === 'SOCH' ? 'SOCH' : (/СОЧ/i.test(ctx.ktpTopic || '') ? 'SOCH' : 'SOR')) : 'FO';
    state.sorSochConfigs[key] = { enabled: Boolean(enabled), maxScore: cur.maxScore || (nextKind === 'SOCH' ? 20 : 15), kind: nextKind };
    saveState();
    renderJournalModalContent();
}

function setSorKind(kindVal) {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const cur = getLessonSorConfig(key, ctx.ktpTopic);
    const validKind = kindVal === 'SOCH' ? 'SOCH' : 'SOR';
    state.sorSochConfigs[key] = { enabled: true, maxScore: cur.maxScore || (validKind === 'SOCH' ? 20 : 15), kind: validKind };
    saveState();
    renderJournalModalContent();
    showToast(`Вид работы: ${validKind === 'SOCH' ? 'СОЧ' : 'СОР'}`);
}

function swapCurrentDateFoAndSor() {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const recMap = state.journalRecords[key];
    if (!recMap) {
        showToast('На эту дату нет оценок для переноса');
        return;
    }
    const vals = Object.values(recMap);
    const hasFo = vals.some(r => r && typeof r.grade === 'number');
    const hasSor = vals.some(r => r && typeof r.sorGrade === 'number');
    if (!hasFo && !hasSor) {
        showToast('На эту дату нет оценок для переноса');
        return;
    }
    let moved = 0;
    let maxVal = 0;
    Object.values(recMap).forEach(r => {
        if (!r) return;
        const prevFo = typeof r.grade === 'number' ? r.grade : null;
        const prevSor = typeof r.sorGrade === 'number' ? r.sorGrade : null;
        if (prevFo !== null || prevSor !== null) {
            r.grade = prevSor !== null ? Math.min(10, prevSor) : null;
            r.sorGrade = prevFo;
            if (prevFo !== null && prevFo > maxVal) maxVal = prevFo;
            moved++;
        }
    });
    if (hasFo && !hasSor) {
        const cur = getLessonSorConfig(key, ctx.ktpTopic);
        const nextKind = cur.kind === 'SOCH' ? 'SOCH' : (/СОЧ/i.test(ctx.ktpTopic || '') ? 'SOCH' : 'SOR');
        state.sorSochConfigs[key] = { enabled: true, kind: nextKind, maxScore: Math.max(cur.maxScore || (nextKind === 'SOCH' ? 20 : 15), maxVal) };
        showToast(`Перенесено в ${nextKind === 'SOCH' ? 'СОЧ' : 'СОР'}: ${moved} оц.`);
    } else if (hasSor && !hasFo) {
        state.sorSochConfigs[key] = { enabled: false, kind: 'FO', maxScore: 15 };
        showToast(`Перенесено в ФО: ${moved} оц.`);
    } else {
        showToast(`Поменял местами ФО и СОР/СОЧ (${moved} уч.)`);
    }
    saveState();
    renderJournalModalContent();
}

function setSorMaxScore(val, fromChip = false) {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const num = parseFloat(val);
    if (isNaN(num) || num <= 0) return;
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const curKind = getAssessmentKindForKey(key, ctx.ktpTopic);
    state.sorSochConfigs[key] = { enabled: true, maxScore: num, kind: curKind === 'SOCH' ? 'SOCH' : 'SOR' };
    saveState();
    if (fromChip) {
        renderJournalModalContent();
    } else {
        const maxLabels = document.querySelectorAll('.sor-max-label');
        maxLabels.forEach(el => { el.textContent = `/ ${num}`; });
        document.querySelectorAll('.sor-grade-input').forEach(inp => {
            inp.max = String(num);
            const pctEl = inp.parentElement?.querySelector('.sor-pct-badge');
            if (pctEl) {
                const v = parseFloat(inp.value);
                pctEl.textContent = isNaN(v) ? '—' : `${Math.round((v / num) * 100)}%`;
            }
        });
        updateJournalHeaderSummary();
    }
}

function setStudentCustomGrade(studentId, rawVal, inputEl) {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const cfg = getLessonSorConfig(key, ctx.ktpTopic);
    if (!state.journalRecords[key]) state.journalRecords[key] = {};
    if (!state.journalRecords[key][studentId]) {
        state.journalRecords[key][studentId] = { status: 'present', grade: null, comment: '' };
    }

    if (rawVal === '' || rawVal === null) {
        state.journalRecords[key][studentId].sorGrade = null;
        saveStateDebounced();
        const pctEl = inputEl?.parentElement?.querySelector('.sor-pct-badge');
        if (pctEl) pctEl.textContent = '—';
        const lvlEl = inputEl?.parentElement?.querySelector('.sor-level-badge');
        if (lvlEl) { lvlEl.textContent = ''; lvlEl.className = 'sor-level-badge text-[10px] font-bold px-1.5 py-0.5 rounded text-zinc-600'; }
        updateJournalHeaderSummary();
        return;
    }

    let num = parseFloat(rawVal);
    if (isNaN(num)) return;
    if (num < 0) num = 0;
    if (num > cfg.maxScore) {
        num = cfg.maxScore;
        if (inputEl) inputEl.value = String(num);
    }
    state.journalRecords[key][studentId].sorGrade = num;
    if (state.journalRecords[key][studentId].status === 'absent') {
        state.journalRecords[key][studentId].status = 'present';
    }
    saveStateDebounced();

    const pctVal = Math.round((num / cfg.maxScore) * 100);
    const pctEl = inputEl?.parentElement?.querySelector('.sor-pct-badge');
    if (pctEl) pctEl.textContent = `${pctVal}%`;
    const lvlEl = inputEl?.parentElement?.querySelector('.sor-level-badge');
    if (lvlEl) {
        const lvl = getAchievementLevel(pctVal);
        lvlEl.textContent = lvl.label;
        lvlEl.className = `sor-level-badge text-[10px] font-bold px-1.5 py-0.5 rounded ${lvl.cls}`;
    }
    updateJournalHeaderSummary();
}

function getLessonJournalSummary(dateISO, lessonId, className) {
    const key = getJournalKey(dateISO, lessonId);
    const recMap = state.journalRecords[key];
    let topicStr = '';
    const lObj = state.lessons.find(l => l.id === lessonId);
    if (lObj && dateISO) {
        const [yy, mm, dd] = dateISO.split('-').map(Number);
        if (yy && mm && dd) {
            const ki = getLessonKtpInfo(lObj, new Date(yy, mm - 1, dd));
            topicStr = ki.ktpEntry ? ki.ktpEntry.topic : '';
        }
    }
    const cfg = getLessonSorConfig(key, topicStr);
    const maxScoreLabel = cfg.enabled ? `/${cfg.maxScore}` : '';
    if (!recMap) {
        return { hasData: false, gradedCount: 0, avgGrade: null, foCount: 0, foAvg: null, sorCount: 0, sorAvg: null, absentCount: 0, maxScoreLabel };
    }
    let foCount = 0, foSum = 0;
    let sorCount = 0, sorSum = 0;
    let absentCount = 0;
    let hasAny = false;

    Object.values(recMap).forEach(r => {
        if (!r) return;
        if (r.status === 'absent') {
            absentCount++;
            hasAny = true;
        } else if (r.status === 'late') {
            hasAny = true;
        }
        if (typeof r.grade === 'number') {
            foCount++;
            foSum += r.grade;
            hasAny = true;
        }
        if (typeof r.sorGrade === 'number') {
            sorCount++;
            sorSum += r.sorGrade;
            hasAny = true;
        }
    });

    const isSorMode = Boolean(cfg && cfg.enabled);
    const gradedCount = isSorMode ? sorCount : foCount;
    const avgGrade = isSorMode
        ? (sorCount > 0 ? (sorSum / sorCount).toFixed(1) : null)
        : (foCount > 0 ? (foSum / foCount).toFixed(1) : null);

    return {
        hasData: hasAny,
        gradedCount,
        avgGrade,
        foCount,
        foAvg: foCount > 0 ? (foSum / foCount).toFixed(1) : null,
        sorCount,
        sorAvg: sorCount > 0 ? (sorSum / sorCount).toFixed(1) : null,
        absentCount,
        maxScoreLabel
    };
}

function computeClassFoAveragesMap(className) {
    const sums = {};
    const counts = {};
    const lessonClassById = {};
    state.lessons.forEach(l => { lessonClassById[l.id] = l.className; });

    Object.entries(state.journalRecords || {}).forEach(([jKey, recMap]) => {
        const lId = jKey.split('__')[1];
        if (lessonClassById[lId] !== className) return;
        Object.entries(recMap || {}).forEach(([stId, r]) => {
            if (r && typeof r.grade === 'number') {
                sums[stId] = (sums[stId] || 0) + r.grade;
                counts[stId] = (counts[stId] || 0) + 1;
            }
        });
    });

    const res = {};
    Object.keys(counts).forEach(stId => {
        res[stId] = { avg: (sums[stId] / counts[stId]).toFixed(1), count: counts[stId] };
    });
    return res;
}

function updateJournalHeaderSummary() {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const summary = getLessonJournalSummary(ctx.dateISO, ctx.lessonId, ctx.className);
    const students = state.rosters[ctx.className] || [];
    const summaryEl = document.getElementById('journal-lesson-summary');
    if (summaryEl) {
        const metrics = getJournalQualityMetrics(ctx.dateISO, ctx.lessonId, ctx.ktpTopic);
        const sorBadge = summary.sorCount > 0
            ? `<span class="px-2.5 py-1 rounded-lg bg-red-600/20 border border-red-500/35 text-red-200 font-bold">СОР/СОЧ: ${summary.sorCount} (ср. ${summary.sorAvg}${summary.maxScoreLabel || '/20'})</span>`
            : '';
        const foBadge = `<span class="px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-300 font-bold">ФО: ${summary.foCount}${summary.foAvg ? ` (ср. ${summary.foAvg})` : ''}</span>`;
        summaryEl.innerHTML = `
            <span class="px-2.5 py-1 rounded-lg bg-neutral-950 border border-zinc-800 text-zinc-300 font-semibold">Уч.: ${students.length}</span>
            ${sorBadge}
            ${foBadge}
            ${metrics ? `<span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold" title="Качество знаний / Успеваемость">Кач.: ${metrics.quality}% • Усп.: ${metrics.pass}%</span>` : ''}
            <span class="px-2.5 py-1 rounded-lg bg-red-600/20 border border-red-500/35 text-red-300 font-bold">Н: ${summary.absentCount}</span>
        `;
    }
}

function openJournalModal(lessonId = null, dateISO = null) {
    let targetLesson = lessonId ? state.lessons.find(l => l.id === lessonId) : state.lessons[0];
    if (!targetLesson) return;

    let targetDateObj;
    if (dateISO) {
        const [yyyy, mm, dd] = dateISO.split('-').map(Number);
        targetDateObj = new Date(yyyy, mm - 1, dd);
    } else {
        targetDateObj = getDateForDayOfWeek(state.selectedMonday, targetLesson.day);
        dateISO = toInputDateValue(targetDateObj);
    }

    const ktpInfo = getLessonKtpInfo(targetLesson, targetDateObj);
    state.activeJournalContext = {
        lessonId: targetLesson.id,
        dateISO,
        dateDisplay: formatDateDDMMYYYY(targetDateObj),
        className: targetLesson.className,
        subjectName: ktpInfo.subjectName,
        ktpTopic: ktpInfo.ktpEntry ? `Урок №${ktpInfo.ktpEntry.num}: ${ktpInfo.ktpEntry.topic}` : ktpInfo.subjectName
    };

    const modal = document.getElementById('journal-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    renderJournalModalContent();
    if (state.journalTab === 'quarter') {
        renderQuarterSummary();
    }
}

function closeJournalModal() {
    const modal = document.getElementById('journal-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    renderAll();
}

function switchJournalClass(className) {
    const foundLesson = state.lessons.find(l => l.className === className) || state.lessons[0];
    if (!foundLesson) return;
    const dObj = getDateForDayOfWeek(state.selectedMonday, foundLesson.day);
    openJournalModal(foundLesson.id, toInputDateValue(dObj));
}

function toggleRosterEditor() {
    const panel = document.getElementById('roster-editor-panel');
    if (panel) panel.classList.toggle('hidden');
}

function addStudentsFromTextarea() {
    const ctx = state.activeJournalContext;
    const ta = document.getElementById('bulk-students-input');
    if (!ctx || !ta) return;

    const lines = ta.value
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean);

    if (lines.length === 0) {
        showToast('Введите хотя бы одну фамилию');
        return;
    }

    if (!state.rosters[ctx.className]) {
        state.rosters[ctx.className] = [];
    }
    lines.forEach((name, idx) => {
        state.rosters[ctx.className].push({
            id: `${ctx.className}_st_${Date.now()}_${idx}`,
            name
        });
    });
    ta.value = '';
    saveState();
    renderJournalModalContent();
    showToast(`Добавлено учеников: ${lines.length}`);
}

function removeStudentFromRoster(studentId) {
    const ctx = state.activeJournalContext;
    if (!ctx || !state.rosters[ctx.className]) return;
    state.rosters[ctx.className] = state.rosters[ctx.className].filter(s => s.id !== studentId);
    saveState();
    renderJournalModalContent();
    showToast('Ученик удалён из списка класса');
}

function setStudentAttendance(studentId, status) {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    if (!state.journalRecords[key]) state.journalRecords[key] = {};
    if (!state.journalRecords[key][studentId]) {
        state.journalRecords[key][studentId] = { status: 'present', grade: null, comment: '' };
    }
    state.journalRecords[key][studentId].status = status;
    if (status === 'absent') {
        const attCfg = getLessonSorConfig(key, ctx.ktpTopic);
        if (attCfg.enabled) {
            state.journalRecords[key][studentId].sorGrade = null;
        } else {
            state.journalRecords[key][studentId].grade = null;
        }
    }
    saveState();
    renderJournalModalContent();
}

function setStudentGrade(studentId, gradeVal) {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    if (!state.journalRecords[key]) state.journalRecords[key] = {};
    if (!state.journalRecords[key][studentId]) {
        state.journalRecords[key][studentId] = { status: 'present', grade: null, comment: '' };
    }
    const cur = state.journalRecords[key][studentId].grade;
    state.journalRecords[key][studentId].grade = (cur === gradeVal) ? null : gradeVal;
    if (state.journalRecords[key][studentId].grade !== null && state.journalRecords[key][studentId].status === 'absent') {
        state.journalRecords[key][studentId].status = 'present';
    }
    saveState();
    renderJournalModalContent();
}

function setStudentComment(studentId, commentText) {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    if (!state.journalRecords[key]) state.journalRecords[key] = {};
    if (!state.journalRecords[key][studentId]) {
        state.journalRecords[key][studentId] = { status: 'present', grade: null, comment: '' };
    }
    state.journalRecords[key][studentId].comment = commentText;
    saveState();
}

function getGradeButtonStyle(num, isSelected) {
    if (!isSelected) {
        return 'bg-neutral-900 hover:bg-neutral-800 text-zinc-400 border border-zinc-800';
    }
    if (num <= 4) {
        return 'bg-red-600 text-white border border-red-400 font-extrabold shadow-xs';
    }
    if (num <= 7) {
        return 'bg-orange-500 text-neutral-950 border border-orange-300 font-extrabold shadow-xs';
    }
    return 'bg-amber-400 text-neutral-950 border border-amber-200 font-extrabold shadow-xs';
}

function renderJournalModalContent() {
    const ctx = state.activeJournalContext;
    if (!ctx) return;

    document.getElementById('journal-modal-title').textContent = `Журнал: ${ctx.subjectName}`;
    document.getElementById('journal-class-badge').textContent = ctx.className;
    document.getElementById('journal-date-badge').textContent = ctx.dateDisplay;
    const jPicker = document.getElementById('journal-date-picker');
    if (jPicker) jPicker.value = ctx.dateISO;
    const impClsLbl = document.getElementById('import-class-label');
    if (impClsLbl) impClsLbl.textContent = ctx.className;
    document.getElementById('journal-ktp-subtitle').textContent = ctx.ktpTopic;
    document.getElementById('roster-class-name-label').textContent = ctx.className;

    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const sorCfg = getLessonSorConfig(key, ctx.ktpTopic);

    const sorToggle = document.getElementById('sor-mode-toggle');
    const sorControls = document.getElementById('sor-max-controls');
    const sorMaxInput = document.getElementById('sor-max-input');
    const footerLegend = document.getElementById('journal-footer-legend');

    if (sorToggle) sorToggle.checked = Boolean(sorCfg.enabled);
    if (sorMaxInput) sorMaxInput.value = sorCfg.maxScore;
    const sorKindSel = document.getElementById('sor-kind-select');
    if (sorKindSel) sorKindSel.value = sorCfg.kind === 'SOCH' ? 'SOCH' : 'SOR';
    if (sorControls) {
        if (sorCfg.enabled) {
            sorControls.classList.remove('hidden');
            sorControls.classList.add('flex');
        } else {
            sorControls.classList.add('hidden');
            sorControls.classList.remove('flex');
        }
    }
    const batchFoWrap = document.getElementById('batch-fo-wrap');
    if (batchFoWrap) {
        batchFoWrap.style.display = 'inline-flex';
    }
    if (footerLegend) {
        if (sorCfg.enabled) {
            footerLegend.innerHTML = `<span class="font-semibold text-amber-300">Два отдельных блока:</span><span>ФО (1–10) и СОР/СОЧ (макс. <strong>${sorCfg.maxScore}</strong> б.) — не смешиваются</span>`;
        } else {
            footerLegend.innerHTML = `
                <span class="font-semibold text-zinc-200">10-балльная шкала ФО:</span>
                <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-red-600"></span> 1–4 (низкий)</span>
                <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-orange-500"></span> 5–7 (средний)</span>
                <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-amber-400"></span> 8–10 (высокий)</span>
                <span class="hidden md:inline-flex items-center gap-1 text-[11px] text-amber-300/80 border-l border-zinc-800 pl-2">⌨️ ↑↓ • 1–9,0 • Н</span>
            `;
        }
    }

    const allClasses = Array.from(new Set(['7Б', '6В', '6Г', '5В', ...Object.keys(state.rosters)]));
    document.getElementById('journal-class-switcher').innerHTML = allClasses.map(cls => {
        const active = cls === ctx.className;
        return `<button type="button" onclick="switchJournalClass('${cls}')" class="px-2.5 py-1 rounded-lg text-xs font-bold transition ${active ? 'bg-amber-400 text-neutral-950' : 'text-zinc-400 hover:text-white hover:bg-neutral-800'}">${cls}</button>`;
    }).join('');

    updateJournalHeaderSummary();

    const students = state.rosters[ctx.className] || [];
    const container = document.getElementById('journal-students-container');
    if (students.length === 0) {
        container.innerHTML = `
            <div class="text-center py-10 text-zinc-500 text-sm">
                В классе <strong>${ctx.className}</strong> пока нет учеников. Нажмите «Список учеников» выше, чтобы добавить состав класса.
            </div>
        `;
        return;
    }

    const recMap = state.journalRecords[key] || {};
    const foAvgMap = computeClassFoAveragesMap(ctx.className);

    container.innerHTML = students.map((st, idx) => {
        const rec = recMap[st.id] || { status: 'present', grade: null, sorGrade: null, comment: '' };
        const overall = foAvgMap[st.id] || null;

        let foButtonsHtml = '';
        for (let g = 1; g <= 10; g++) {
            foButtonsHtml += `
                <button type="button" onclick="setStudentGrade('${st.id}', ${g})" class="w-7 h-7 sm:w-7 sm:h-7 rounded-lg text-xs transition flex items-center justify-center ${getGradeButtonStyle(g, rec.grade === g)}">
                    ${g}
                </button>
            `;
        }

        let sorBlockHtml = '';
        if (sorCfg.enabled) {
            const hasSor = typeof rec.sorGrade === 'number';
            const pctText = hasSor && sorCfg.maxScore > 0 ? `${Math.round((rec.sorGrade / sorCfg.maxScore) * 100)}%` : '—';
            sorBlockHtml = `
                <div class="inline-flex items-center gap-2 bg-red-950/35 border border-red-500/45 rounded-xl px-2.5 py-1">
                    <span class="text-[10px] font-extrabold uppercase tracking-wider text-red-300">СОР/СОЧ</span>
                    <input type="number" class="sor-grade-input w-16 px-2 py-1 rounded-lg border border-zinc-700 bg-neutral-900 text-amber-300 font-bold text-xs text-center outline-none focus:ring-1 focus:ring-amber-400" min="0" max="${sorCfg.maxScore}" step="0.5" placeholder="Балл" value="${hasSor ? rec.sorGrade : ''}" oninput="setStudentCustomGrade('${st.id}', this.value, this)" onkeydown="handleSorGradeKeydown(event, this)">
                    <span class="sor-max-label text-xs text-zinc-400 font-semibold">/ ${sorCfg.maxScore}</span>
                    <span class="sor-pct-badge text-xs font-bold text-emerald-400 min-w-[34px] text-right">${pctText}</span>
                    <span class="sor-level-badge text-[10px] font-bold px-1.5 py-0.5 rounded ${hasSor ? getAchievementLevel(Math.round((rec.sorGrade / sorCfg.maxScore) * 100)).cls : 'text-zinc-600'}">${hasSor ? getAchievementLevel(Math.round((rec.sorGrade / sorCfg.maxScore) * 100)).label : ''}</span>
                </div>
            `;
        }

        const gradeControlHtml = sorCfg.enabled
            ? `<div class="flex flex-col gap-1.5">
                   <div class="flex items-center gap-1.5 flex-wrap">${sorBlockHtml}</div>
                   <div class="flex items-center gap-1 flex-wrap"><span class="text-[10px] font-bold uppercase text-amber-400/90 mr-0.5">ФО:</span>${foButtonsHtml}</div>
               </div>`
            : `<div class="flex items-center gap-1 flex-wrap">${foButtonsHtml}</div>`;

        const isActiveKbdRow = (idx === activeJournalRowIdx);
        return `
            <div data-student-row="${st.id}" data-row-idx="${idx}" onclick="selectJournalRow(${idx})" class="bg-neutral-900 border ${rec.status === 'absent' ? 'border-red-500/40 bg-red-950/20' : 'border-zinc-800'} ${isActiveKbdRow ? 'ring-2 ring-amber-400/80' : ''} rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-all">
                <div class="flex items-center justify-between lg:w-64 shrink-0 gap-2">
                    <div class="min-w-0">
                        <div class="flex items-center gap-2">
                            <span class="text-xs font-bold text-zinc-500 w-5">${idx + 1}.</span>
                            <button type="button" onclick="openStudentCardModal('${ctx.className}', '${st.id}')" class="text-left text-sm font-semibold ${rec.status === 'absent' ? 'text-red-300 line-through' : 'text-white hover:text-amber-300'} truncate underline decoration-dotted decoration-zinc-600 underline-offset-2 transition" title="Открыть карточку ученика">${escapeHtml(st.name)}</button>
                        </div>
                        <div class="pl-7 text-[11px] text-zinc-500">
                            ${overall ? `Ср. балл ФО: <strong class="text-amber-400">${overall.avg}</strong> (${overall.count} оц.)` : 'Оценок пока нет'}
                        </div>
                    </div>
                    <button type="button" onclick="removeStudentFromRoster('${st.id}')" class="text-zinc-600 hover:text-red-400 p-1 rounded transition" title="Удалить ученика из списка класса">
                        <i data-lucide="user-minus" class="w-3.5 h-3.5"></i>
                    </button>
                </div>

                <div class="flex items-center gap-1 shrink-0">
                    <button type="button" onclick="setStudentAttendance('${st.id}', 'present')" class="px-2.5 py-1 rounded-lg text-xs font-bold transition ${rec.status === 'present' ? 'bg-emerald-600 text-white' : 'bg-neutral-950 text-zinc-400 border border-zinc-800 hover:text-white'}">
                        Был
                    </button>
                    <button type="button" onclick="setStudentAttendance('${st.id}', 'absent')" class="px-2.5 py-1 rounded-lg text-xs font-bold transition ${rec.status === 'absent' ? 'bg-red-600 text-white' : 'bg-neutral-950 text-zinc-400 border border-zinc-800 hover:text-red-300'}">
                        Н
                    </button>
                    <button type="button" onclick="setStudentAttendance('${st.id}', 'late')" class="px-2.5 py-1 rounded-lg text-xs font-bold transition ${rec.status === 'late' ? 'bg-orange-500 text-neutral-950' : 'bg-neutral-950 text-zinc-400 border border-zinc-800 hover:text-orange-300'}">
                        Оп.
                    </button>
                </div>

                ${gradeControlHtml}

                <div class="lg:w-52 shrink-0 flex items-center gap-1">
                    <input type="text" data-comment-st="${st.id}" value="${escapeHtml(rec.comment || '')}" onchange="setStudentComment('${st.id}', this.value)" placeholder="Комментарий..." class="flex-1 min-w-0 rounded-lg border border-zinc-800 bg-neutral-950 text-zinc-200 px-2.5 py-1 text-xs focus:ring-1 focus:ring-amber-400 outline-none">
                    <button type="button" onclick="event.stopPropagation(); openQuickCommentPopover('${st.id}', this)" class="px-2 py-1 rounded-lg bg-neutral-950 hover:bg-amber-400 text-zinc-400 hover:text-neutral-950 border border-zinc-800 text-xs font-bold transition shrink-0" title="Быстрые комментарии">💬</button>
                </div>
            </div>
        `;
    }).join('');

    if (window.lucide) lucide.createIcons();
}

function exportLessonJournal() {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const students = state.rosters[ctx.className] || [];
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const recMap = state.journalRecords[key] || {};
    const sorCfg = getLessonSorConfig(key, ctx.ktpTopic);

    const lines = [
        sorCfg.enabled
            ? `ВЕДОМОСТЬ УРОКА (СОР / СОЧ, МАКС. БАЛЛ: ${sorCfg.maxScore})`
            : `ВЕДОМОСТЬ УРОКА (10-БАЛЛЬНАЯ СИСТЕМА ФО)`,
        `Класс: ${ctx.className} | Предмет: ${ctx.subjectName} | Дата: ${ctx.dateDisplay}`,
        `${ctx.ktpTopic}`,
        `Учитель: ${getTeacherProfile().shortName}`,
        `============================================================`,
        ``
    ];

    students.forEach((st, idx) => {
        const r = recMap[st.id] || { status: 'present', grade: null, sorGrade: null, comment: '' };
        const statusText = r.status === 'absent' ? 'Н (отсутствует)' : (r.status === 'late' ? 'Опоздал' : 'Присутствует');
        const activeGrade = sorCfg.enabled ? r.sorGrade : r.grade;
        let gradeText = '—';
        if (typeof activeGrade === 'number') {
            if (sorCfg.enabled) {
                const pct = Math.round((activeGrade / (sorCfg.maxScore || 20)) * 100);
                gradeText = `${activeGrade} / ${sorCfg.maxScore} (${pct}%)`;
            } else {
                gradeText = `${activeGrade} баллов`;
            }
        }
        const commText = r.comment ? ` [${r.comment}]` : '';
        lines.push(`${idx + 1}. ${st.name} — ${statusText} | Оценка: ${gradeText}${commText}`);
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Журнал_${ctx.className}_${ctx.dateISO}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Ведомость урока скачана');
}

function getAchievementLevel(pct) {
    if (pct >= 85) return { label: 'Выс.', cls: 'bg-emerald-500/20 text-emerald-300' };
    if (pct >= 50) return { label: 'Сред.', cls: 'bg-amber-400/20 text-amber-300' };
    return { label: 'Низк.', cls: 'bg-red-600/25 text-red-300' };
}

function getJournalQualityMetrics(dateISO, lessonId, ktpTopic) {
    const key = getJournalKey(dateISO, lessonId);
    const recMap = state.journalRecords[key];
    if (!recMap) return null;
    const cfg = getLessonSorConfig(key, ktpTopic);
    let total = 0, qualityCnt = 0, passCnt = 0;
    Object.values(recMap).forEach(r => {
        const val = cfg.enabled ? r.sorGrade : r.grade;
        if (typeof val !== 'number') return;
        total++;
        if (cfg.enabled) {
            const pct = (val / (cfg.maxScore || 20)) * 100;
            if (pct >= 65) qualityCnt++;
            if (pct >= 40) passCnt++;
        } else {
            if (val >= 8) qualityCnt++;
            if (val >= 5) passCnt++;
        }
    });
    if (!total) return null;
    return {
        quality: Math.round((qualityCnt / total) * 100),
        pass: Math.round((passCnt / total) * 100)
    };
}

function handleSorGradeKeydown(e, inputEl) {
    if (e.key === 'Enter') {
        e.preventDefault();
        const all = Array.from(document.querySelectorAll('#journal-students-container .sor-grade-input'));
        const idx = all.indexOf(inputEl);
        if (idx !== -1 && idx + 1 < all.length) {
            all[idx + 1].focus();
            all[idx + 1].select();
        }
    }
}

function pickRandomStudent() {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const students = state.rosters[ctx.className] || [];
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const recMap = state.journalRecords[key] || {};
    const present = students.filter(s => (recMap[s.id]?.status || 'present') !== 'absent');
    if (!present.length) {
        showToast('Нет присутствующих учеников');
        return;
    }
    const pickCfg = getLessonSorConfig(key, ctx.ktpTopic);
    const ungraded = present.filter(s => typeof (pickCfg.enabled ? recMap[s.id]?.sorGrade : recMap[s.id]?.grade) !== 'number');
    const pool = ungraded.length ? ungraded : present;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    document.querySelectorAll('[data-student-row]').forEach(el => {
        el.classList.remove('ring-2', 'ring-amber-400', 'bg-amber-950/40');
    });
    const row = document.querySelector(`[data-student-row="${chosen.id}"]`);
    if (row) {
        row.classList.add('ring-2', 'ring-amber-400', 'bg-amber-950/40');
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    showToast(`🎲 Выбран ученик: ${chosen.name}`);
}

let journalTimerInterval = null;
let journalTimerSecs = 0;

function startJournalTimer(mins) {
    stopJournalTimer(true);
    journalTimerSecs = mins * 60;
    updateJournalTimerDisplay();
    journalTimerInterval = setInterval(() => {
        journalTimerSecs--;
        updateJournalTimerDisplay();
        if (journalTimerSecs <= 0) {
            stopJournalTimer(true);
            playSoftChime();
            showToast(`⏱ Время (${mins} мин) вышло!`);
        }
    }, 1000);
}

function stopJournalTimer(silent = false) {
    if (journalTimerInterval) {
        clearInterval(journalTimerInterval);
        journalTimerInterval = null;
    }
    journalTimerSecs = 0;
    updateJournalTimerDisplay();
    if (!silent) showToast('Таймер остановлен');
}

function updateJournalTimerDisplay() {
    const el = document.getElementById('journal-timer-display');
    if (!el) return;
    const mm = Math.floor(Math.max(0, journalTimerSecs) / 60);
    const ss = Math.max(0, journalTimerSecs) % 60;
    el.textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function copyJournalForExcel() {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const students = state.rosters[ctx.className] || [];
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const recMap = state.journalRecords[key] || {};
    const cfg = getLessonSorConfig(key, ctx.ktpTopic);

    const rows = [
        cfg.enabled
            ? ['№', 'ФИО', 'Посещаемость', 'Балл ФО (1–10)', `СОР/СОЧ (из ${cfg.maxScore})`, '%', 'Уровень', 'Комментарий'].join('\t')
            : ['№', 'ФИО', 'Посещаемость', 'Балл ФО', 'Комментарий'].join('\t')
    ];

    students.forEach((st, idx) => {
        const r = recMap[st.id] || { status: 'present', grade: null, sorGrade: null, comment: '' };
        const stText = r.status === 'absent' ? 'Н' : (r.status === 'late' ? 'Оп.' : '+');
        const foStr = typeof r.grade === 'number' ? String(r.grade) : '';
        if (cfg.enabled) {
            const sorStr = typeof r.sorGrade === 'number' ? String(r.sorGrade) : '';
            const pct = typeof r.sorGrade === 'number' ? Math.round((r.sorGrade / (cfg.maxScore || 20)) * 100) : '';
            const lvl = typeof r.sorGrade === 'number' ? getAchievementLevel(pct).label : '';
            rows.push([idx + 1, st.name, stText, foStr, sorStr, pct === '' ? '' : `${pct}%`, lvl, r.comment || ''].join('\t'));
        } else {
            rows.push([idx + 1, st.name, stText, foStr, r.comment || ''].join('\t'));
        }
    });

    copyTextSafe(rows.join('\n'));
    showToast('Таблица оценок скопирована — можно вставлять в Excel (Ctrl+V)');
}

// --- Сводная ведомость четверти ---
function getQuarterBounds(qNum) {
    const q = Number(qNum);
    const prof = getTeacherProfile();
    const defaults = {
        1: [new Date(2026, 8, 1), new Date(2026, 9, 25)],
        2: [new Date(2026, 10, 2), new Date(2026, 11, 27)],
        3: [new Date(2027, 0, 11), new Date(2027, 2, 20)],
        4: [new Date(2027, 2, 29), new Date(2027, 4, 26)]
    };
    const fb = defaults[q] || defaults[4];
    const pair = prof.quarters && prof.quarters[q];
    if (Array.isArray(pair) && pair.length >= 2) {
        return [parseIsoLocal(pair[0], fb[0]), parseIsoLocal(pair[1], fb[1])];
    }
    return fb;
}

function getQuarterNumberFromISO(dateISO) {
    if (!dateISO) return 2;
    const [y, m, d] = dateISO.split('-').map(Number);
    const t = new Date(y, (m || 1) - 1, d || 1).getTime();
    for (let q = 1; q <= 4; q++) {
        const [s, e] = getQuarterBounds(q);
        if (t >= s.getTime() && t <= e.getTime()) return q;
    }
    return 2;
}

function switchJournalTab(tab) {
    state.journalTab = tab;
    const btnLesson = document.getElementById('jtab-lesson-btn');
    const btnQuarter = document.getElementById('jtab-quarter-btn');
    const scaleBar = document.getElementById('journal-scale-bar');
    const qBar = document.getElementById('journal-quarter-bar');
    const stBox = document.getElementById('journal-students-container');
    const qBox = document.getElementById('journal-quarter-container');

    if (tab === 'quarter') {
        if (btnLesson) btnLesson.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold text-zinc-400 hover:text-white transition';
        if (btnQuarter) btnQuarter.className = 'px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-400 text-neutral-950 transition';
        if (scaleBar) scaleBar.classList.add('hidden');
        if (qBar) { qBar.classList.remove('hidden'); qBar.classList.add('flex'); }
        if (stBox) stBox.classList.add('hidden');
        if (qBox) qBox.classList.remove('hidden');

        const ctx = state.activeJournalContext;
        const qSel = document.getElementById('quarter-summary-select');
        const sSel = document.getElementById('quarter-subject-select');
        if (ctx && qSel) qSel.value = String(getQuarterNumberFromISO(ctx.dateISO));
        if (ctx && sSel && ['Русский язык', 'Русская литература', 'Чтение и развитие речи'].includes(ctx.subjectName)) {
            sSel.value = ctx.subjectName;
        }
        renderQuarterSummary();
    } else {
        if (btnLesson) btnLesson.className = 'px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-400 text-neutral-950 transition';
        if (btnQuarter) btnQuarter.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold text-zinc-400 hover:text-white transition';
        if (scaleBar) scaleBar.classList.remove('hidden');
        if (qBar) { qBar.classList.add('hidden'); qBar.classList.remove('flex'); }
        if (stBox) stBox.classList.remove('hidden');
        if (qBox) qBox.classList.add('hidden');
        renderJournalModalContent();
    }
}

function computeQuarterEntries(className, qNum, subjectFilter) {
    const cacheKey = `${className}__${Number(qNum)}__${subjectFilter || '*'}`;
    if (_quarterEntriesCache.has(cacheKey)) {
        return _quarterEntriesCache.get(cacheKey);
    }
    const [qStart, qEnd] = getQuarterBounds(qNum);
    const entries = [];
    const lessonById = {};
    state.lessons.forEach(l => { lessonById[l.id] = l; });

    Object.entries(state.journalRecords || {}).forEach(([jKey, recMap]) => {
        const [dateISO, lessonId] = jKey.split('__');
        if (!dateISO || !lessonId) return;
        const lesson = lessonById[lessonId];
        if (!lesson || lesson.className !== className) return;
        const [y, m, d] = dateISO.split('-').map(Number);
        const dObj = new Date(y, m - 1, d);
        if (dObj < qStart || dObj > qEnd) return;
        const ktpInfo = getLessonKtpInfo(lesson, dObj);
        const rawCfg = state.sorSochConfigs[jKey];
        const sorSubject = (rawCfg && rawCfg.subjectName) ? rawCfg.subjectName : ktpInfo.subjectName;
        const foMatches = !subjectFilter || ktpInfo.subjectName === subjectFilter;
        const sorMatches = !subjectFilter || sorSubject === subjectFilter;
        if (!foMatches && !sorMatches) return;

        const topic = ktpInfo.ktpEntry ? ktpInfo.ktpEntry.topic : ktpInfo.subjectName;
        const cfg = getLessonSorConfig(jKey, topic);
        const vals = Object.values(recMap || {});
        const hasFoOrAtt = vals.some(r => r && (typeof r.grade === 'number' || r.status === 'absent' || r.status === 'late'));
        const hasSor = vals.some(r => r && typeof r.sorGrade === 'number');

        // ФО (1–10) всегда идёт отдельной записью kind='FO' и читает только r.grade
        if (hasFoOrAtt && foMatches) {
            entries.push({
                jKey,
                dateISO,
                dateShort: formatDateShort(dObj),
                lessonId,
                kind: 'FO',
                maxScore: 10,
                topic,
                recMap
            });
        }

        // СОР / СОЧ идёт отдельной записью и читает только r.sorGrade (если урок не помечен как обычный ФО)
        const cfgKind = getAssessmentKindForKey(jKey, topic);
        if (hasSor && cfgKind !== 'FO' && sorMatches) {
            const sumKind = cfgKind === 'SOCH' ? 'SOCH' : 'SOR';
            entries.push({
                jKey,
                dateISO,
                dateShort: formatDateShort(dObj),
                lessonId,
                kind: sumKind,
                maxScore: cfg.maxScore || (sumKind === 'SOCH' ? 20 : 15),
                topic,
                recMap
            });
        }
    });
    entries.sort((a, b) => a.dateISO.localeCompare(b.dateISO) || (a.kind === 'FO' ? -1 : 1));
    _quarterEntriesCache.set(cacheKey, entries);
    return entries;
}

function calcStudentQuarterGrade(studentId, entries) {
    let foSum = 0, foCnt = 0;
    let sorEarned = 0, sorMax = 0;
    let sochEarned = 0, sochMax = 0;
    let absences = 0;
    const countedAbsenceKeys = new Set();

    entries.forEach(en => {
        const r = en.recMap[studentId];
        if (!r) return;
        if (r.status === 'absent' && !countedAbsenceKeys.has(en.jKey)) {
            absences++;
            countedAbsenceKeys.add(en.jKey);
        }
        if (en.kind === 'FO') {
            if (typeof r.grade === 'number') {
                foSum += r.grade;
                foCnt++;
            }
        } else if (en.kind === 'SOR') {
            if (typeof r.sorGrade === 'number') {
                sorEarned += r.sorGrade;
                sorMax += en.maxScore;
            }
        } else if (en.kind === 'SOCH') {
            if (typeof r.sorGrade === 'number') {
                sochEarned += r.sorGrade;
                sochMax += en.maxScore;
            }
        }
    });

    const foPct = foCnt > 0 ? Math.min(100, (foSum / (foCnt * 10)) * 100) : null;
    const sorPct = sorMax > 0 ? Math.min(100, (sorEarned / sorMax) * 100) : null;
    const sochPct = sochMax > 0 ? Math.min(100, (sochEarned / sochMax) * 100) : null;

    let weightedSum = 0, weightTotal = 0;
    if (foPct !== null) { weightedSum += foPct * 0.25; weightTotal += 0.25; }
    if (sorPct !== null) { weightedSum += sorPct * 0.25; weightTotal += 0.25; }
    if (sochPct !== null) { weightedSum += sochPct * 0.50; weightTotal += 0.50; }

    const finalPct = weightTotal > 0 ? Math.round(weightedSum / weightTotal) : null;
    let mark = '—';
    if (finalPct !== null) {
        if (finalPct >= 85) mark = '5';
        else if (finalPct >= 65) mark = '4';
        else if (finalPct >= 40) mark = '3';
        else mark = '2';
    }

    return {
        absences,
        foAvg: foCnt > 0 ? (foSum / foCnt).toFixed(1) : '—',
        sorText: sorMax > 0 ? `${sorEarned}/${sorMax}` : '—',
        sochText: sochMax > 0 ? `${sochEarned}/${sochMax}` : '—',
        finalPct,
        mark,
        isProvisional: weightTotal > 0 && weightTotal < 1
    };
}

function renderQuarterSummary() {
    const ctx = state.activeJournalContext;
    const box = document.getElementById('journal-quarter-container');
    if (!ctx || !box) return;

    const qNum = Number(document.getElementById('quarter-summary-select')?.value || 2);
    const subj = document.getElementById('quarter-subject-select')?.value || ctx.subjectName;
    const students = state.rosters[ctx.className] || [];
    const entries = computeQuarterEntries(ctx.className, qNum, subj);

    if (students.length === 0) {
        box.innerHTML = `<div class="text-center py-10 text-zinc-500 text-sm">В классе ${ctx.className} нет учеников.</div>`;
        return;
    }
    if (entries.length === 0) {
        box.innerHTML = `<div class="text-center py-10 text-zinc-400 text-sm">За ${qNum} четверть по предмету «${escapeHtml(subj)}» в ${ctx.className} пока нет выставленных оценок или отметок посещаемости.</div>`;
        return;
    }

    const dateColsHead = entries.map(en => {
        const tag = en.kind === 'SOCH' ? '<span class="block text-[9px] text-red-400">СОЧ</span>' : (en.kind === 'SOR' ? '<span class="block text-[9px] text-amber-400">СОР</span>' : '<span class="block text-[9px] text-zinc-500">ФО</span>');
        return `<th onclick="switchJournalTab('lesson'); openJournalModal('${en.lessonId}', '${en.dateISO}');" class="cursor-pointer hover:bg-neutral-800 py-2 px-2 text-center border-l border-zinc-800 min-w-[54px] transition" title="${escapeHtml(en.topic)} — нажмите, чтобы открыть урок"><div class="text-[11px] underline decoration-dotted decoration-zinc-600">${en.dateShort}</div>${tag}</th>`;
    }).join('');

    const rowsHtml = students.map((st, idx) => {
        const calc = calcStudentQuarterGrade(st.id, entries);
        const markCls = calc.mark === '5' ? 'bg-emerald-500/20 text-emerald-300' : (calc.mark === '4' ? 'bg-amber-400/20 text-amber-300' : (calc.mark === '3' ? 'bg-orange-500/20 text-orange-300' : (calc.mark === '2' ? 'bg-red-600/25 text-red-300' : 'text-zinc-500')));
        const cells = entries.map(en => {
            const r = en.recMap[st.id];
            const safeName = escapeHtml(st.name).replace(/'/g, "\'");
            const clickAttr = `onclick="editQuarterSummaryCell('${en.jKey}', '${st.id}', '${en.kind}', ${en.maxScore}, '${safeName}', '${en.dateShort}')" title="Нажмите, чтобы изменить оценку"`;
            if (!r) return `<td ${clickAttr} class="cursor-pointer hover:bg-amber-400/20 py-2 px-2 text-center border-l border-zinc-800/60 text-zinc-700 transition">·</td>`;
            if (en.kind === 'FO' && r.status === 'absent') return `<td ${clickAttr} class="cursor-pointer hover:bg-amber-400/20 py-2 px-2 text-center border-l border-zinc-800/60 text-red-400 font-bold transition">Н</td>`;
            const gVal = en.kind === 'FO' ? r.grade : r.sorGrade;
            if (typeof gVal === 'number') {
                const txt = en.kind === 'FO' ? gVal : `${gVal}/${en.maxScore}`;
                return `<td ${clickAttr} class="cursor-pointer hover:bg-amber-400/20 py-2 px-2 text-center border-l border-zinc-800/60 text-zinc-100 font-semibold tabular-nums transition">${txt}</td>`;
            }
            return `<td ${clickAttr} class="cursor-pointer hover:bg-amber-400/20 py-2 px-2 text-center border-l border-zinc-800/60 text-zinc-500 transition">+</td>`;
        }).join('');

        return `
            <tr class="hover:bg-neutral-900/90 border-t border-zinc-800/70">
                <td class="py-2 px-2.5 text-zinc-500 font-bold">${idx + 1}</td>
                <td class="py-2 px-2.5 sticky left-0 bg-neutral-950 font-semibold text-white whitespace-nowrap">
                    <button type="button" onclick="openStudentCardModal('${ctx.className}', '${st.id}')" class="hover:text-amber-300 underline decoration-dotted decoration-zinc-600 underline-offset-2">${escapeHtml(st.name)}</button>
                </td>
                ${cells}
                <td class="py-2 px-2 text-center border-l border-zinc-700 text-red-300 font-bold">${calc.absences || '0'}</td>
                <td class="py-2 px-2 text-center border-l border-zinc-800 text-zinc-200 tabular-nums">${calc.foAvg}</td>
                <td class="py-2 px-2 text-center border-l border-zinc-800 text-amber-300 tabular-nums">${calc.sorText}</td>
                <td class="py-2 px-2 text-center border-l border-zinc-800 text-red-300 tabular-nums">${calc.sochText}</td>
                <td class="py-2 px-2 text-center border-l border-zinc-700 font-bold text-white tabular-nums">${calc.finalPct !== null ? `${calc.finalPct}%` : '—'}</td>
                <td class="py-2 px-2 text-center border-l border-zinc-800"><span class="inline-block px-2 py-0.5 rounded-md font-extrabold ${markCls}" title="${calc.isProvisional ? 'Предварительная оценка (не все компоненты заполнены)' : 'Итоговая оценка'}">${calc.mark}${calc.isProvisional ? '*' : ''}</span></td>
            </tr>
        `;
    }).join('');

    box.innerHTML = `
        <div class="overflow-x-auto border border-zinc-800 rounded-xl bg-neutral-950">
            <table class="w-full text-left border-collapse text-xs">
                <thead>
                    <tr class="bg-neutral-900 text-zinc-300 border-b border-zinc-800">
                        <th class="py-2.5 px-2.5 w-8">№</th>
                        <th class="py-2.5 px-2.5 sticky left-0 bg-neutral-900 min-w-[170px]">Ученик</th>
                        ${dateColsHead}
                        <th class="py-2.5 px-2 text-center border-l border-zinc-700 text-red-300">Н</th>
                        <th class="py-2.5 px-2 text-center border-l border-zinc-800">Ср. ФО</th>
                        <th class="py-2.5 px-2 text-center border-l border-zinc-800 text-amber-300">СОР</th>
                        <th class="py-2.5 px-2 text-center border-l border-zinc-800 text-red-300">СОЧ</th>
                        <th class="py-2.5 px-2 text-center border-l border-zinc-700 text-white">Итог %</th>
                        <th class="py-2.5 px-2 text-center border-l border-zinc-800 text-emerald-300">Оценка</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
        <p class="text-[11px] text-zinc-500 mt-2">* — предварительная оценка (рассчитана по уже имеющимся компонентам). Кликните по фамилии ученика для просмотра полной карточки.</p>
    `;
}

function copyQuarterSummaryForExcel() {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const qNum = Number(document.getElementById('quarter-summary-select')?.value || 2);
    const subj = document.getElementById('quarter-subject-select')?.value || ctx.subjectName;
    const students = state.rosters[ctx.className] || [];
    const entries = computeQuarterEntries(ctx.className, qNum, subj);

    const head = ['№', 'ФИО', ...entries.map(e => `${e.dateShort} (${e.kind})`), 'Н', 'Ср. ФО', 'СОР', 'СОЧ', 'Итог %', 'Оценка'].join('\t');
    const rows = [head];
    students.forEach((st, idx) => {
        const calc = calcStudentQuarterGrade(st.id, entries);
        const vals = entries.map(en => {
            const r = en.recMap[st.id];
            if (!r) return '';
            if (en.kind === 'FO' && r.status === 'absent') return 'Н';
            const gVal = en.kind === 'FO' ? r.grade : r.sorGrade;
            return typeof gVal === 'number' ? String(gVal) : '';
        });
        rows.push([idx + 1, st.name, ...vals, calc.absences, calc.foAvg, calc.sorText, calc.sochText, calc.finalPct !== null ? `${calc.finalPct}%` : '', calc.mark].join('\t'));
    });
    copyTextSafe(rows.join('\n'));
    showToast('Сводная ведомость скопирована — вставьте в Excel (Ctrl+V)');
}

// --- Мини-карточка ученика ---
function openStudentCardModal(className, studentId) {
    const students = state.rosters[className] || [];
    const st = students.find(s => s.id === studentId);
    if (!st) return;

    document.getElementById('scard-name').textContent = st.name;
    document.getElementById('scard-class').textContent = className;

    const records = [];
    let absentCnt = 0, lateCnt = 0;
    Object.entries(state.journalRecords || {}).forEach(([jKey, recMap]) => {
        const r = recMap[studentId];
        if (!r) return;
        const [dateISO, lessonId] = jKey.split('__');
        const lesson = state.lessons.find(l => l.id === lessonId);
        if (!lesson || lesson.className !== className) return;
        const [y, m, d] = dateISO.split('-').map(Number);
        const dObj = new Date(y, m - 1, d);
        const ktpInfo = getLessonKtpInfo(lesson, dObj);
        const topic = ktpInfo.ktpEntry ? ktpInfo.ktpEntry.topic : ktpInfo.subjectName;
        const cfg = getLessonSorConfig(jKey, topic);
        if (r.status === 'absent') absentCnt++;
        if (r.status === 'late') lateCnt++;
        records.push({
            dateISO,
            dateDisplay: formatDateDDMMYYYY(dObj),
            subject: ktpInfo.subjectName,
            topic,
            status: r.status,
            grade: r.grade,
            sorGrade: r.sorGrade,
            maxScore: cfg.maxScore || 20,
            isSor: cfg.enabled || typeof r.sorGrade === 'number',
            comment: r.comment || ''
        });
    });
    records.sort((a, b) => b.dateISO.localeCompare(a.dateISO));

    const body = document.getElementById('scard-body');
    const summaryStats = `
        <div class="grid grid-cols-3 gap-2.5">
            <div class="bg-neutral-950 border border-zinc-800 rounded-xl p-3 text-center">
                <div class="text-[11px] text-zinc-400">Записей в журнале</div>
                <div class="text-lg font-bold text-white">${records.length}</div>
            </div>
            <div class="bg-neutral-950 border border-zinc-800 rounded-xl p-3 text-center">
                <div class="text-[11px] text-zinc-400">Пропусков (Н)</div>
                <div class="text-lg font-bold text-red-400">${absentCnt}</div>
            </div>
            <div class="bg-neutral-950 border border-zinc-800 rounded-xl p-3 text-center">
                <div class="text-[11px] text-zinc-400">Опозданий</div>
                <div class="text-lg font-bold text-orange-400">${lateCnt}</div>
            </div>
        </div>
    `;

    const listHtml = records.length === 0
        ? `<div class="text-center py-8 text-zinc-500 text-xs">По ученику пока нет записей в журнале.</div>`
        : `<div class="space-y-2">${records.map(rec => `
            <div class="bg-neutral-950 border border-zinc-800 rounded-xl p-3 space-y-1">
                <div class="flex items-center justify-between gap-2 text-xs">
                    <span class="font-bold text-amber-300">${rec.dateDisplay} • ${escapeHtml(rec.subject)}</span>
                    <span class="font-extrabold flex items-center gap-1.5 flex-wrap justify-end ${rec.status === 'absent' ? 'text-red-400' : 'text-emerald-300'}">
                        ${(() => {
                            const badges = [];
                            if (rec.status === 'absent') badges.push('<span class="text-red-400">Отсутствовал (Н)</span>');
                            else if (rec.status === 'late') badges.push('<span class="text-orange-400">Опоздал</span>');
                            if (typeof rec.grade === 'number') badges.push(`<span class="text-amber-300">ФО: ${rec.grade}/10</span>`);
                            if (typeof rec.sorGrade === 'number') {
                                const sp = Math.round((rec.sorGrade / (rec.maxScore || 20)) * 100);
                                badges.push(`<span class="px-1.5 py-0.5 rounded bg-red-600/25 border border-red-500/35 text-red-200">СОР/СОЧ: ${rec.sorGrade}/${rec.maxScore} (${sp}%)</span>`);
                            }
                            return badges.length ? badges.join(' ') : '<span class="text-zinc-400">Был</span>';
                        })()}
                    </span>
                </div>
                <div class="text-xs text-zinc-300">${escapeHtml(rec.topic)}</div>
                ${rec.comment ? `<div class="text-[11px] text-amber-200/90 bg-amber-950/30 border border-amber-400/20 rounded-lg px-2.5 py-1 mt-1">💬 ${escapeHtml(rec.comment)}</div>` : ''}
            </div>
        `).join('')}</div>`;

    window._activeStudentCardData = { className, studentName: st.name, absentCnt, lateCnt, records };
    const parentBtnBar = `
        <div class="flex items-center justify-between gap-2 flex-wrap bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3">
            <span class="text-xs text-emerald-200">Готовая вежливая сводка для классного руководителя или родителя</span>
            <button type="button" onclick="copyParentSummaryForStudent()" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition">📱 Скопировать для WhatsApp</button>
        </div>
    `;
    body.innerHTML = summaryStats + parentBtnBar + listHtml;
    const modal = document.getElementById('student-card-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons();
}

function closeStudentCardModal() {
    const modal = document.getElementById('student-card-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

// --- Режим «На экран / Проектор» (На доску) ---
let boardTimerTotal = 300;
let boardTimerLeft = 300;
let boardTimerInt = null;
let boardLightTheme = false;

function openBoardMode(lessonId, dateISO) {
    const lesson = state.lessons.find(l => l.id === lessonId);
    if (!lesson) return;
    const [y, m, d] = dateISO.split('-').map(Number);
    const dObj = new Date(y, m - 1, d);
    const ktpInfo = getLessonKtpInfo(lesson, dObj);
    const mat = getLessonMaterials(dateISO, lessonId);

    document.getElementById('board-class-badge').textContent = lesson.className;
    document.getElementById('board-subject-label').textContent = ktpInfo.subjectName;
    document.getElementById('board-date-label').textContent = formatDateDDMMYYYY(dObj);
    document.getElementById('board-ktp-num').textContent = ktpInfo.ktpEntry ? `Урок №${ktpInfo.ktpEntry.num}` : 'Тема урока';
    document.getElementById('board-topic-text').textContent = ktpInfo.ktpEntry ? ktpInfo.ktpEntry.topic : ktpInfo.subjectName;

    const hwBox = document.getElementById('board-hw-box');
    const hwText = document.getElementById('board-hw-text');
    if (mat.homework && mat.homework.trim()) {
        hwText.textContent = mat.homework.trim();
        hwBox.classList.remove('hidden');
    } else {
        hwBox.classList.add('hidden');
    }

    setBoardTimer(5);
    const modal = document.getElementById('board-mode-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeBoardMode() {
    stopBoardTimer();
    const modal = document.getElementById('board-mode-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function toggleBoardTheme() {
    boardLightTheme = !boardLightTheme;
    const modal = document.getElementById('board-mode-modal');
    const topbar = document.getElementById('board-topbar');
    const timerCard = document.getElementById('board-timer-card');
    const btn = document.getElementById('board-theme-btn');
    if (boardLightTheme) {
        modal.classList.remove('bg-neutral-950', 'text-zinc-100');
        modal.classList.add('bg-white', 'text-neutral-950');
        topbar.classList.remove('border-zinc-800');
        topbar.classList.add('border-zinc-200');
        timerCard.classList.remove('bg-neutral-900/90', 'border-zinc-800');
        timerCard.classList.add('bg-zinc-100', 'border-zinc-300');
        btn.textContent = '🌙 Тёмная тема';
    } else {
        modal.classList.add('bg-neutral-950', 'text-zinc-100');
        modal.classList.remove('bg-white', 'text-neutral-950');
        topbar.classList.add('border-zinc-800');
        topbar.classList.remove('border-zinc-200');
        timerCard.classList.add('bg-neutral-900/90', 'border-zinc-800');
        timerCard.classList.remove('bg-zinc-100', 'border-zinc-300');
        btn.textContent = '☀️ Светлая тема';
    }
}

function updateBoardTimerUI() {
    const el = document.getElementById('board-timer-display');
    if (!el) return;
    const mm = Math.floor(Math.max(0, boardTimerLeft) / 60);
    const ss = Math.max(0, boardTimerLeft) % 60;
    el.textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function setBoardTimer(mins) {
    stopBoardTimer();
    boardTimerTotal = mins * 60;
    boardTimerLeft = boardTimerTotal;
    updateBoardTimerUI();
}

function stopBoardTimer() {
    if (boardTimerInt) {
        clearInterval(boardTimerInt);
        boardTimerInt = null;
    }
    const btn = document.getElementById('board-timer-start-btn');
    if (btn) btn.textContent = '▶ Старт';
}

function toggleBoardTimer() {
    if (boardTimerInt) {
        stopBoardTimer();
        return;
    }
    if (boardTimerLeft <= 0) boardTimerLeft = boardTimerTotal;
    const btn = document.getElementById('board-timer-start-btn');
    if (btn) btn.textContent = '⏸ Пауза';
    boardTimerInt = setInterval(() => {
        boardTimerLeft--;
        updateBoardTimerUI();
        if (boardTimerLeft <= 0) {
            stopBoardTimer();
            playSoftChime();
        }
    }, 1000);
}

function resetBoardTimer() {
    stopBoardTimer();
    boardTimerLeft = boardTimerTotal;
    updateBoardTimerUI();
}

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const modalClosers = [
        ['board-mode-modal', closeBoardMode],
        ['onboarding-modal', () => closeOnboardingModal(false)],
        ['profile-modal', closeProfileModal],
        ['auth-modal', closeAuthModal],
        ['cloud-auth-modal', closeCloudAuthModal],
        ['cloud-conflict-modal', closeCloudConflictModal],
        ['snapshots-modal', closeSnapshotsModal],
        ['move-assessment-modal', closeMoveAssessmentDateModal],
        ['add-assessment-modal', closeAddAssessmentModal],
        ['sor-report-modal', closeSorReportModal],
        ['quality-report-modal', closeQualitySummaryReportModal],
        ['annual-grades-modal', closeAnnualGradesModal],
        ['student-card-modal', closeStudentCardModal],
        ['ktp-offset-modal', closeKtpOffsetModal],
        ['journal-modal', closeJournalModal],
        ['materials-modal', closeMaterialsModal],
        ['lesson-modal', closeLessonModal],
        ['ktp-browser-modal', closeKtpBrowserModal],
        ['drive-file-modal', closeAddDriveFileModal],
        ['ai-source-modal', closeAddSourceModal],
        ['install-app-modal', closeInstallAppModal],
        ['reset-modal', closeResetModal]
    ];
    for (const [id, fn] of modalClosers) {
        const m = document.getElementById(id);
        if (m && !m.classList.contains('hidden')) {
            if (typeof fn === 'function') fn();
            return;
        }
    }
    const dm = document.getElementById('drive-modal');
    if (dm && dm.classList.contains('open')) dm.classList.remove('open');
});


// ==========================================
// 18.9. НАВИГАЦИЯ ПО ДАТАМ В ЖУРНАЛЕ, МАССОВЫЕ ДЕЙСТВИЯ, ИНЛАЙН-ПРАВКА СОР/СОЧ И БЭКАП JSON
// ==========================================
function shiftJournalLesson(delta) {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const [y, m, d] = ctx.dateISO.split('-').map(Number);
    const cur = new Date(y, m - 1, d);
    const cls = ctx.className;
    const classDays = Array.from(new Set(
        state.lessons.filter(l => l.className === cls).map(l => Number(l.day))
    ));
    if (classDays.length === 0) return;

    for (let step = 1; step <= 21; step++) {
        const probe = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + (delta > 0 ? step : -step));
        const jsD = probe.getDay();
        if (classDays.includes(jsD)) {
            const targetLesson = state.lessons.find(l => l.className === cls && Number(l.day) === jsD);
            if (targetLesson) {
                const iso = toInputDateValue(probe);
                state.selectedMonday = getMondayOfWeek(probe);
                openJournalModal(targetLesson.id, iso);
                return;
            }
        }
    }
}

function jumpJournalToDate(dateStr) {
    if (!dateStr) return;
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return;
    const dObj = new Date(y, m - 1, d);
    if (dObj.getDay() === 0 || dObj.getDay() === 6) {
        showToast('Выбран выходной день (Сб/Вс) — укажите будний день');
        return;
    }
    const targetLesson = findLessonForClassOnDate(ctx.className, dObj);
    if (!targetLesson) return;
    state.selectedMonday = getMondayOfWeek(dObj);
    openJournalModal(targetLesson.id, dateStr);
}

function markAllStudentsPresent() {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const students = state.rosters[ctx.className] || [];
    if (!state.journalRecords[key]) state.journalRecords[key] = {};
    students.forEach(st => {
        if (!state.journalRecords[key][st.id]) {
            state.journalRecords[key][st.id] = { status: 'present', grade: null, comment: '' };
        } else {
            state.journalRecords[key][st.id].status = 'present';
        }
    });
    saveState();
    renderJournalModalContent();
    showToast(`Отмечено присутствующими: ${students.length}`);
}

function clearCurrentJournalDate() {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    if (!confirm(`Очистить все оценки и отметки посещаемости для ${ctx.className} за ${ctx.dateDisplay}?`)) return;
    if (typeof pushAutoSnapshot === 'function') pushAutoSnapshot(`Перед очисткой ${ctx.className} (${ctx.dateDisplay})`);
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    delete state.journalRecords[key];
    saveState();
    renderJournalModalContent();
    renderAll();
    showToast(`Журнал за ${ctx.dateDisplay} очищен`);
}

function toggleJournalImportPanel() {
    const panel = document.getElementById('journal-import-panel');
    if (!panel) return;
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) {
        const ta = document.getElementById('journal-import-textarea');
        if (ta) ta.focus();
    }
}

function runJournalBulkImport() {
    const ctx = state.activeJournalContext;
    const ta = document.getElementById('journal-import-textarea');
    if (!ctx || !ta) return;
    const raw = ta.value.trim();
    if (!raw) {
        showToast('Вставьте таблицу или список оценок по датам');
        return;
    }
    if (typeof pushAutoSnapshot === 'function') pushAutoSnapshot(`Перед импортом оценок (${ctx.className})`);
    const multiRes = runMultiDateTextCommands(raw, ctx.className);
    if (multiRes && multiRes.ok) {
        ta.value = '';
        toggleJournalImportPanel();
        renderJournalModalContent();
        if (state.journalTab === 'quarter') renderQuarterSummary();
        showToast(multiRes.reply.split('\n')[0]);
        return;
    }
    const singleRes = parseAssistantCommand(raw, { className: ctx.className, intent: 'grades' });
    if (singleRes && singleRes.ok) {
        ta.value = '';
        toggleJournalImportPanel();
        renderJournalModalContent();
        if (state.journalTab === 'quarter') renderQuarterSummary();
        showToast('Оценки внесены в журнал');
    } else {
        alert((multiRes && multiRes.reply) || (singleRes && singleRes.reply) || 'Не удалось распознать формат. Укажите даты (например 02.12, 04.12) и фамилии учеников.');
    }
}

function editQuarterSummaryCell(jKey, studentId, kind, maxScore, studentName, dateShort) {
    if (!state.journalRecords[jKey]) state.journalRecords[jKey] = {};
    const curRec = state.journalRecords[jKey][studentId] || { status: 'present', grade: null, comment: '' };
    const isFo = kind === 'FO';
    const curNum = isFo ? curRec.grade : curRec.sorGrade;
    const curVal = (isFo && curRec.status === 'absent') ? 'Н' : (typeof curNum === 'number' ? String(curNum) : '');
    const hint = isFo ? 'балл ФО 1–10, «Н» (отсутствовал) или пусто' : `балл СОР/СОЧ 0–${maxScore} или пусто`;
    const input = prompt(`${studentName} (${dateShort}, ${isFo ? 'ФО' : kind}):\nВведите ${hint}:`, curVal);
    if (input === null) return;
    const trimmed = input.trim().toLowerCase();
    if (trimmed === '') {
        if (isFo) { curRec.status = 'present'; curRec.grade = null; }
        else { curRec.sorGrade = null; }
    } else if (isFo && (trimmed === 'н' || trimmed === 'отс')) {
        curRec.status = 'absent';
        curRec.grade = null;
    } else {
        const num = parseFloat(trimmed.replace(',', '.'));
        if (isNaN(num)) {
            showToast('Некорректное значение');
            return;
        }
        const lim = isFo ? 10 : (maxScore || 20);
        curRec.status = 'present';
        if (isFo) curRec.grade = Math.max(1, Math.min(10, num));
        else curRec.sorGrade = Math.max(0, Math.min(lim, num));
    }
    state.journalRecords[jKey][studentId] = curRec;
    saveState();
    renderQuarterSummary();
    showToast('Оценка обновлена');
}

// ==========================================
// 18.10. V8: БЫСТРЫЙ ВВОД ОЦЕНОК, ГОЛОС, ШАБЛОНЫ/ИИ-ЧЕРНОВИК, ЧЕК-ЛИСТ «НА ЗАВТРА», ОТКАТ (IDB) И SW
// ==========================================
let activeJournalRowIdx = -1;
let _quickCommentTargetStId = null;
let _activeVoiceRec = null;
let _activeVoiceTarget = null;

function selectJournalRow(idx) {
    activeJournalRowIdx = idx;
    document.querySelectorAll('#journal-students-container [data-student-row]').forEach(el => {
        const rIdx = Number(el.getAttribute('data-row-idx'));
        if (rIdx === idx) {
            el.classList.add('ring-2', 'ring-amber-400/80');
        } else {
            el.classList.remove('ring-2', 'ring-amber-400/80');
        }
    });
}

function applyBatchFoGrade() {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const val = Number(document.getElementById('batch-fo-value')?.value || 8);
    if (isNaN(val) || val < 1 || val > 10) return;

    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const students = state.rosters[ctx.className] || [];
    if (!state.journalRecords[key]) state.journalRecords[key] = {};

    const targetsNoGrade = students.filter(st => {
        const r = state.journalRecords[key][st.id];
        return (!r || r.status !== 'absent') && (!r || typeof r.grade !== 'number');
    });

    let overwriteAll = false;
    if (targetsNoGrade.length === 0) {
        if (!confirm(`У всех присутствующих уже есть оценки ФО. Перезаписать их на ${val}?`)) return;
        overwriteAll = true;
    }

    pushAutoSnapshot(`Перед массовым выставлением ФО=${val} (${ctx.className})`);

    let count = 0;
    students.forEach(st => {
        if (!state.journalRecords[key][st.id]) {
            state.journalRecords[key][st.id] = { status: 'present', grade: null, sorGrade: null, comment: '' };
        }
        const rec = state.journalRecords[key][st.id];
        if (rec.status === 'absent') return;
        if (overwriteAll || typeof rec.grade !== 'number') {
            rec.grade = val;
            count++;
        }
    });

    saveState();
    renderJournalModalContent();
    showToast(`⚡ Выставлено ${val} баллов: ${count} уч.`);
}

function openQuickCommentPopover(studentId, btnEl) {
    const pop = document.getElementById('quick-comment-popover');
    const chipsBox = document.getElementById('quick-comment-chips');
    if (!pop || !chipsBox) return;

    _quickCommentTargetStId = studentId;
    chipsBox.innerHTML = QUICK_COMMENT_CHIPS.map(txt => `
        <button type="button" onclick="applyQuickCommentChip('${escapeJsArg(txt)}')" class="text-[11px] px-2 py-1 rounded-lg bg-neutral-950 hover:bg-amber-400 text-zinc-200 hover:text-neutral-950 border border-zinc-800 font-medium transition">${escapeHtml(txt)}</button>
    `).join('') + `<button type="button" onclick="applyQuickCommentChip('')" class="text-[11px] px-2 py-1 rounded-lg bg-red-950/60 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 font-semibold transition">Очистить</button>`;

    const rect = btnEl.getBoundingClientRect();
    const topPos = Math.min(window.innerHeight - 170, rect.bottom + 6);
    const leftPos = Math.max(12, Math.min(window.innerWidth - 236, rect.right - 224));
    pop.style.top = `${topPos}px`;
    pop.style.left = `${leftPos}px`;
    pop.classList.remove('hidden');
}

function closeQuickCommentPopover() {
    const pop = document.getElementById('quick-comment-popover');
    if (pop) pop.classList.add('hidden');
    _quickCommentTargetStId = null;
}

function applyQuickCommentChip(chipText) {
    if (!_quickCommentTargetStId) return;
    const stId = _quickCommentTargetStId;
    const inp = document.querySelector(`input[data-comment-st="${stId}"]`);
    let nextVal = chipText;
    if (chipText && inp && inp.value.trim()) {
        if (!inp.value.includes(chipText)) {
            nextVal = `${inp.value.trim()}; ${chipText}`;
        } else {
            nextVal = inp.value.trim();
        }
    }
    if (inp) inp.value = nextVal;
    setStudentComment(stId, nextVal);
    closeQuickCommentPopover();
}

document.addEventListener('click', (e) => {
    const pop = document.getElementById('quick-comment-popover');
    if (pop && !pop.classList.contains('hidden') && !pop.contains(e.target)) {
        closeQuickCommentPopover();
    }
});

function copyJournalColumnForEdumark() {
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const students = state.rosters[ctx.className] || [];
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const recMap = state.journalRecords[key] || {};
    const cfg = getLessonSorConfig(key, ctx.ktpTopic);

    const colLines = students.map(st => {
        const r = recMap[st.id];
        if (!r) return '';
        if (!cfg.enabled && r.status === 'absent') return 'Н';
        const val = cfg.enabled ? r.sorGrade : r.grade;
        return typeof val === 'number' ? String(val) : '';
    });
    copyTextSafe(colLines.join('\n'));
    setEdumarkSyncedForDate(ctx.lessonId, ctx.dateISO, true);
    showToast(`📋 Столбец (${cfg.enabled ? 'СОР/СОЧ' : 'ФО'}) скопирован — урок отмечен как ✓ Edumark`);
}

// Клавиатурная навигация в журнале + Ctrl+Z (Undo)
document.addEventListener('keydown', (e) => {
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable;

    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !isTyping) {
        e.preventDefault();
        undoLastSnapshot();
        return;
    }

    if (isTyping) return;

    const jModal = document.getElementById('journal-modal');
    if (!jModal || jModal.classList.contains('hidden') || state.journalTab !== 'lesson') return;
    const ctx = state.activeJournalContext;
    if (!ctx) return;
    const students = state.rosters[ctx.className] || [];
    if (students.length === 0) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (activeJournalRowIdx < 0) activeJournalRowIdx = 0;
        else activeJournalRowIdx = e.key === 'ArrowDown'
            ? Math.min(students.length - 1, activeJournalRowIdx + 1)
            : Math.max(0, activeJournalRowIdx - 1);
        selectJournalRow(activeJournalRowIdx);
        const rowEl = document.querySelector(`#journal-students-container [data-row-idx="${activeJournalRowIdx}"]`);
        if (rowEl) rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return;
    }

    if (activeJournalRowIdx < 0 || activeJournalRowIdx >= students.length) return;
    const st = students[activeJournalRowIdx];
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const sorCfg = getLessonSorConfig(key, ctx.ktpTopic);

    if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        const gradeVal = e.key === '0' ? 10 : Number(e.key);
        setStudentGrade(st.id, gradeVal);
        if (activeJournalRowIdx < students.length - 1) {
            activeJournalRowIdx++;
            selectJournalRow(activeJournalRowIdx);
        }
        return;
    }

    const lowKey = e.key.toLowerCase();
    if (lowKey === 'н' || lowKey === 'y') {
        e.preventDefault();
        setStudentAttendance(st.id, 'absent');
        if (activeJournalRowIdx < students.length - 1) {
            activeJournalRowIdx++;
            selectJournalRow(activeJournalRowIdx);
        }
    } else if (lowKey === 'б' || lowKey === ',') {
        e.preventDefault();
        setStudentAttendance(st.id, 'present');
    } else if (lowKey === 'о' || lowKey === 'j') {
        e.preventDefault();
        setStudentAttendance(st.id, 'late');
    }
});

// Голосовой ввод (Web Speech API)
function normalizeSpokenGradesText(raw) {
    let s = String(raw || '').toLowerCase();
    const map = [
        [/(^|\s)десять(?=\s|,|$)/g, '$110'],
        [/(^|\s)девять(?=\s|,|$)/g, '$19'],
        [/(^|\s)восемь(?=\s|,|$)/g, '$18'],
        [/(^|\s)семь(?=\s|,|$)/g, '$17'],
        [/(^|\s)шесть(?=\s|,|$)/g, '$16'],
        [/(^|\s)пять(?=\s|,|$)/g, '$15'],
        [/(^|\s)четыре(?=\s|,|$)/g, '$14'],
        [/(^|\s)три(?=\s|,|$)/g, '$13'],
        [/(^|\s)два(?=\s|,|$)/g, '$12'],
        [/(^|\s)(один|единица)(?=\s|,|$)/g, '$11'],
        [/(^|\s)(энка|отсутствует|отсутствовал|не было|нет)(?=\s|,|$)/g, '$1Н'],
        [/(^|\s)(опоздал|опоздала)(?=\s|,|$)/g, '$1Оп.']
    ];
    map.forEach(([re, rep]) => { s = s.replace(re, rep); });
    return s.trim();
}

function setVoiceBtnState(target, isListening) {
    const jBtn = document.getElementById('journal-voice-btn');
    const aBtn = document.getElementById('assistant-voice-btn');
    if (jBtn) {
        if (target === 'journal' && isListening) {
            jBtn.className = 'px-2.5 py-1 rounded-lg bg-red-600 text-white border border-red-400 font-bold animate-pulse transition';
            jBtn.textContent = '⏹ Слушаю...';
        } else {
            jBtn.className = 'px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500 text-sky-300 hover:text-white border border-sky-500/35 font-semibold transition';
            jBtn.textContent = '🎙 Голос';
        }
    }
    if (aBtn) {
        if (target === 'assistant' && isListening) {
            aBtn.className = 'bg-red-600 text-white border border-red-400 font-bold p-2.5 rounded-xl animate-pulse shrink-0';
        } else {
            aBtn.className = 'bg-neutral-800 hover:bg-neutral-700 text-sky-300 border border-zinc-700 font-bold p-2.5 rounded-xl transition active:scale-95 shrink-0';
        }
    }
}

function toggleVoiceDictation(target) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
        showToast('Голосовой ввод не поддерживается в этом браузере (используйте Chrome/Edge)');
        return;
    }
    if (_activeVoiceRec) {
        const prevTarget = _activeVoiceTarget;
        try { _activeVoiceRec.stop(); } catch (_) {}
        _activeVoiceRec = null;
        _activeVoiceTarget = null;
        setVoiceBtnState(prevTarget, false);
        if (prevTarget === target) return;
    }

    const rec = new SpeechRec();
    rec.lang = 'ru-RU';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    _activeVoiceRec = rec;
    _activeVoiceTarget = target;
    setVoiceBtnState(target, true);

    rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (!transcript.trim()) return;
        const normalized = normalizeSpokenGradesText(transcript);

        if (target === 'journal') {
            const ctx = state.activeJournalContext;
            if (!ctx) return;
            const key = getJournalKey(ctx.dateISO, ctx.lessonId);
            const cfg = getLessonSorConfig(key, ctx.ktpTopic);
            const prefix = cfg.enabled
                ? `${ctx.dateDisplay} ${ctx.className} СОР оценки: `
                : `${ctx.dateDisplay} ${ctx.className} оценки: `;
            const res = parseAssistantCommand(prefix + normalized);
            if (res && res.ok) {
                renderJournalModalContent();
                showToast(`🎙 ${res.reply.split('\n')[1] || res.reply}`);
            } else {
                showToast(`🎙 Распознано: «${transcript}» — не удалось применить`);
            }
        } else {
            const inp = document.getElementById('assistant-input');
            if (inp) {
                inp.value = inp.value ? `${inp.value} ${normalized}` : normalized;
                inp.focus();
            }
            showToast('🎙 Текст продиктован — нажмите Enter для отправки');
        }
    };
    rec.onerror = (ev) => {
        showToast(`Ошибка микрофона: ${ev.error || 'нет доступа'}`);
    };
    rec.onend = () => {
        setVoiceBtnState(target, false);
        _activeVoiceRec = null;
        _activeVoiceTarget = null;
    };
    try {
        rec.start();
    } catch (err) {
        setVoiceBtnState(target, false);
        showToast('Не удалось запустить микрофон');
    }
}

// ==========================================
// 18.12. V11: АВТОМАТИЗАЦИЯ — ЗОНА РИСКА, СООБЩЕНИЕ РОДИТЕЛЮ (WHATSAPP) И СВОДКА Д/З НА НЕДЕЛЮ
// ==========================================
function copyParentSummaryForStudent() {
    const d = window._activeStudentCardData;
    if (!d) return;
    const foVals = d.records.filter(r => typeof r.grade === 'number').map(r => r.grade);
    const foAvg = foVals.length ? (foVals.reduce((a, b) => a + b, 0) / foVals.length).toFixed(1) : null;
    const sorList = d.records
        .filter(r => typeof r.sorGrade === 'number')
        .slice(0, 5)
        .map(r => `• ${r.dateDisplay} (${r.subject}): ${r.sorGrade}/${r.maxScore} (${Math.round((r.sorGrade / (r.maxScore || 20)) * 100)}%)`);
    const recentComments = d.records
        .filter(r => r.comment && r.comment.trim())
        .slice(0, 4)
        .map(r => `• ${r.dateDisplay}: ${r.comment.trim()}`);

    const lines = [
        `Здравствуйте! Краткая сводка по успеваемости (${d.className}, ${d.studentName}):`,
        foAvg ? `• Средний балл ФО: ${foAvg} из 10 (${foVals.length} оц.)` : `• Оценок ФО пока нет`,
        `• Пропусков (Н): ${d.absentCnt}${d.lateCnt ? `, опозданий: ${d.lateCnt}` : ''}`
    ];
    if (sorList.length) {
        lines.push('• Результаты СОР/СОЧ:');
        lines.push(...sorList);
    }
    if (recentComments.length) {
        lines.push('• Заметки с уроков:');
        lines.push(...recentComments);
    }
    lines.push(`С уважением, ${getTeacherProfile().shortName}`);
    copyTextSafe(lines.join('\n'));
    showToast('📱 Сводка для родителя скопирована в буфер');
}


// Регистрация публичного API модуля в глобальной области и ES-экспорт
Object.assign(globalThis, {
  getJournalKey,
  getAssessmentKindForKey,
  getLessonSorConfig,
  toggleSorMode,
  setSorKind,
  swapCurrentDateFoAndSor,
  setSorMaxScore,
  setStudentCustomGrade,
  getLessonJournalSummary,
  computeClassFoAveragesMap,
  updateJournalHeaderSummary,
  openJournalModal,
  closeJournalModal,
  switchJournalClass,
  toggleRosterEditor,
  addStudentsFromTextarea,
  removeStudentFromRoster,
  setStudentAttendance,
  setStudentGrade,
  setStudentComment,
  getGradeButtonStyle,
  renderJournalModalContent,
  exportLessonJournal,
  getAchievementLevel,
  getJournalQualityMetrics,
  handleSorGradeKeydown,
  pickRandomStudent,
  startJournalTimer,
  stopJournalTimer,
  updateJournalTimerDisplay,
  copyJournalForExcel,
  getQuarterBounds,
  getQuarterNumberFromISO,
  switchJournalTab,
  computeQuarterEntries,
  calcStudentQuarterGrade,
  renderQuarterSummary,
  copyQuarterSummaryForExcel,
  openStudentCardModal,
  closeStudentCardModal,
  openBoardMode,
  closeBoardMode,
  toggleBoardTheme,
  updateBoardTimerUI,
  setBoardTimer,
  stopBoardTimer,
  toggleBoardTimer,
  resetBoardTimer,
  shiftJournalLesson,
  jumpJournalToDate,
  markAllStudentsPresent,
  clearCurrentJournalDate,
  toggleJournalImportPanel,
  runJournalBulkImport,
  editQuarterSummaryCell,
  selectJournalRow,
  applyBatchFoGrade,
  openQuickCommentPopover,
  closeQuickCommentPopover,
  applyQuickCommentChip,
  copyJournalColumnForEdumark,
  normalizeSpokenGradesText,
  setVoiceBtnState,
  toggleVoiceDictation,
  copyParentSummaryForStudent,
});

export {
  getJournalKey,
  getAssessmentKindForKey,
  getLessonSorConfig,
  toggleSorMode,
  setSorKind,
  swapCurrentDateFoAndSor,
  setSorMaxScore,
  setStudentCustomGrade,
  getLessonJournalSummary,
  computeClassFoAveragesMap,
  updateJournalHeaderSummary,
  openJournalModal,
  closeJournalModal,
  switchJournalClass,
  toggleRosterEditor,
  addStudentsFromTextarea,
  removeStudentFromRoster,
  setStudentAttendance,
  setStudentGrade,
  setStudentComment,
  getGradeButtonStyle,
  renderJournalModalContent,
  exportLessonJournal,
  getAchievementLevel,
  getJournalQualityMetrics,
  handleSorGradeKeydown,
  pickRandomStudent,
  startJournalTimer,
  stopJournalTimer,
  updateJournalTimerDisplay,
  copyJournalForExcel,
  getQuarterBounds,
  getQuarterNumberFromISO,
  switchJournalTab,
  computeQuarterEntries,
  calcStudentQuarterGrade,
  renderQuarterSummary,
  copyQuarterSummaryForExcel,
  openStudentCardModal,
  closeStudentCardModal,
  openBoardMode,
  closeBoardMode,
  toggleBoardTheme,
  updateBoardTimerUI,
  setBoardTimer,
  stopBoardTimer,
  toggleBoardTimer,
  resetBoardTimer,
  shiftJournalLesson,
  jumpJournalToDate,
  markAllStudentsPresent,
  clearCurrentJournalDate,
  toggleJournalImportPanel,
  runJournalBulkImport,
  editQuarterSummaryCell,
  selectJournalRow,
  applyBatchFoGrade,
  openQuickCommentPopover,
  closeQuickCommentPopover,
  applyQuickCommentChip,
  copyJournalColumnForEdumark,
  normalizeSpokenGradesText,
  setVoiceBtnState,
  toggleVoiceDictation,
  copyParentSummaryForStudent,
};
