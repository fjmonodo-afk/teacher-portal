// Расписание (по дням / сводная сетка), живые часы, модал урока, материалы, шаблоны и печать А4

// ==========================================
// 6. ФИЛЬТРАЦИЯ И РЕНДЕРИНГ ИНТЕРФЕЙСА
// ==========================================
function getFilteredLessons() {
    return state.lessons.filter(l => {
        if (state.filterClass !== 'ALL' && (l.className || '').toUpperCase() !== state.filterClass) {
            return false;
        }
        if (state.filterShift !== 'ALL' && l.shift !== state.filterShift) {
            return false;
        }
        return true;
    });
}

function renderDynamicClassFilters() {
    const bar = document.getElementById('class-filter-bar');
    if (!bar) return;
    const classes = Array.from(new Set([
        ...(state.lessons || []).map(l => (l.className || '').toUpperCase()).filter(Boolean),
        ...Object.keys(state.rosters || {}).map(c => c.toUpperCase()).filter(Boolean)
    ]));
    const colorMap = { '5В': 'text-orange-400', '7Б': 'text-red-400', '6В': 'text-amber-300', '6Г': 'text-yellow-400' };
    bar.innerHTML = [
        `<button onclick="setFilterClass('ALL')" data-class-filter="ALL" class="filter-class-btn px-2.5 py-1 rounded-lg text-xs ${state.filterClass === 'ALL' ? 'font-bold bg-amber-400 text-neutral-950 shadow-sm' : 'font-semibold text-zinc-400 hover:bg-neutral-800'} transition">Все классы</button>`,
        ...classes.map(cls => {
            const active = state.filterClass === cls;
            const clsTxt = colorMap[cls] || 'text-sky-300';
            return `<button onclick="setFilterClass('${escapeJsArg(cls)}')" data-class-filter="${escapeHtml(cls)}" class="filter-class-btn px-2.5 py-1 rounded-lg text-xs ${active ? 'font-bold bg-amber-400 text-neutral-950 shadow-sm' : 'font-semibold ' + clsTxt + ' hover:bg-neutral-800'} transition">${escapeHtml(cls)}</button>`;
        })
    ].join('');
}

function countPendingEdumarkThisWeek() {
    let cnt = 0;
    const mon = state.selectedMonday;
    if (!mon) return 0;
    DAYS_CONFIG.forEach(day => {
        const dateISO = toInputDateValue(getDateForDayOfWeek(mon, day.id));
        (state.lessons || []).forEach(l => {
            if (Number(l.day) !== day.id) return;
            const jStats = getLessonJournalSummary(dateISO, l.id, l.className);
            if (jStats.hasData && !isEdumarkSyncedForDate(l.id, dateISO)) cnt++;
        });
    });
    return cnt;
}

function updateEdumarkPendingBtnUI() {
    const btn = document.getElementById('edumark-pending-btn');
    const badge = document.getElementById('edumark-pending-badge');
    const pending = countPendingEdumarkThisWeek();
    if (badge) {
        if (pending > 0) {
            badge.textContent = String(pending);
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }
    if (btn) {
        btn.className = state.onlyPendingEdumark
            ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-400 bg-sky-500 text-neutral-950 text-sm font-bold shadow-sm transition'
            : 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-800 bg-neutral-950 hover:bg-neutral-800 text-zinc-300 text-sm font-semibold transition';
    }
}

function toggleOnlyPendingEdumark() {
    state.onlyPendingEdumark = !state.onlyPendingEdumark;
    renderAll();
    if (state.onlyPendingEdumark) {
        const cnt = countPendingEdumarkThisWeek();
        showToast(cnt > 0 ? `📋 Показаны уроки, не перенесённые в Edumark (${cnt})` : '✅ Все заполненные уроки недели перенесены в Edumark');
    }
}

function renderAll() {
    renderDynamicClassFilters();
    updateEdumarkPendingBtnUI();
    renderWeekHeader();
    renderStatsBar();
    if (typeof renderTomorrowChecklist === 'function') renderTomorrowChecklist();
    if (state.viewMode === 'days') {
        renderDaysView();
    } else {
        renderShiftsView();
    }
    updateLiveClockAndStatus();
    if (window.lucide) lucide.createIcons();
}

function renderWeekHeader() {
    const mon = state.selectedMonday;
    const fri = getDateForDayOfWeek(mon, 5);
    const labelEl = document.getElementById('week-range-label');
    const qBadgeEl = document.getElementById('quarter-badge');
    const pickerEl = document.getElementById('week-date-picker');

    if (labelEl) {
        labelEl.textContent = `Неделя: ${formatDateShort(mon)} — ${formatDateShort(fri)} ${fri.getFullYear()} г.`;
    }
    if (qBadgeEl) {
        qBadgeEl.textContent = getAcademicQuarterLabel(mon);
    }
    if (pickerEl) {
        pickerEl.value = toInputDateValue(mon);
    }
}

function renderStatsBar() {
    const bar = document.getElementById('stats-bar');
    if (!bar) return;

    const filtered = getFilteredLessons();
    const totalCount = filtered.length;
    const completedCount = filtered.filter(l => {
        const dDate = getDateForDayOfWeek(state.selectedMonday, l.day);
        return isLessonCompletedForDate(l, toInputDateValue(dDate));
    }).length;
    const homeCount = filtered.filter(l => l.shift === 'home').length;

    let sumCount = 0;
    DAYS_CONFIG.forEach(day => {
        const dDate = getDateForDayOfWeek(state.selectedMonday, day.id);
        const dISO = toInputDateValue(dDate);
        filtered.forEach(l => {
            if (Number(l.day) !== day.id) return;
            const ktpInfo = getLessonKtpInfo(l, dDate);
            const topicStr = ktpInfo.ktpEntry ? ktpInfo.ktpEntry.topic : '';
            const aKind = getAssessmentKindForKey(getJournalKey(dISO, l.id), topicStr);
            if (aKind === 'SOR' || aKind === 'SOCH') {
                sumCount++;
            }
        });
    });

    bar.innerHTML = `
        <div class="bg-neutral-900 border border-zinc-800 rounded-xl px-4 py-2.5 flex items-center justify-between">
            <div>
                <div class="text-[11px] font-semibold uppercase text-zinc-400">Уроков на неделе</div>
                <div class="text-lg font-bold text-white">${totalCount}</div>
            </div>
            <div class="bg-amber-400/15 text-amber-400 p-2 rounded-lg">
                <i data-lucide="calendar-days" class="w-4 h-4"></i>
            </div>
        </div>
        <div class="bg-neutral-900 border border-zinc-800 rounded-xl px-4 py-2.5 flex items-center justify-between">
            <div>
                <div class="text-[11px] font-semibold uppercase text-zinc-400">Проведено</div>
                <div class="text-lg font-bold text-amber-400">${completedCount} <span class="text-xs font-normal text-zinc-500">из ${totalCount}</span></div>
            </div>
            <div class="bg-amber-400/15 text-amber-400 p-2 rounded-lg">
                <i data-lucide="check-circle-2" class="w-4 h-4"></i>
            </div>
        </div>
        <div class="bg-neutral-900 border border-zinc-800 rounded-xl px-4 py-2.5 flex items-center justify-between">
            <div>
                <div class="text-[11px] font-semibold uppercase text-zinc-400">СОР / СОЧ на неделе</div>
                <div class="text-lg font-bold ${sumCount > 0 ? 'text-red-400' : 'text-zinc-200'}">${sumCount}</div>
            </div>
            <div class="bg-red-600/20 text-red-400 p-2 rounded-lg">
                <i data-lucide="file-check-2" class="w-4 h-4"></i>
            </div>
        </div>
        <div class="bg-neutral-900 border border-zinc-800 rounded-xl px-4 py-2.5 flex items-center justify-between">
            <div>
                <div class="text-[11px] font-semibold uppercase text-zinc-400">Надомное (5В)</div>
                <div class="text-lg font-bold text-orange-400">${homeCount} <span class="text-xs font-normal text-zinc-500">ур.</span></div>
            </div>
            <div class="bg-orange-500/15 text-orange-400 p-2 rounded-lg">
                <i data-lucide="home" class="w-4 h-4"></i>
            </div>
        </div>
    `;
}

function renderDaysView() {
    const container = document.getElementById('schedule-container');
    const filtered = getFilteredLessons();
    const now = new Date();
    const todayStr = toInputDateValue(now);
    const currentMins = now.getHours() * 60 + now.getMinutes();

    const jsToday = now.getDay();
    let daysToRender = DAYS_CONFIG;
    if (state.onlyToday) {
        if (jsToday >= 1 && jsToday <= 5) {
            daysToRender = DAYS_CONFIG.filter(d => d.id === jsToday);
        } else {
            container.innerHTML = `
                <div class="max-w-xl mx-auto bg-neutral-900 border border-zinc-800 rounded-2xl p-8 text-center space-y-3">
                    <div class="text-3xl">☕</div>
                    <div class="text-base font-bold text-white">Сегодня выходной — уроков по расписанию нет</div>
                    <p class="text-xs text-zinc-400">Можно переключиться на полную неделю, чтобы подготовиться к понедельнику.</p>
                    <button type="button" onclick="toggleOnlyToday()" class="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold transition">Показать всю неделю</button>
                </div>
            `;
            return;
        }
    }

    let gridHtml = state.onlyToday
        ? '<div class="max-w-2xl mx-auto">'
        : '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-5">';

    daysToRender.forEach(day => {
        const dayDate = getDateForDayOfWeek(state.selectedMonday, day.id);
        const dateISO = toInputDateValue(dayDate);
        const isToday = (dateISO === todayStr);

        const dayLessons = filtered
            .filter(l => {
                if (Number(l.day) !== day.id) return false;
                if (state.onlyPendingEdumark) {
                    const js = getLessonJournalSummary(dateISO, l.id, l.className);
                    return js.hasData && !isEdumarkSyncedForDate(l.id, dateISO);
                }
                return true;
            })
            .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

        let html = `
            <div class="bg-neutral-900 rounded-2xl border ${isToday ? 'border-amber-400 ring-1 ring-amber-400/50' : 'border-zinc-800'} shadow-md flex flex-col overflow-hidden">
                <div class="px-4 py-3 border-b border-zinc-800 ${isToday ? 'bg-gradient-to-r from-amber-400/20 via-red-950/40 to-neutral-950' : 'bg-neutral-950'} flex items-center justify-between">
                    <div>
                        <div class="flex items-center gap-2">
                            <h2 class="font-bold text-base text-white">${day.name}</h2>
                            ${isToday ? '<span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-400 text-neutral-950">Сегодня</span>' : ''}
                        </div>
                        <div class="text-xs text-zinc-400 mt-0.5 flex items-center gap-1.5">
                            <span class="font-semibold text-amber-300">${formatDateShort(dayDate)}</span>
                            <span>•</span>
                            <span>${day.subjectHint}</span>
                        </div>
                    </div>
                    <span class="text-xs font-bold px-2.5 py-1 rounded-lg bg-neutral-900 border border-zinc-800 text-zinc-300">
                        ${dayLessons.length} ур.
                    </span>
                </div>
                <div class="p-3.5 space-y-3 flex-1">
        `;

        if (dayLessons.length === 0) {
            html += `
                <div class="text-center py-8 px-3 border border-dashed border-zinc-800 rounded-xl text-zinc-500 text-xs">
                    По выбранным фильтрам уроков нет
                </div>
            `;
        } else {
            dayLessons.forEach((lesson, idx) => {
                if (idx > 0 && state.showGaps) {
                    const prevEnd = timeToMinutes(dayLessons[idx - 1].end);
                    const curStart = timeToMinutes(lesson.start);
                    const gapMins = curStart - prevEnd;
                    if (gapMins > 0) {
                        const isBigGap = gapMins >= 30;
                        html += `
                            <div class="flex items-center gap-2 px-2 py-1">
                                <div class="h-px flex-1 ${isBigGap ? 'bg-amber-400/30' : 'bg-zinc-800'}"></div>
                                <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${isBigGap ? 'bg-amber-400/15 text-amber-300 border border-amber-400/30' : 'bg-neutral-950 text-zinc-500 border border-zinc-800'}">
                                    ${isBigGap ? 'Окно / пересменка' : 'Перемена'}: ${formatDuration(gapMins)}
                                </span>
                                <div class="h-px flex-1 ${isBigGap ? 'bg-amber-400/30' : 'bg-zinc-800'}"></div>
                            </div>
                        `;
                    }
                }

                const style = getClassStyle(lesson.className);
                const ktpInfo = getLessonKtpInfo(lesson, dayDate);
                const sumKindForCard = getAssessmentKindForKey(getJournalKey(dateISO, lesson.id), ktpInfo.ktpEntry ? ktpInfo.ktpEntry.topic : '');
                const isSumWork = sumKindForCard === 'SOR' || sumKindForCard === 'SOCH';
                const startM = timeToMinutes(lesson.start);
                const endM = timeToMinutes(lesson.end);
                const isNow = isToday && currentMins >= startM && currentMins < endM;
                const isCompleted = isLessonCompletedForDate(lesson, dateISO);
                const isPastLesson = (dateISO < todayStr) || (isToday && currentMins >= endM);
                const jStats = getLessonJournalSummary(dateISO, lesson.id, lesson.className);
                const needsJournalFill = (isCompleted || isPastLesson) && !jStats.hasData;
                const matData = getLessonMaterials(dateISO, lesson.id);
                const hasAnyMaterials = hasLessonMaterialsData(matData);

                const shiftBadge = lesson.shift === 'home'
                    ? `<span class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-orange-500/20 text-orange-300 border border-orange-500/30"><i data-lucide="home" class="w-3 h-3"></i>Надомное</span>`
                    : `<span class="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-neutral-950 text-zinc-400 border border-zinc-800">${lesson.shift === '1' ? 'I смена' : 'II смена'} • ${lesson.number} ур.</span>`;

                html += `
                    <div class="rounded-xl border ${isNow ? 'border-red-500 ring-1 ring-red-500/60' : style.border} ${style.bg} border-l-4 ${style.accent} p-3.5 transition hover:shadow-lg ${isCompleted ? 'opacity-65' : ''}">
                        <div class="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                            <div class="flex items-center gap-1 flex-wrap min-w-0">
                                <span class="text-xs font-extrabold px-2 py-0.5 rounded-lg ${style.badgeBg} ${style.badgeText} shadow-xs shrink-0">
                                    ${escapeHtml(lesson.className)}
                                </span>
                                ${shiftBadge}
                            </div>
                            <div class="text-xs font-bold text-white tabular-nums shrink-0 flex items-center gap-1">
                                ${isNow ? '<span class="w-2 h-2 rounded-full bg-red-500 pulse-ring"></span>' : ''}
                                <span>${lesson.start} – ${lesson.end}</span>
                            </div>
                        </div>

                        <div class="text-xs font-bold text-amber-300 mb-1.5 flex items-center justify-between gap-2">
                            <span>${escapeHtml(ktpInfo.subjectName)}</span>
                            ${isSumWork ? `<span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${sumKindForCard === 'SOCH' ? 'bg-red-600 text-white' : 'bg-amber-500 text-neutral-950'}">${sumKindForCard === 'SOCH' ? 'СОЧ' : 'СОР'}</span>` : ''}
                        </div>

                        ${ktpInfo.ktpEntry ? `
                            <div class="bg-neutral-950/90 border ${isSumWork ? 'border-red-500/40' : 'border-zinc-800'} rounded-xl p-2.5 text-xs text-zinc-200 leading-relaxed mb-2.5">
                                <div class="flex items-center justify-between text-[10px] text-zinc-500 mb-0.5">
                                    <span class="font-bold text-amber-400">КТП • Урок №${ktpInfo.ktpEntry.num}${ktpInfo.offset ? ` <span class="text-[9px] px-1 py-0.5 rounded bg-red-600/30 text-red-300">сдвиг ${ktpInfo.offset > 0 ? '+' : ''}${ktpInfo.offset}</span>` : ''}</span>
                                    <span>${ktpInfo.ktpEntry.date}</span>
                                </div>
                                <div class="${isSumWork ? 'text-red-200 font-semibold' : 'text-zinc-200'}">${escapeHtml(ktpInfo.ktpEntry.topic)}</div>
                            </div>
                        ` : ''}

                        ${jStats.hasData ? `
                            <div class="mb-2.5 px-2.5 py-1.5 rounded-lg bg-amber-400/15 border border-amber-400/35 text-[11px] text-amber-200 font-semibold flex items-center justify-between gap-1.5 flex-wrap">
                                <span>${jStats.sorCount > 0 ? `СОР: ${jStats.sorCount} (${jStats.sorAvg}${jStats.maxScoreLabel || ''})` : ''}${jStats.sorCount > 0 && jStats.foCount > 0 ? ' • ' : ''}${jStats.foCount > 0 ? `ФО: ${jStats.foCount} (${jStats.foAvg})` : (jStats.sorCount === 0 ? 'Оценок: 0' : '')} • ${jStats.absentCount > 0 ? `Н: ${jStats.absentCount}` : 'Все'}</span>
                                <button type="button" onclick="toggleEdumarkSynced('${lesson.id}', '${dateISO}')" class="px-1.5 py-0.5 rounded text-[10px] font-bold transition ${isEdumarkSyncedForDate(lesson.id, dateISO) ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40' : 'bg-neutral-950/80 text-sky-300 border border-sky-500/35 hover:bg-sky-600 hover:text-white'}" title="Отметить, что оценки перенесены в Edumark">
                                    ${isEdumarkSyncedForDate(lesson.id, dateISO) ? '✓ Edumark' : 'Edumark?'}
                                </button>
                            </div>
                        ` : ''}

                        <div class="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-zinc-800/80">
                            <button onclick="openJournalModal('${lesson.id}', '${dateISO}')" class="relative px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition ${jStats.hasData ? 'bg-amber-400 text-neutral-950' : 'bg-neutral-950 hover:bg-amber-400 text-amber-300 hover:text-neutral-950 border border-amber-400/35'}" title="${needsJournalFill ? 'Урок прошёл, а журнал ещё не заполнен' : 'Открыть журнал урока'}">
                                <i data-lucide="clipboard-check" class="w-3.5 h-3.5 shrink-0"></i>
                                <span>Журнал</span>
                                ${needsJournalFill ? '<span class="w-2 h-2 rounded-full bg-orange-400 pulse-ring" title="Журнал ещё не заполнен"></span>' : ''}
                            </button>

                            <div class="flex items-center gap-1 flex-wrap">
                                <button onclick="openBoardMode('${lesson.id}', '${dateISO}')" class="p-1 rounded-lg bg-neutral-950 text-zinc-400 hover:text-emerald-400 border border-zinc-800 transition" title="На экран / Проектор (без оценок)">
                                    <i data-lucide="monitor" class="w-3.5 h-3.5"></i>
                                </button>
                                <button onclick="openAiCoachForLesson('${lesson.id}', '${dateISO}')" class="p-1 rounded-lg bg-neutral-950 text-zinc-400 hover:text-red-400 border border-zinc-800 transition" title="Обсудить урок с ИИ-методистом">
                                    <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
                                </button>
                                <button onclick="toggleComplete('${lesson.id}', '${dateISO}')" class="p-1 rounded-lg border transition ${isCompleted ? 'bg-amber-400 text-neutral-950 border-amber-400' : 'bg-neutral-950 text-zinc-400 border-zinc-800 hover:text-amber-400'}" title="${isCompleted ? 'Урок проведён' : 'Отметить как проведённый'}">
                                    <i data-lucide="check" class="w-3.5 h-3.5"></i>
                                </button>
                                <button onclick="openLessonModal('${lesson.id}', '${dateISO}')" class="p-1 rounded-lg bg-neutral-950 text-zinc-400 hover:text-amber-400 border border-zinc-800 transition" title="Заметка и настройки урока">
                                    <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                                </button>
                            </div>
                        </div>

                        <div class="mt-2.5 pt-2.5 border-t border-zinc-800/90">
                            ${hasAnyMaterials ? `
                                <div class="bg-neutral-950/95 border border-zinc-800 rounded-xl p-2.5 space-y-2 text-xs">
                                    <div class="flex items-center justify-between gap-1">
                                        <span class="font-bold uppercase tracking-wider text-[10px] text-amber-400 flex items-center gap-1">
                                            <i data-lucide="folder-open" class="w-3.5 h-3.5"></i>
                                            Материалы и Д/З
                                        </span>
                                        <button onclick="openMaterialsModal('${lesson.id}', '${dateISO}')" class="text-[11px] font-semibold text-amber-300 hover:text-white underline">
                                            Редактировать
                                        </button>
                                    </div>

                                    ${matData.presentations.length > 0 ? `
                                        <div class="space-y-1">
                                            ${matData.presentations.map(p => `
                                                <div class="flex items-center justify-between gap-1.5 bg-red-950/40 border border-red-500/30 rounded-lg px-2.5 py-1.5">
                                                    <span class="text-red-200 font-medium truncate flex items-center gap-1.5">
                                                        <i data-lucide="presentation" class="w-3.5 h-3.5 text-red-400 shrink-0"></i>
                                                        <span class="truncate">${escapeHtml(p.title || 'Презентация')}</span>
                                                    </span>
                                                    ${p.url ? `
                                                        <a href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer" class="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white">
                                                            Открыть
                                                        </a>
                                                    ` : ''}
                                                </div>
                                            `).join('')}
                                        </div>
                                    ` : ''}

                                    ${matData.handouts ? `
                                        <div class="bg-orange-950/35 border border-orange-500/30 rounded-lg px-2.5 py-1.5 text-orange-200">
                                            <div class="font-bold text-[10px] text-orange-400 flex items-center gap-1 mb-0.5">
                                                <i data-lucide="file-text" class="w-3.5 h-3.5"></i>
                                                Раздаточный материал:
                                            </div>
                                            <div class="whitespace-pre-line leading-relaxed break-words">${escapeHtml(matData.handouts)}</div>
                                        </div>
                                    ` : ''}

                                    ${matData.homework ? `
                                        <div class="bg-amber-950/35 border border-amber-400/30 rounded-lg px-2.5 py-1.5 text-amber-100">
                                            <div class="flex items-center justify-between gap-1 mb-0.5">
                                                <span class="font-bold text-[10px] text-amber-400 flex items-center gap-1">
                                                    <i data-lucide="home" class="w-3.5 h-3.5"></i>
                                                    Д/З:
                                                </span>
                                                <button onclick="quickCopyHomework('${dateISO}', '${lesson.id}')" class="text-[10px] text-amber-300 hover:text-white inline-flex items-center gap-0.5" title="Скопировать Д/З">
                                                    <i data-lucide="copy" class="w-3 h-3"></i>
                                                </button>
                                            </div>
                                            <div class="whitespace-pre-line leading-relaxed break-words">${escapeHtml(matData.homework)}</div>
                                        </div>
                                    ` : ''}

                                    ${matData.extra ? `
                                        <div class="text-[11px] text-zinc-400 flex items-start gap-1.5 pt-0.5">
                                            <i data-lucide="sparkles" class="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5"></i>
                                            <span class="leading-snug break-words">${escapeHtml(matData.extra)}</span>
                                        </div>
                                    ` : ''}
                                </div>
                            ` : `
                                <button onclick="openMaterialsModal('${lesson.id}', '${dateISO}')" class="w-full py-2 px-3 rounded-xl bg-neutral-950/70 hover:bg-neutral-800 border border-dashed border-zinc-700 hover:border-amber-400/50 text-zinc-400 hover:text-amber-300 text-xs font-medium flex items-center justify-center gap-1.5 transition">
                                    <i data-lucide="folder-plus" class="w-3.5 h-3.5 text-amber-400/80"></i>
                                    <span>Материалы, слайды и Д/З</span>
                                </button>
                            `}
                        </div>

                        ${(() => {
                            const dNote = getLessonNoteForDate(lesson, dateISO);
                            if (!dNote) return '';
                            return `
                                <div onclick="openLessonModal('${lesson.id}', '${dateISO}')" title="Нажмите, чтобы открыть редактор заметки" class="cursor-pointer mt-2 bg-red-950/60 hover:bg-red-950/80 border border-red-500/40 rounded-xl px-3 py-2 text-xs text-red-100 flex items-start gap-2 transition">
                                    <i data-lucide="sticky-note" class="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5"></i>
                                    <span class="whitespace-pre-line leading-relaxed break-words">${escapeHtml(dNote)}</span>
                                </div>
                            `;
                        })()}
                    </div>
                `;
            });
        }

        html += `
                </div>
            </div>
        `;
        gridHtml += html;
    });

    gridHtml += '</div>';
    container.innerHTML = gridHtml;
}

function renderShiftsView() {
    const container = document.getElementById('schedule-container');
    const filtered = getFilteredLessons();

    const rows = [
        { key: '1-5', shift: '1', number: 5, label: 'I смена • 5 урок' },
        { key: '1-6', shift: '1', number: 6, label: 'I смена • 6 урок' },
        { key: 'home', shift: 'home', number: null, label: 'Надомное обучение' },
        { key: '2-1', shift: '2', number: 1, label: 'II смена • 1 урок' },
        { key: '2-2', shift: '2', number: 2, label: 'II смена • 2 урок' },
        { key: '2-3', shift: '2', number: 3, label: 'II смена • 3 урок' },
        { key: '2-6', shift: '2', number: 6, label: 'II смена • 6 урок' }
    ];

    let tableHtml = `
        <div class="bg-neutral-900 rounded-2xl border border-zinc-800 shadow-md overflow-hidden">
            <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse min-w-[820px]">
                    <thead>
                        <tr class="bg-neutral-950 border-b border-zinc-800 text-xs font-bold uppercase tracking-wider text-zinc-400">
                            <th class="py-3.5 px-4 w-44">Смена / Урок</th>
    `;

    DAYS_CONFIG.forEach(day => {
        const dDate = getDateForDayOfWeek(state.selectedMonday, day.id);
        tableHtml += `
            <th class="py-3.5 px-3 border-l border-zinc-800">
                <div class="text-white">${day.name}</div>
                <div class="text-[11px] font-semibold text-amber-400 mt-0.5">${formatDateShort(dDate)} • ${day.subjectHint}</div>
            </th>
        `;
    });

    tableHtml += `
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-zinc-800 text-sm">
    `;

    rows.forEach(row => {
        if (state.filterShift !== 'ALL' && state.filterShift !== row.shift) {
            return;
        }

        tableHtml += `
            <tr class="hover:bg-neutral-950/60 transition">
                <td class="py-3 px-4 font-semibold text-xs ${row.shift === 'home' ? 'text-orange-400 bg-orange-950/20' : (row.shift === '1' ? 'text-amber-300 bg-amber-950/15' : 'text-red-400 bg-red-950/15')}">
                    ${row.label}
                </td>
        `;

        DAYS_CONFIG.forEach(day => {
            const dDate = getDateForDayOfWeek(state.selectedMonday, day.id);
            const cellDateISO = toInputDateValue(dDate);
            const cellLessons = filtered.filter(l => {
                if (l.day !== day.id) return false;
                if (state.onlyPendingEdumark) {
                    const js = getLessonJournalSummary(cellDateISO, l.id, l.className);
                    if (!js.hasData || isEdumarkSyncedForDate(l.id, cellDateISO)) return false;
                }
                if (row.shift === 'home') return l.shift === 'home';
                return l.shift === row.shift && Number(l.number) === row.number;
            });

            tableHtml += `<td class="py-2.5 px-2.5 border-l border-zinc-800 align-top">`;
            if (cellLessons.length === 0) {
                tableHtml += `<div class="text-center text-zinc-700 text-xs py-2">—</div>`;
            } else {
                cellLessons.forEach(lesson => {
                    const style = getClassStyle(lesson.className);
                    const ktpInfo = getLessonKtpInfo(lesson, dDate);
                    const dateISO = toInputDateValue(dDate);
                    const isComp = isLessonCompletedForDate(lesson, dateISO);
                    const jStats = getLessonJournalSummary(dateISO, lesson.id, lesson.className);
                    const needsJFill = isComp && !jStats.hasData;
                    const matData = getLessonMaterials(dateISO, lesson.id);
                    const hasAnyMaterials = hasLessonMaterialsData(matData);
                    const shiftSumKind = getAssessmentKindForKey(getJournalKey(dateISO, lesson.id), ktpInfo.ktpEntry ? ktpInfo.ktpEntry.topic : '');
                    const isShiftSum = shiftSumKind === 'SOR' || shiftSumKind === 'SOCH';
                    tableHtml += `
                        <div class="rounded-xl border ${style.border} ${style.bg} border-l-4 ${style.accent} p-2.5 mb-1.5 last:mb-0 hover:shadow-md transition ${isComp ? 'opacity-55' : ''}">
                            <div class="flex items-center justify-between gap-1 mb-1">
                                <span class="text-xs font-bold px-2 py-0.5 rounded-md ${style.badgeBg} ${style.badgeText}">${escapeHtml(lesson.className)}</span>
                                <span class="text-xs font-bold text-white tabular-nums">${lesson.start}–${lesson.end}</span>
                            </div>
                            <div class="text-[11px] font-semibold text-zinc-300 flex items-center justify-between gap-1">
                                <span>${escapeHtml(ktpInfo.subjectName)}</span>
                                ${isShiftSum ? `<span class="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded ${shiftSumKind === 'SOCH' ? 'bg-red-600 text-white' : 'bg-amber-500 text-neutral-950'}">${shiftSumKind === 'SOCH' ? 'СОЧ' : 'СОР'}</span>` : ''}
                            </div>
                            ${ktpInfo.ktpEntry ? `
                                <div class="text-[11px] text-zinc-200 bg-neutral-950/90 rounded-md p-1.5 mt-1 border ${isShiftSum ? 'border-red-500/40' : 'border-zinc-800'} leading-snug">
                                    <span class="font-bold text-amber-400">№${ktpInfo.ktpEntry.num}:</span> ${escapeHtml(ktpInfo.ktpEntry.topic)}
                                </div>
                            ` : ''}
                            ${matData.homework ? `
                                <div class="text-[10px] text-amber-200 bg-amber-950/35 border border-amber-400/25 rounded-md px-1.5 py-1 mt-1 line-clamp-1">
                                    <span class="font-bold text-amber-400">Д/З:</span> ${escapeHtml(matData.homework)}
                                </div>
                            ` : ''}
                            ${(() => { const dn = getLessonNoteForDate(lesson, dateISO); return dn ? `<div class="text-[11px] text-red-300 mt-1 font-medium">📝 ${escapeHtml(dn)}</div>` : ''; })()}
                            <div class="mt-2 pt-1.5 border-t border-zinc-800 flex items-center justify-between gap-1">
                                <div class="flex items-center gap-1">
                                    <button onclick="openJournalModal('${lesson.id}', '${dateISO}')" class="px-2 py-0.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 transition ${jStats.hasData ? 'bg-amber-400 text-neutral-950' : 'bg-neutral-950 text-amber-300 border border-amber-400/35 hover:bg-amber-400 hover:text-neutral-950'}">
                                        <i data-lucide="clipboard-check" class="w-3 h-3"></i>
                                        <span>Журнал${jStats.gradedCount ? ` (${jStats.gradedCount})` : ''}</span>${needsJFill ? '<span class="w-1.5 h-1.5 rounded-full bg-orange-400"></span>' : ''}
                                    </button>
                                    <button onclick="openMaterialsModal('${lesson.id}', '${dateISO}')" class="px-2 py-0.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 transition ${hasAnyMaterials ? 'bg-red-600 text-white' : 'bg-neutral-950 text-zinc-300 border border-zinc-700 hover:border-amber-400/40 hover:text-amber-300'}" title="Материалы, презентации и Д/З">
                                        <i data-lucide="folder-open" class="w-3 h-3"></i>
                                        <span>Мат.</span>
                                    </button>
                                </div>
                                <div class="flex items-center gap-0.5">
                                    <button onclick="openBoardMode('${lesson.id}', '${dateISO}')" class="p-1 rounded-md text-zinc-400 hover:text-emerald-400 hover:bg-neutral-800 transition" title="На экран / Проектор">
                                        <i data-lucide="monitor" class="w-3 h-3"></i>
                                    </button>
                                    <button onclick="openLessonModal('${lesson.id}', '${dateISO}')" class="p-1 rounded-md text-zinc-400 hover:text-amber-400 hover:bg-neutral-800 transition" title="Редактировать урок">
                                        <i data-lucide="pencil" class="w-3 h-3"></i>
                                    </button>
                                </div>
                            </div>
                        </div>
                    `;
                });
            }
            tableHtml += `</td>`;
        });

        tableHtml += `</tr>`;
    });

    tableHtml += `
                    </tbody>
                </table>
            </div>
        </div>
    `;
    container.innerHTML = tableHtml;
}

// ==========================================
// 7. ЖИВЫЕ ЧАСЫ И СТАТУС УРОКА
// ==========================================
function updateLiveClockAndStatus() {
    const now = new Date();
    const daysRu = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
    const monthsRu = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

    const dateLabelEl = document.getElementById('live-date-label');
    const clockEl = document.getElementById('live-clock');
    if (dateLabelEl) {
        dateLabelEl.textContent = `${daysRu[now.getDay()]}, ${now.getDate()} ${monthsRu[now.getMonth()]} ${now.getFullYear()} г.`;
    }
    if (clockEl) {
        clockEl.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    }

    const statusTitle = document.getElementById('status-title');
    const statusDesc = document.getElementById('status-desc');
    const statusTimer = document.getElementById('status-timer');
    const statusIndicator = document.getElementById('status-indicator');
    const pWrapReset = document.getElementById('lesson-progress-wrap');
    if (pWrapReset) pWrapReset.classList.add('hidden');
    if (!statusTitle || !statusDesc || !statusTimer || !statusIndicator) return;

    const jsDay = now.getDay();
    if (jsDay === 0 || jsDay === 6) {
        statusIndicator.className = 'w-2.5 h-2.5 rounded-full bg-zinc-500 shrink-0';
        statusTitle.textContent = 'Выходной день';
        statusDesc.textContent = 'Суббота и воскресенье — уроков по расписанию нет';
        statusTimer.innerHTML = '<span class="text-xs text-zinc-500 block">Отдых</span><span class="text-sm font-bold text-zinc-400">Пн–Пт</span>';
        return;
    }

    const currentTotalSecs = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const todayLessons = state.lessons
        .filter(l => Number(l.day) === jsDay)
        .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

    if (todayLessons.length === 0) {
        statusIndicator.className = 'w-2.5 h-2.5 rounded-full bg-zinc-500 shrink-0';
        statusTitle.textContent = 'Свободный день';
        statusDesc.textContent = 'На сегодня уроков не запланировано';
        statusTimer.innerHTML = '<span class="text-xs text-zinc-500 block">Статус</span><span class="text-sm font-bold text-zinc-400">—</span>';
        return;
    }

    for (const lesson of todayLessons) {
        const startSecs = timeToMinutes(lesson.start) * 60;
        const endSecs = timeToMinutes(lesson.end) * 60;
        if (currentTotalSecs >= startSecs && currentTotalSecs < endSecs) {
            const leftSecs = endSecs - currentTotalSecs;
            const mm = Math.floor(leftSecs / 60);
            const ss = leftSecs % 60;
            const ktpInfo = getLessonKtpInfo(lesson, now);
            statusIndicator.className = 'w-2.5 h-2.5 rounded-full bg-red-500 pulse-ring shrink-0';
            statusTitle.textContent = `Сейчас идёт • ${lesson.className}`;
            statusDesc.textContent = `${ktpInfo.subjectName} (${lesson.start}–${lesson.end})`;
            statusTimer.innerHTML = `<span class="text-xs text-zinc-400 block">До звонка</span><span class="text-sm sm:text-base font-bold text-red-400 tabular-nums">${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}</span>`;
            const totalSecs = Math.max(1, endSecs - startSecs);
            const pct = Math.min(100, Math.max(0, Math.round(((currentTotalSecs - startSecs) / totalSecs) * 100)));
            const pWrap = document.getElementById('lesson-progress-wrap');
            const pBar = document.getElementById('lesson-progress-bar');
            if (pWrap && pBar) {
                pWrap.classList.remove('hidden');
                pBar.style.width = `${pct}%`;
            }
            if (state.bellEnabled && leftSecs <= 300 && leftSecs > 290) {
                const bellKey = `${toInputDateValue(now)}_${lesson.id}`;
                if (window._lastBellKey !== bellKey) {
                    window._lastBellKey = bellKey;
                    playSoftChime();
                    showToast(`🔔 До звонка осталось 5 минут (${lesson.className})`);
                }
            }
            return;
        }
    }

    for (const lesson of todayLessons) {
        const startSecs = timeToMinutes(lesson.start) * 60;
        if (currentTotalSecs < startSecs) {
            const waitSecs = startSecs - currentTotalSecs;
            const hh = Math.floor(waitSecs / 3600);
            const mm = Math.floor((waitSecs % 3600) / 60);
            const ss = waitSecs % 60;
            const ktpInfo = getLessonKtpInfo(lesson, now);
            statusIndicator.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0';
            statusTitle.textContent = `Следующий урок • ${lesson.className}`;
            statusDesc.textContent = `${ktpInfo.subjectName} в ${lesson.start}`;
            const timerText = hh > 0 ? `${hh}ч ${String(mm).padStart(2, '0')}м` : `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
            statusTimer.innerHTML = `<span class="text-xs text-zinc-400 block">До начала</span><span class="text-sm sm:text-base font-bold text-amber-400 tabular-nums">${timerText}</span>`;
            return;
        }
    }

    statusIndicator.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0';
    statusTitle.textContent = 'Уроки завершены';
    statusDesc.textContent = `Все занятия на сегодня (${todayLessons.length} ур.) окончены`;
    statusTimer.innerHTML = '<span class="text-xs text-zinc-500 block">Готово</span><span class="text-sm font-bold text-amber-400">100%</span>';
}

// ==========================================
// 8. УПРАВЛЕНИЕ НАВИГАЦИЕЙ, ФИЛЬТРАМИ И МЕНЮ
// ==========================================
function shiftSelectedWeek(deltaWeeks) {
    const d = new Date(state.selectedMonday.getFullYear(), state.selectedMonday.getMonth(), state.selectedMonday.getDate());
    d.setDate(d.getDate() + deltaWeeks * 7);
    state.selectedMonday = d;
    renderAll();
}

function goToCurrentWeek() {
    state.selectedMonday = getMondayOfWeek(new Date());
    renderAll();
}

function jumpToDate(dateStr) {
    if (!dateStr) return;
    const [yyyy, mm, dd] = dateStr.split('-').map(Number);
    if (!yyyy || !mm || !dd) return;
    state.selectedMonday = getMondayOfWeek(new Date(yyyy, mm - 1, dd));
    renderAll();
}

function setViewMode(mode) {
    state.viewMode = mode;
    const daysBtn = document.getElementById('view-days-btn');
    const shiftsBtn = document.getElementById('view-shifts-btn');
    if (mode === 'days') {
        daysBtn.className = 'px-3.5 py-1.5 rounded-lg text-sm font-bold transition flex items-center gap-1.5 bg-amber-400 text-neutral-950 shadow-sm';
        shiftsBtn.className = 'px-3.5 py-1.5 rounded-lg text-sm font-medium transition flex items-center gap-1.5 text-zinc-400 hover:text-white';
    } else {
        shiftsBtn.className = 'px-3.5 py-1.5 rounded-lg text-sm font-bold transition flex items-center gap-1.5 bg-amber-400 text-neutral-950 shadow-sm';
        daysBtn.className = 'px-3.5 py-1.5 rounded-lg text-sm font-medium transition flex items-center gap-1.5 text-zinc-400 hover:text-white';
    }
    renderAll();
}

function toggleShowGaps(checked) {
    state.showGaps = checked;
    saveState();
    renderAll();
}

function setFilterClass(cls) {
    state.filterClass = cls;
    document.querySelectorAll('.filter-class-btn').forEach(btn => {
        const val = btn.getAttribute('data-class-filter');
        if (val === cls) {
            btn.className = 'filter-class-btn px-2.5 py-1 rounded-lg text-xs font-bold transition bg-amber-400 text-neutral-950 shadow-sm';
        } else {
            const colorMap = { '5В': 'text-orange-400', '7Б': 'text-red-400', '6В': 'text-amber-300', '6Г': 'text-yellow-400', 'ALL': 'text-zinc-400' };
            btn.className = `filter-class-btn px-2.5 py-1 rounded-lg text-xs font-semibold transition ${colorMap[val] || 'text-zinc-400'} hover:bg-neutral-800`;
        }
    });
    renderAll();
}

function setFilterShift(shift) {
    state.filterShift = shift;
    document.querySelectorAll('.filter-shift-btn').forEach(btn => {
        const val = btn.getAttribute('data-shift-filter');
        const extra = val === 'home' ? ' inline-flex items-center gap-1' : '';
        if (val === shift) {
            btn.className = `filter-shift-btn px-2.5 py-1 rounded-lg text-xs font-bold transition bg-amber-400 text-neutral-950 shadow-sm${extra}`;
        } else {
            const color = val === 'home' ? 'text-orange-400' : 'text-zinc-400';
            btn.className = `filter-shift-btn px-2.5 py-1 rounded-lg text-xs font-semibold transition ${color} hover:bg-neutral-800${extra}`;
        }
    });
    renderAll();
}

function toggleActionMenu() {
    const menu = document.getElementById('action-menu');
    menu.classList.toggle('hidden');
}

function showToast(message) {
    const toast = document.getElementById('toast');
    const msgEl = document.getElementById('toast-message');
    if (!toast || !msgEl) return;
    msgEl.textContent = message;
    toast.classList.remove('translate-y-20', 'opacity-0');
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => {
        toast.classList.add('translate-y-20', 'opacity-0');
    }, 2600);
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeJsArg(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/"/g, '&quot;')
        .replace(/\r?\n/g, ' ');
}
// ==========================================
// 9. МОДАЛЬНОЕ ОКНО: РЕДАКТИРОВАНИЕ / ДОБАВЛЕНИЕ УРОКА
// ==========================================
function openLessonModal(lessonId = null, dateISO = null) {
    const modal = document.getElementById('lesson-modal');
    const titleEl = document.getElementById('modal-title');
    const deleteBtn = document.getElementById('delete-lesson-btn');
    const ktpPreview = document.getElementById('modal-ktp-preview');

    if (lessonId) {
        const lesson = state.lessons.find(l => l.id === lessonId);
        if (!lesson) return;
        titleEl.textContent = 'Редактировать урок';
        document.getElementById('lesson-id').value = lesson.id;
        document.getElementById('lesson-day').value = String(lesson.day);
        document.getElementById('lesson-class').value = lesson.className;
        document.getElementById('lesson-shift').value = lesson.shift;
        document.getElementById('lesson-number').value = lesson.number || '';
        document.getElementById('lesson-subject').value = lesson.subject || '';
        document.getElementById('lesson-start').value = lesson.start;
        document.getElementById('lesson-end').value = lesson.end;
        const resolvedDateISO = dateISO || toInputDateValue(getDateForDayOfWeek(state.selectedMonday, lesson.day));
        document.getElementById('lesson-date-iso').value = resolvedDateISO;
        const dateKey = getMaterialsKey(resolvedDateISO, lesson.id);
        const hasDateNote = Boolean(state.lessonNotesByDate[dateKey]);
        document.getElementById('lesson-note').value = hasDateNote ? state.lessonNotesByDate[dateKey] : (lesson.note || '');
        document.getElementById('lesson-note-repeat').checked = !hasDateNote && Boolean(lesson.note);
        document.getElementById('lesson-completed').checked = isLessonCompletedForDate(lesson, resolvedDateISO);
        deleteBtn.classList.remove('hidden');
        deleteBtn.classList.add('inline-flex');

        const dayDate = getDateForDayOfWeek(state.selectedMonday, lesson.day);
        const ktpInfo = getLessonKtpInfo(lesson, dayDate);
        if (ktpInfo.ktpEntry) {
            ktpPreview.classList.remove('hidden');
            document.getElementById('modal-ktp-subject').textContent = `${ktpInfo.subjectName} • Урок №${ktpInfo.ktpEntry.num}`;
            document.getElementById('modal-ktp-date').textContent = ktpInfo.ktpEntry.date;
            document.getElementById('modal-ktp-topic').textContent = ktpInfo.ktpEntry.topic;
        } else {
            ktpPreview.classList.add('hidden');
        }
    } else {
        titleEl.textContent = 'Добавить новый урок';
        document.getElementById('lesson-id').value = '';
        document.getElementById('lesson-day').value = '1';
        document.getElementById('lesson-class').value = '7Б';
        document.getElementById('lesson-shift').value = '1';
        document.getElementById('lesson-number').value = '1';
        document.getElementById('lesson-subject').value = '';
        document.getElementById('lesson-start').value = '08:00';
        document.getElementById('lesson-end').value = '08:40';
        document.getElementById('lesson-date-iso').value = '';
        document.getElementById('lesson-note-repeat').checked = false;
        document.getElementById('lesson-note').value = '';
        document.getElementById('lesson-completed').checked = false;
        deleteBtn.classList.add('hidden');
        deleteBtn.classList.remove('inline-flex');
        ktpPreview.classList.add('hidden');
    }

    handleShiftFieldChange();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeLessonModal() {
    const modal = document.getElementById('lesson-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function handleShiftFieldChange() {
    const shift = document.getElementById('lesson-shift').value;
    const numWrapper = document.getElementById('lesson-number-wrapper');
    if (shift === 'home') {
        numWrapper.classList.add('opacity-40', 'pointer-events-none');
    } else {
        numWrapper.classList.remove('opacity-40', 'pointer-events-none');
    }
}

function autoFillEndTime() {
    const startVal = document.getElementById('lesson-start').value;
    if (!startVal) return;
    const endMins = timeToMinutes(startVal) + 40;
    document.getElementById('lesson-end').value = minutesToTime(endMins);
}

function saveLessonForm(e) {
    e.preventDefault();
    const id = document.getElementById('lesson-id').value;
    const day = Number(document.getElementById('lesson-day').value);
    const className = document.getElementById('lesson-class').value.trim().toUpperCase();
    const shift = document.getElementById('lesson-shift').value;
    const number = shift === 'home' ? null : (Number(document.getElementById('lesson-number').value) || 1);
    const subject = document.getElementById('lesson-subject').value.trim();
    const start = document.getElementById('lesson-start').value;
    let end = document.getElementById('lesson-end').value;
    if (!end && start) {
        end = minutesToTime(timeToMinutes(start) + 40);
    }
    const note = document.getElementById('lesson-note').value.trim();
    const repeatNote = document.getElementById('lesson-note-repeat')?.checked;
    const dateISOForNote = document.getElementById('lesson-date-iso')?.value || toInputDateValue(getDateForDayOfWeek(state.selectedMonday, day));
    const completed = document.getElementById('lesson-completed').checked;

    if (id) {
        const idx = state.lessons.findIndex(l => l.id === id);
        if (idx !== -1) {
            const noteKey = getMaterialsKey(dateISOForNote, id);
            let recurringNote = state.lessons[idx].note || '';
            if (repeatNote) {
                recurringNote = note;
                delete state.lessonNotesByDate[noteKey];
            } else {
                recurringNote = '';
                if (note) state.lessonNotesByDate[noteKey] = note;
                else delete state.lessonNotesByDate[noteKey];
            }
            setLessonCompletedForDate(id, dateISOForNote, completed);
            state.lessons[idx] = { ...state.lessons[idx], day, className, shift, number, subject, start, end, note: recurringNote, completed: false };
        }
        showToast('Урок обновлён');
    } else {
        const newId = `custom-${Date.now()}`;
        const newLesson = {
            id: newId,
            day,
            shift,
            number,
            start,
            end,
            className,
            subject,
            note: repeatNote ? note : '',
            completed: false
        };
        const dupExists = state.lessons.some(l => Number(l.day) === day && l.start === start && (l.className || '').toUpperCase() === className);
        if (dupExists) {
            showToast('Такой урок в это время уже есть в расписании');
        } else {
            state.lessons.push(newLesson);
            if (!repeatNote && note) {
                state.lessonNotesByDate[getMaterialsKey(dateISOForNote, newId)] = note;
            }
            if (completed) {
                setLessonCompletedForDate(newId, dateISOForNote, true);
            }
            showToast('Новый урок добавлен');
        }
    }

    if (className && !state.rosters[className]) {
        state.rosters[className] = [];
    }

    saveState();
    closeLessonModal();
    renderAll();
}

function deleteCurrentLesson() {
    const id = document.getElementById('lesson-id').value;
    if (!id) return;
    state.lessons = state.lessons.filter(l => l.id !== id);
    saveState();
    closeLessonModal();
    renderAll();
    showToast('Урок удалён');
}

function isLessonCompletedForDate(lesson, dateISO) {
    if (!lesson) return false;
    const key = getMaterialsKey(dateISO, lesson.id);
    return Boolean(state.completedByDate && state.completedByDate[key]);
}

function setLessonCompletedForDate(lessonId, dateISO, isDone) {
    if (!state.completedByDate) state.completedByDate = {};
    const key = getMaterialsKey(dateISO, lessonId);
    if (isDone) state.completedByDate[key] = true;
    else delete state.completedByDate[key];
}

function toggleComplete(lessonId, dateISO = null) {
    const lesson = state.lessons.find(l => l.id === lessonId);
    if (!lesson) return;
    const dISO = dateISO || toInputDateValue(getDateForDayOfWeek(state.selectedMonday, lesson.day));
    const nextState = !isLessonCompletedForDate(lesson, dISO);
    setLessonCompletedForDate(lessonId, dISO, nextState);
    lesson.completed = false;
    saveState();
    renderAll();
    if (nextState) {
        showToast('Урок отмечен как проведённый');
    } else {
        showToast('Отметка снята');
    }
}

function clearCompletedMarks() {
    const mon = state.selectedMonday;
    let cleared = 0;
    DAYS_CONFIG.forEach(day => {
        const dISO = toInputDateValue(getDateForDayOfWeek(mon, day.id));
        state.lessons.forEach(l => {
            const key = getMaterialsKey(dISO, l.id);
            if (state.completedByDate && state.completedByDate[key]) {
                delete state.completedByDate[key];
                cleared++;
            }
            l.completed = false;
        });
    });
    if (cleared === 0) state.completedByDate = {};
    saveState();
    renderAll();
    showToast('Отметки о проведении на этой неделе сняты');
}

// ==========================================
// 11. МАТЕРИАЛЫ К УРОКУ (СЛАЙДЫ, РАЗДАТКА, Д/З)
// ==========================================
function getMaterialsKey(dateISO, lessonId) {
    return `${dateISO}__${lessonId}`;
}

function getLessonMaterials(dateISO, lessonId) {
    const key = getMaterialsKey(dateISO, lessonId);
    const raw = state.lessonMaterials[key];
    if (!raw) {
        return { homework: '', presentations: [], handouts: '', goals: '', extra: '' };
    }
    return {
        homework: raw.homework || '',
        presentations: Array.isArray(raw.presentations) ? raw.presentations : [],
        handouts: raw.handouts || '',
        goals: raw.goals || '',
        extra: raw.extra || ''
    };
}

function hasLessonMaterialsData(mat) {
    if (!mat) return false;
    return Boolean(
        (mat.homework && mat.homework.trim()) ||
        (mat.handouts && mat.handouts.trim()) ||
        (mat.goals && mat.goals.trim()) ||
        (mat.extra && mat.extra.trim()) ||
        (Array.isArray(mat.presentations) && mat.presentations.some(p => (p.title && p.title.trim()) || (p.url && p.url.trim())))
    );
}

function openMaterialsModal(lessonId, dateISO) {
    const lesson = state.lessons.find(l => l.id === lessonId);
    if (!lesson) return;
    const [yyyy, mm, dd] = dateISO.split('-').map(Number);
    const dateObj = new Date(yyyy, mm - 1, dd);
    const ktpInfo = getLessonKtpInfo(lesson, dateObj);

    state.activeMaterialsContext = {
        lessonId,
        dateISO,
        dateDisplay: formatDateDDMMYYYY(dateObj),
        className: lesson.className,
        subjectName: ktpInfo.subjectName,
        ktpTopic: ktpInfo.ktpEntry ? `Урок №${ktpInfo.ktpEntry.num}: ${ktpInfo.ktpEntry.topic}` : ktpInfo.subjectName
    };

    document.getElementById('materials-modal-title').textContent = `Материалы: ${ktpInfo.subjectName}`;
    document.getElementById('materials-class-badge').textContent = lesson.className;
    document.getElementById('materials-date-badge').textContent = formatDateDDMMYYYY(dateObj);
    document.getElementById('materials-ktp-subtitle').textContent = state.activeMaterialsContext.ktpTopic;

    const mat = getLessonMaterials(dateISO, lessonId);
    document.getElementById('mat-homework').value = mat.homework;
    document.getElementById('mat-handouts').value = mat.handouts;
    const goalsEl = document.getElementById('mat-goals');
    if (goalsEl) goalsEl.value = mat.goals || '';
    document.getElementById('mat-extra').value = mat.extra;

    const presContainer = document.getElementById('mat-presentations-list');
    presContainer.innerHTML = '';
    if (mat.presentations.length > 0) {
        mat.presentations.forEach(p => addPresentationLinkRow(p.title, p.url));
    } else {
        addPresentationLinkRow('', '');
    }

    const parallelBtn = document.getElementById('mat-copy-parallel-btn');
    const parallelLabel = document.getElementById('mat-copy-parallel-label');
    const parallelTarget = findParallelLesson(lesson);
    if (parallelBtn && parallelLabel) {
        if (parallelTarget) {
            parallelBtn.classList.remove('hidden');
            parallelLabel.textContent = `Скопировать в ${parallelTarget.className}`;
        } else {
            parallelBtn.classList.add('hidden');
        }
    }

    const modal = document.getElementById('materials-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons();
}

function closeMaterialsModal() {
    const modal = document.getElementById('materials-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function addPresentationLinkRow(title = '', url = '') {
    const container = document.getElementById('mat-presentations-list');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'pres-link-row flex flex-col sm:flex-row gap-2 items-stretch sm:items-center';
    row.innerHTML = `
        <input type="text" class="pres-title-input flex-1 rounded-xl border border-zinc-700 bg-neutral-900 text-zinc-100 px-3 py-2 text-xs focus:ring-2 focus:ring-amber-400 outline-none" placeholder="Название слайдов / теста" value="${escapeHtml(title)}">
        <input type="url" class="pres-url-input flex-1 rounded-xl border border-zinc-700 bg-neutral-900 text-zinc-100 px-3 py-2 text-xs focus:ring-2 focus:ring-amber-400 outline-none" placeholder="https://..." value="${escapeHtml(url)}">
        <button type="button" onclick="this.parentElement.remove()" class="p-2 rounded-xl bg-neutral-900 hover:bg-red-950/60 text-zinc-400 hover:text-red-400 border border-zinc-800 transition self-end sm:self-auto" title="Удалить строку">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        </button>
    `;
    container.appendChild(row);
    if (window.lucide) lucide.createIcons();
}

function saveMaterialsForm(e) {
    e.preventDefault();
    const ctx = state.activeMaterialsContext;
    if (!ctx) return;

    const homework = document.getElementById('mat-homework').value.trim();
    const handouts = document.getElementById('mat-handouts').value.trim();
    const goals = (document.getElementById('mat-goals')?.value || '').trim();
    const extra = document.getElementById('mat-extra').value.trim();

    const presentations = [];
    document.querySelectorAll('#mat-presentations-list .pres-link-row').forEach(row => {
        const title = row.querySelector('.pres-title-input')?.value.trim() || '';
        const url = row.querySelector('.pres-url-input')?.value.trim() || '';
        if (title || url) {
            presentations.push({ title, url });
        }
    });

    const key = getMaterialsKey(ctx.dateISO, ctx.lessonId);
    state.lessonMaterials[key] = { homework, presentations, handouts, goals, extra };
    saveState();
    closeMaterialsModal();
    renderAll();
    showToast('Материалы и Д/З сохранены');
}

function clearCurrentLessonMaterials() {
    const ctx = state.activeMaterialsContext;
    if (!ctx) return;
    const key = getMaterialsKey(ctx.dateISO, ctx.lessonId);
    delete state.lessonMaterials[key];
    saveState();
    closeMaterialsModal();
    renderAll();
    showToast('Материалы очищены');
}

function copyTextSafe(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
    } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
    }
}

function copyHomeworkToClipboard() {
    const hw = document.getElementById('mat-homework')?.value.trim();
    const ctx = state.activeMaterialsContext;
    if (!hw) {
        showToast('Поле Д/З пустое');
        return;
    }
    const formatted = ctx
        ? `📚 Д/З (${ctx.className}, ${ctx.subjectName} на ${ctx.dateDisplay}):\n${hw}`
        : hw;
    copyTextSafe(formatted);
    showToast('Д/З скопировано для отправки в чат');
}

function quickCopyHomework(dateISO, lessonId) {
    const mat = getLessonMaterials(dateISO, lessonId);
    const lesson = state.lessons.find(l => l.id === lessonId);
    if (!mat.homework) return;
    const [yyyy, mm, dd] = dateISO.split('-').map(Number);
    const dateStr = formatDateDDMMYYYY(new Date(yyyy, mm - 1, dd));
    const formatted = lesson
        ? `📚 Д/З (${lesson.className}, ${dateStr}):\n${mat.homework}`
        : mat.homework;
    copyTextSafe(formatted);
    showToast('Д/З скопировано в буфер обмена');
}

// ==========================================
// 14. ЗАКРЫТИЕ ВЫПАДАЮЩЕГО МЕНЮ
// ==========================================
document.addEventListener('click', (e) => {
    const menu = document.getElementById('action-menu');
    const btn = document.getElementById('action-menu-btn');
    if (menu && !menu.classList.contains('hidden') && !menu.contains(e.target) && btn && !btn.contains(e.target)) {
        menu.classList.add('hidden');
    }
});

// ==========================================
// 18.5. ДОПОЛНИТЕЛЬНЫЕ УЛУЧШЕНИЯ (ЗАМЕТКИ ПО ДАТАМ, ПАРАЛЛЕЛЬ, ЗВОНОК, ЖУРНАЛ, ИИ)
// ==========================================
function getLessonNoteForDate(lesson, dateISO) {
    const key = getMaterialsKey(dateISO, lesson.id);
    if (state.lessonNotesByDate && state.lessonNotesByDate[key]) {
        return state.lessonNotesByDate[key];
    }
    return lesson.note || '';
}

function findParallelLesson(lesson) {
    if (!lesson || !lesson.className) return null;
    const gradeMatch = lesson.className.match(/^(\d+)/);
    if (!gradeMatch) return null;
    const gradeNum = gradeMatch[1];
    return state.lessons.find(l =>
        l.id !== lesson.id &&
        Number(l.day) === Number(lesson.day) &&
        l.className.startsWith(gradeNum) &&
        l.className !== lesson.className
    ) || null;
}

function copyMaterialsToParallel() {
    const ctx = state.activeMaterialsContext;
    if (!ctx) return;
    const curLesson = state.lessons.find(l => l.id === ctx.lessonId);
    const target = findParallelLesson(curLesson);
    if (!target) {
        showToast('Параллельный класс в этот день не найден');
        return;
    }
    const homework = document.getElementById('mat-homework').value.trim();
    const handouts = document.getElementById('mat-handouts').value.trim();
    const extra = document.getElementById('mat-extra').value.trim();
    const presentations = [];
    document.querySelectorAll('#mat-presentations-list .pres-link-row').forEach(row => {
        const title = row.querySelector('.pres-title-input')?.value.trim() || '';
        const url = row.querySelector('.pres-url-input')?.value.trim() || '';
        if (title || url) presentations.push({ title, url });
    });
    const goals = (document.getElementById('mat-goals')?.value || '').trim();
    const targetKey = getMaterialsKey(ctx.dateISO, target.id);
    state.lessonMaterials[targetKey] = { homework, presentations, handouts, goals, extra };
    saveState();
    renderAll();
    showToast(`Материалы и Д/З скопированы в ${target.className}`);
}

function playSoftChime() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        [523.25, 659.25].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.18);
            gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + idx * 0.18 + 0.04);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.18 + 0.45);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(ctx.currentTime + idx * 0.18);
            osc.stop(ctx.currentTime + idx * 0.18 + 0.5);
        });
    } catch (_) {}
}

function updateBellIcon() {
    const btn = document.getElementById('lesson-bell-toggle');
    if (!btn) return;
    if (state.bellEnabled) {
        btn.className = 'p-1.5 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-300 transition';
        btn.innerHTML = '<i data-lucide="bell" class="w-3.5 h-3.5"></i>';
        btn.title = 'Сигнал за 5 мин до звонка: ВКЛ';
    } else {
        btn.className = 'p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-zinc-800 text-zinc-400 hover:text-amber-300 transition';
        btn.innerHTML = '<i data-lucide="bell-off" class="w-3.5 h-3.5"></i>';
        btn.title = 'Сигнал за 5 мин до звонка: ВЫКЛ';
    }
    if (window.lucide) lucide.createIcons();
}

function toggleLessonBell() {
    state.bellEnabled = !state.bellEnabled;
    saveState();
    updateBellIcon();
    if (state.bellEnabled) {
        playSoftChime();
        showToast('Сигнал за 5 минут до звонка включён');
    } else {
        showToast('Сигнал выключен');
    }
}

// ==========================================
// 18.7. РЕЖИМ «ТОЛЬКО СЕГОДНЯ», КОНТЕКСТ ЖУРНАЛА И КСП ДЛЯ ИИ
// ==========================================
function toggleOnlyToday() {
    state.onlyToday = !state.onlyToday;
    if (state.onlyToday) {
        state.viewMode = 'days';
        state.selectedMonday = getMondayOfWeek(new Date());
        const daysBtn = document.getElementById('view-days-btn');
        const shiftsBtn = document.getElementById('view-shifts-btn');
        if (daysBtn) daysBtn.className = 'px-3.5 py-1.5 rounded-lg text-sm font-bold transition flex items-center gap-1.5 bg-amber-400 text-neutral-950 shadow-sm';
        if (shiftsBtn) shiftsBtn.className = 'px-3.5 py-1.5 rounded-lg text-sm font-medium transition flex items-center gap-1.5 text-zinc-400 hover:text-white';
    }
    updateOnlyTodayBtnUI();
    renderAll();
}

function updateOnlyTodayBtnUI() {
    const btn = document.getElementById('only-today-btn');
    if (!btn) return;
    if (state.onlyToday) {
        btn.className = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-400 bg-amber-400 text-neutral-950 text-sm font-bold shadow-sm transition';
    } else {
        btn.className = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-800 bg-neutral-950 hover:bg-neutral-800 text-zinc-300 text-sm font-semibold transition';
    }
}

function applyLessonTemplate(tplKey) {
    const tpl = LESSON_TEMPLATES[tplKey];
    if (!tpl) return;
    const gEl = document.getElementById('mat-goals');
    const hEl = document.getElementById('mat-handouts');
    const eEl = document.getElementById('mat-extra');
    if (gEl && !gEl.value.trim()) gEl.value = tpl.goals;
    else if (gEl) gEl.value = gEl.value.trim() + '\n\n' + tpl.goals;
    if (hEl && !hEl.value.trim()) hEl.value = tpl.handouts;
    else if (hEl) hEl.value = hEl.value.trim() + '\n\n' + tpl.handouts;
    if (eEl && !eEl.value.trim()) eEl.value = tpl.extra;
    showToast('Шаблон урока подставлен — можно редактировать');
}

function renderTomorrowChecklist() {
    const box = document.getElementById('tomorrow-prep-bar');
    if (!box) return;
    const now = new Date();
    const nextDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    while (nextDate.getDay() === 0 || nextDate.getDay() === 6) {
        nextDate.setDate(nextDate.getDate() + 1);
    }
    const nextDayId = nextDate.getDay();
    const nextDateISO = toInputDateValue(nextDate);
    const dayName = DAYS_CONFIG.find(d => d.id === nextDayId)?.name || 'Следующий день';

    const lessons = state.lessons
        .filter(l => Number(l.day) === nextDayId)
        .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

    if (lessons.length === 0) {
        box.innerHTML = '';
        return;
    }

    let readyCnt = 0;
    const pillsHtml = lessons.map(l => {
        const mat = getLessonMaterials(nextDateISO, l.id);
        const ktp = getLessonKtpInfo(l, nextDate);
        const hasPres = Array.isArray(mat.presentations) && mat.presentations.some(p => (p.title || p.url || '').trim());
        const hasHand = Boolean((mat.handouts || '').trim());
        const hasHw = Boolean((mat.homework || '').trim());
        const isReady = hasPres || hasHand || hasHw;
        if (isReady) readyCnt++;
        return `
            <button type="button" onclick="openMaterialsModal('${l.id}', '${nextDateISO}')" class="text-left px-3 py-2 rounded-xl border ${isReady ? 'border-emerald-500/35 bg-emerald-950/20 hover:bg-emerald-950/40' : 'border-zinc-800 bg-neutral-950 hover:border-amber-400/45'} transition flex items-center justify-between gap-2.5 min-w-[200px]">
                <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                        <span class="text-xs font-extrabold text-amber-300">${escapeHtml(l.className)}</span>
                        <span class="text-[11px] text-zinc-400 tabular-nums">${l.start}</span>
                        <span class="text-[10px] text-zinc-500 truncate">${escapeHtml(ktp.subjectName)}</span>
                    </div>
                    <div class="flex items-center gap-1 mt-1 text-[10px]">
                        <span class="px-1.5 py-0.5 rounded ${hasPres ? 'bg-emerald-500/20 text-emerald-300 font-bold' : 'bg-neutral-900 text-zinc-600'}">Слайды</span>
                        <span class="px-1.5 py-0.5 rounded ${hasHand ? 'bg-emerald-500/20 text-emerald-300 font-bold' : 'bg-neutral-900 text-zinc-600'}">Раздатка</span>
                        <span class="px-1.5 py-0.5 rounded ${hasHw ? 'bg-emerald-500/20 text-emerald-300 font-bold' : 'bg-neutral-900 text-zinc-600'}">Д/З</span>
                    </div>
                </div>
                <span class="text-xs font-bold ${isReady ? 'text-emerald-400' : 'text-zinc-600'}">${isReady ? '✓' : '+'}</span>
            </button>
        `;
    }).join('');

    box.innerHTML = `
        <div class="bg-neutral-900 border border-zinc-800 rounded-2xl px-4 py-3 flex flex-col gap-2.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="flex items-center gap-2 text-xs">
                    <span class="font-bold text-amber-400">📋 Подготовка на ${dayName.toLowerCase()} (${formatDateShort(nextDate)}):</span>
                    <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${readyCnt === lessons.length ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-400/15 text-amber-300'}">Готово ${readyCnt} из ${lessons.length}</span>
                </div>
                <span class="text-[11px] text-zinc-500">Нажмите на урок, чтобы добавить материалы или собрать черновик через ИИ</span>
            </div>
            <div class="flex items-center gap-2 overflow-x-auto pb-0.5">
                ${pillsHtml}
            </div>
        </div>
    `;
}

// ==========================================
// 18.11. V10: ПЕЧАТЬ РАЗДАТКИ А4 (2 ВАРИАНТА) И ЗЕРКАЛО ХРАНИЛИЩА В INDEXEDDB
// ==========================================
function printHandoutA4TwoVariants() {
    const rawText = (document.getElementById('mat-handouts')?.value || '').trim();
    if (!rawText) {
        showToast('Сначала заполните поле «Раздаточный материал» (или нажмите «Собрать черновик через ИИ»)');
        return;
    }
    const ctx = state.activeMaterialsContext || {
        className: '',
        subjectName: 'Русский язык / Литература',
        dateDisplay: formatDateDDMMYYYY(new Date()),
        ktpTopic: ''
    };

    // Разделяем на Вариант 1 и Вариант 2, если оба указаны в тексте
    let var1Text = rawText;
    let var2Text = rawText;
    let hasTwoVariants = false;

    const v2Match = rawText.match(/(?:^|\n)\s*(?:ВАРИАНТ|Вариант)\s*2\s*[:.\-–—]?\s*/i);
    if (v2Match && typeof v2Match.index === 'number') {
        const part1 = rawText.slice(0, v2Match.index).trim();
        const part2 = rawText.slice(v2Match.index).trim();
        if (part1 && part2) {
            var1Text = part1.replace(/^\s*(?:ВАРИАНТ|Вариант)\s*1\s*[:.\-–—]?\s*/i, '').trim();
            var2Text = part2.replace(/^\s*(?:ВАРИАНТ|Вариант)\s*2\s*[:.\-–—]?\s*/i, '').trim();
            hasTwoVariants = true;
        }
    }

    const renderCardHtml = (variantLabel, bodyText) => `
        <div class="card">
            <div class="card-head">
                <div class="card-meta">${escapeHtml(ctx.className)} • ${escapeHtml(ctx.subjectName)} • ${escapeHtml(ctx.dateDisplay)}</div>
                <div class="card-var">${variantLabel}</div>
            </div>
            ${ctx.ktpTopic ? `<div class="card-topic">${escapeHtml(ctx.ktpTopic)}</div>` : ''}
            <div class="card-student">ФИ ученика: _________________________________________ &nbsp;&nbsp; Балл: _____ / 10</div>
            <div class="card-body">${escapeHtml(bodyText)}</div>
        </div>
    `;

    const win = window.open('', '_blank', 'width=1120,height=780');
    if (!win) {
        showToast('Разрешите всплывающие окна в браузере для печати А4');
        return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<title>Раздаточный материал А4 — ${escapeHtml(ctx.className)} (${escapeHtml(ctx.dateDisplay)})</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Times New Roman", Georgia, serif; color: #111; background: #fff; }
  .toolbar { padding: 10px 16px; background: #18181b; color: #fff; font-family: system-ui, sans-serif; font-size: 13px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .toolbar button { background: #fbbf24; color: #09090b; border: 0; border-radius: 8px; padding: 7px 14px; font-weight: 700; cursor: pointer; }
  .sheet { display: grid; grid-template-columns: 1fr 1fr; min-height: calc(100vh - 48px); }
  .card { padding: 10mm 9mm; display: flex; flex-direction: column; gap: 6px; }
  .card:first-child { border-right: 1px dashed #666; }
  .card-head { display: flex; align-items: center; justify-content: space-between; border-bottom: 1.5px solid #111; padding-bottom: 4px; }
  .card-meta { font-size: 11pt; font-weight: bold; }
  .card-var { font-size: 11pt; font-weight: bold; text-transform: uppercase; border: 1px solid #111; padding: 1px 8px; border-radius: 4px; }
  .card-topic { font-size: 10pt; font-style: italic; color: #333; }
  .card-student { font-size: 10.5pt; margin: 4px 0 6px; }
  .card-body { font-size: 11.5pt; line-height: 1.42; white-space: pre-wrap; word-break: break-word; }
  @media print {
    .toolbar { display: none !important; }
    .sheet { min-height: auto; height: 100%; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <span>Лист А4 (альбомная, 2 карточки с линией отреза) • ${hasTwoVariants ? 'Распознаны Вариант 1 и Вариант 2' : 'Продублировано на 2 карточки'}</span>
    <button onclick="window.print()">🖨 Печать / Сохранить в PDF</button>
  </div>
  <div class="sheet">
    ${renderCardHtml('Вариант 1', var1Text)}
    ${renderCardHtml(hasTwoVariants ? 'Вариант 2' : 'Вариант 1 (копия)', var2Text)}
  </div>
</body>
</html>`);
    win.document.close();
}

function copyWeeklyHomeworkDigest() {
    const mon = state.selectedMonday;
    const fri = getDateForDayOfWeek(mon, 5);
    const byClass = {};

    DAYS_CONFIG.forEach(day => {
        const dDate = getDateForDayOfWeek(mon, day.id);
        const dateISO = toInputDateValue(dDate);
        state.lessons
            .filter(l => Number(l.day) === day.id)
            .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))
            .forEach(l => {
                const mat = getLessonMaterials(dateISO, l.id);
                if (!mat.homework || !mat.homework.trim()) return;
                const ktp = getLessonKtpInfo(l, dDate);
                if (!byClass[l.className]) byClass[l.className] = [];
                byClass[l.className].push(`• ${day.short} (${formatDateShort(dDate)}, ${ktp.subjectName}): ${mat.homework.trim()}`);
            });
    });

    const classes = Object.keys(byClass);
    if (!classes.length) {
        showToast('На этой неделе пока не заполнено ни одного Д/З');
        return;
    }
    const out = [`📚 Домашние задания на неделю (${formatDateShort(mon)} — ${formatDateShort(fri)}):`, ''];
    classes.forEach(cls => {
        out.push(`【${cls} класс】`);
        out.push(...byClass[cls]);
        out.push('');
    });
    copyTextSafe(out.join('\n').trim());
    showToast(`📚 Сводка Д/З (${classes.length} кл.) скопирована для чатов`);
}


// Регистрация публичного API модуля в глобальной области и ES-экспорт
Object.assign(globalThis, {
  getFilteredLessons,
  renderDynamicClassFilters,
  countPendingEdumarkThisWeek,
  updateEdumarkPendingBtnUI,
  toggleOnlyPendingEdumark,
  renderAll,
  renderWeekHeader,
  renderStatsBar,
  renderDaysView,
  renderShiftsView,
  updateLiveClockAndStatus,
  shiftSelectedWeek,
  goToCurrentWeek,
  jumpToDate,
  setViewMode,
  toggleShowGaps,
  setFilterClass,
  setFilterShift,
  toggleActionMenu,
  showToast,
  escapeHtml,
  escapeJsArg,
  openLessonModal,
  closeLessonModal,
  handleShiftFieldChange,
  autoFillEndTime,
  saveLessonForm,
  deleteCurrentLesson,
  isLessonCompletedForDate,
  setLessonCompletedForDate,
  toggleComplete,
  clearCompletedMarks,
  getMaterialsKey,
  getLessonMaterials,
  hasLessonMaterialsData,
  openMaterialsModal,
  closeMaterialsModal,
  addPresentationLinkRow,
  saveMaterialsForm,
  clearCurrentLessonMaterials,
  copyTextSafe,
  copyHomeworkToClipboard,
  quickCopyHomework,
  getLessonNoteForDate,
  findParallelLesson,
  copyMaterialsToParallel,
  playSoftChime,
  updateBellIcon,
  toggleLessonBell,
  toggleOnlyToday,
  updateOnlyTodayBtnUI,
  applyLessonTemplate,
  renderTomorrowChecklist,
  printHandoutA4TwoVariants,
  copyWeeklyHomeworkDigest,
});

export {
  getFilteredLessons,
  renderDynamicClassFilters,
  countPendingEdumarkThisWeek,
  updateEdumarkPendingBtnUI,
  toggleOnlyPendingEdumark,
  renderAll,
  renderWeekHeader,
  renderStatsBar,
  renderDaysView,
  renderShiftsView,
  updateLiveClockAndStatus,
  shiftSelectedWeek,
  goToCurrentWeek,
  jumpToDate,
  setViewMode,
  toggleShowGaps,
  setFilterClass,
  setFilterShift,
  toggleActionMenu,
  showToast,
  escapeHtml,
  escapeJsArg,
  openLessonModal,
  closeLessonModal,
  handleShiftFieldChange,
  autoFillEndTime,
  saveLessonForm,
  deleteCurrentLesson,
  isLessonCompletedForDate,
  setLessonCompletedForDate,
  toggleComplete,
  clearCompletedMarks,
  getMaterialsKey,
  getLessonMaterials,
  hasLessonMaterialsData,
  openMaterialsModal,
  closeMaterialsModal,
  addPresentationLinkRow,
  saveMaterialsForm,
  clearCurrentLessonMaterials,
  copyTextSafe,
  copyHomeworkToClipboard,
  quickCopyHomework,
  getLessonNoteForDate,
  findParallelLesson,
  copyMaterialsToParallel,
  playSoftChime,
  updateBellIcon,
  toggleLessonBell,
  toggleOnlyToday,
  updateOnlyTodayBtnUI,
  applyLessonTemplate,
  renderTomorrowChecklist,
  printHandoutA4TwoVariants,
  copyWeeklyHomeworkDigest,
};
