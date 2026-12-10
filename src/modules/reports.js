// Оценки и отчёты: СОР/СОЧ, качество знаний, годовые, зона риска, должники, Edumark, КСП и табель 5В

function printReportPaper(paperId, docTitle) {
    const el = document.getElementById(paperId);
    if (!el) return;
    const win = window.open('', '_blank');
    if (!win) {
        window.print();
        return;
    }
    win.document.write(`<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(docTitle || 'Отчёт')}</title><style>@page{size:A4;margin:14mm;}body{font-family:'Times New Roman',serif;font-size:12pt;color:#000;background:#fff;line-height:1.45;}table{border-collapse:collapse;width:100%;margin:10px 0;}th,td{border:1px solid #333;padding:5px 7px;font-size:10.5pt;}h2,h3{margin:8px 0;}.no-print{display:none!important;}</style></head><body>${el.innerHTML}<script>window.onload=function(){setTimeout(function(){window.print();},200);};<\/script></body></html>`);
    win.document.close();
}

// ==========================================
// 18.8. ОЦЕНКИ (СОР/СОЧ, ЧЕТВЕРТЬ, ГОД) И ОТЧЁТЫ ПО ШАБЛОНУ
// ==========================================
let currentSorReportState = null;

function setReportsQuarter(qNum) {
    state.reportsQuarter = Number(qNum) || 2;
    document.querySelectorAll('.rep-q-btn').forEach(btn => {
        const val = Number(btn.getAttribute('data-rep-q'));
        if (val === state.reportsQuarter) {
            btn.className = 'rep-q-btn px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-400 text-neutral-950 transition';
        } else {
            btn.className = 'rep-q-btn px-2.5 py-1 rounded-lg text-xs font-semibold text-zinc-400 hover:text-white transition';
        }
    });
    renderGradesAndReportsSection();
}

function getSubjectsForClass(className) {
    const found = new Set();
    (state.lessons || []).forEach(l => {
        if (l.className === className) {
            const info = getLessonKtpInfo(l, state.selectedMonday || new Date());
            if (info.subjectName) found.add(info.subjectName);
        }
    });
    if (found.size === 0) {
        if (className === '5В') {
            found.add('Русский язык');
            found.add('Чтение и развитие речи');
        } else {
            found.add('Русский язык');
            found.add('Русская литература');
        }
    }
    return Array.from(found);
}

function calcStudentAnnualMark(studentId, className, subj) {
    const qMarks = [];
    for (let q = 1; q <= 4; q++) {
        const entries = computeQuarterEntries(className, q, subj);
        const calc = calcStudentQuarterGrade(studentId, entries);
        const numMark = Number(calc.mark);
        qMarks.push({
            q,
            markStr: calc.mark,
            pct: calc.finalPct,
            num: (!isNaN(numMark) && numMark >= 2 && numMark <= 5) ? numMark : null
        });
    }
    const valid = qMarks.filter(x => x.num !== null);
    if (valid.length === 0) {
        return { qMarks, avgNum: null, annualMark: '—' };
    }
    const avg = valid.reduce((acc, x) => acc + x.num, 0) / valid.length;
    const annualMark = String(Math.round(avg));
    return { qMarks, avgNum: avg.toFixed(2), annualMark };
}

function renderGradesAndReportsSection() {
    if (typeof renderRiskMonitor === 'function') renderRiskMonitor();
    const container = document.getElementById('grades-classes-container');
    if (!container) return;

    const qNum = state.reportsQuarter || 2;
    const subjFilter = document.getElementById('reports-subject-filter')?.value || 'ALL';
    const classes = Array.from(new Set(['7Б', '6В', '6Г', '5В', ...Object.keys(state.rosters || {})]));

    container.innerHTML = classes.map(cls => {
        const students = state.rosters[cls] || [];
        const classSubjects = getSubjectsForClass(cls);
        const activeSubjects = subjFilter === 'ALL'
            ? classSubjects
            : classSubjects.filter(s => s === subjFilter);

        if (activeSubjects.length === 0) {
            return '';
        }

        const subjectBlocksHtml = activeSubjects.map(subj => {
            const { allEntries, sumEntries, excludedPlanned } = getPlannedAndRecordedAssessments(cls, qNum, subj);

            const sumHeaders = sumEntries.map(se => {
                const isSoch = se.kind === 'SOCH';
                return `<th class="py-2 px-2 text-center border-l border-zinc-800 min-w-[116px]" title="${escapeHtml(se.topic)}">
                    <div class="inline-flex items-center justify-center gap-1 mb-1">
                        <button type="button" onclick="openJournalModal('${se.lessonId}', '${se.dateISO}')" class="text-[11px] font-bold text-amber-300 hover:underline" title="Открыть журнал за эту дату">${se.dateShort}</button>
                        <button type="button" onclick="openMoveAssessmentDateModal('${escapeJsArg(se.jKey)}', '${escapeJsArg(cls)}', '${escapeJsArg(subj)}', '${se.dateISO}', '${se.kind}', ${se.maxScore})" class="px-1 py-0.5 rounded bg-neutral-900 hover:bg-amber-400 text-zinc-400 hover:text-neutral-950 border border-zinc-700 text-[10px] leading-none transition" title="Перенести дату ${isSoch ? 'СОЧ' : 'СОР'} (обновится и в журнале, и в расписании)">📅</button>
                    </div>
                    <select onchange="setAssessmentKindFromReport('${se.jKey}', this.value, ${se.maxScore})" class="block mx-auto mb-0.5 rounded px-1.5 py-0.5 text-[10px] font-extrabold outline-none cursor-pointer border ${isSoch ? 'bg-red-950/70 text-red-200 border-red-500/50' : 'bg-amber-950/60 text-amber-300 border-amber-500/40'}" title="Выбрать вид урока">
                        <option value="SOR" ${se.kind === 'SOR' ? 'selected' : ''} class="bg-neutral-900 text-amber-300">СОР</option>
                        <option value="SOCH" ${se.kind === 'SOCH' ? 'selected' : ''} class="bg-neutral-900 text-red-300">СОЧ</option>
                        <option value="FO" class="bg-neutral-900 text-zinc-300">Обычный (ФО)</option>
                    </select>
                    <button type="button" onclick="editAssessmentMaxScoreFromReport('${se.jKey}', ${se.maxScore})" class="text-[10px] text-zinc-400 hover:text-amber-300 underline decoration-dotted" title="Нажмите, чтобы изменить макс. балл">макс. ${se.maxScore}</button>
                </th>`;
            }).join('');

            const rowsHtml = students.map((st, idx) => {
                const qCalc = calcStudentQuarterGrade(st.id, allEntries);
                const annCalc = calcStudentAnnualMark(st.id, cls, subj);

                const sumCells = sumEntries.map(se => {
                    const r = (state.journalRecords[se.jKey] || {})[st.id];
                    const hasSor = r && typeof r.sorGrade === 'number';
                    const pct = hasSor && se.maxScore > 0 ? Math.round((r.sorGrade / se.maxScore) * 100) : null;
                    return `<td class="py-1 px-1.5 text-center border-l border-zinc-800/60 tabular-nums">
                        <div class="inline-flex items-center justify-center gap-1">
                            <input type="number" data-col-jkey="${se.jKey}" min="0" max="${se.maxScore}" step="0.5" placeholder="—" value="${hasSor ? r.sorGrade : ''}" onchange="setGradesReportCellScore('${escapeJsArg(se.jKey)}', '${escapeJsArg(st.id)}', ${se.maxScore}, this.value, this, '${escapeJsArg(cls)}', '${escapeJsArg(subj)}', ${qNum}, '${se.kind}')" onkeydown="handleGradesReportKeydown(event, this)" class="w-12 px-1 py-0.5 rounded bg-neutral-900 border border-zinc-700 focus:border-amber-400 text-center text-xs font-bold text-white outline-none">
                            <span class="rep-cell-pct text-[10px] text-emerald-400 min-w-[26px] text-left">${pct !== null ? `${pct}%` : ''}</span>
                        </div>
                    </td>`;
                }).join('');

                const qMarkCls = qCalc.mark === '5' ? 'bg-emerald-500/20 text-emerald-300' : (qCalc.mark === '4' ? 'bg-amber-400/20 text-amber-300' : (qCalc.mark === '3' ? 'bg-orange-500/20 text-orange-300' : (qCalc.mark === '2' ? 'bg-red-600/25 text-red-300' : 'text-zinc-500')));
                const annMarkCls = annCalc.annualMark === '5' ? 'bg-emerald-500 text-neutral-950' : (annCalc.annualMark === '4' ? 'bg-amber-400 text-neutral-950' : (annCalc.annualMark === '3' ? 'bg-orange-500 text-neutral-950' : (annCalc.annualMark === '2' ? 'bg-red-600 text-white' : 'bg-neutral-800 text-zinc-500')));

                return `
                    <tr class="hover:bg-neutral-900/90 border-t border-zinc-800/70">
                        <td class="py-1.5 px-2.5 text-zinc-500 font-bold text-xs">${idx + 1}</td>
                        <td class="py-1.5 px-2.5 font-semibold text-white text-xs whitespace-nowrap">
                            <button type="button" onclick="openStudentCardModal('${cls}', '${st.id}')" class="hover:text-amber-300 underline decoration-dotted decoration-zinc-600 underline-offset-2">${escapeHtml(st.name)}</button>
                        </td>
                        ${sumCells}
                        <td class="py-1.5 px-2 text-center border-l border-zinc-700 text-xs tabular-nums text-zinc-200">
                            ${qCalc.finalPct !== null ? `${qCalc.finalPct}%` : '—'}
                            ${qCalc.finalPct !== null && qCalc.finalPct >= 62 && qCalc.finalPct <= 64 ? `<span class="ml-1 px-1 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[9px] font-extrabold" title="До четвёрки (65%) не хватает ${65 - qCalc.finalPct}% — можно вытянуть одним ФО!">↑4</span>` : ''}
                            ${qCalc.finalPct !== null && qCalc.finalPct >= 82 && qCalc.finalPct <= 84 ? `<span class="ml-1 px-1 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[9px] font-extrabold" title="До пятёрки (85%) не хватает ${85 - qCalc.finalPct}% — можно вытянуть одним ФО!">↑5</span>` : ''}
                        </td>
                        <td class="py-1.5 px-2 text-center border-l border-zinc-800">
                            <span class="inline-block px-2 py-0.5 rounded-md text-xs font-extrabold ${qMarkCls}">${qCalc.mark}</span>
                        </td>
                        <td class="py-1.5 px-2 text-center border-l border-zinc-800">
                            <span class="inline-block px-2 py-0.5 rounded-md text-xs font-extrabold ${annMarkCls}" title="${annCalc.avgNum ? 'Среднее по четвертям: ' + annCalc.avgNum : 'Нет данных за четверти'}">${annCalc.annualMark}</span>
                        </td>
                    </tr>
                `;
            }).join('');

            const firstTargetLesson = sumEntries[0] || (() => {
                const l = state.lessons.find(x => x.className === cls);
                return l ? { lessonId: l.id, dateISO: toInputDateValue(getDateForDayOfWeek(state.selectedMonday, l.day)) } : null;
            })();

            return `
                <div class="bg-neutral-950/90 border border-zinc-800 rounded-xl overflow-hidden">
                    <div class="px-4 py-2.5 bg-neutral-900 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="text-xs font-extrabold text-amber-300">${escapeHtml(subj)}</span>
                            <span class="text-[11px] text-zinc-400">• ${qNum} четверть • СОР/СОЧ по КТП: ${sumEntries.length} (баллы можно вводить прямо в ячейки)</span>
                        </div>
                        <div class="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                            <button type="button" onclick="openAddAssessmentModal('${escapeJsArg(cls)}', '${escapeJsArg(subj)}', ${qNum})" class="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-emerald-300 border border-emerald-500/35 text-xs font-bold inline-flex items-center gap-1 transition" title="Добавить дату как СОР/СОЧ или поменять вид урока">
                                <i data-lucide="calendar-plus" class="w-3.5 h-3.5"></i>
                                <span>+ Вид урока</span>
                            </button>
                            ${firstTargetLesson ? `
                                <button type="button" onclick="openJournalModal('${firstTargetLesson.lessonId}', '${firstTargetLesson.dateISO}')" class="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-amber-300 border border-amber-400/35 text-xs font-bold inline-flex items-center gap-1 transition">
                                    <i data-lucide="clipboard-check" class="w-3.5 h-3.5"></i>
                                    <span>Журнал</span>
                                </button>
                            ` : ''}
                            <button type="button" onclick="openSorAnalysisReportModal('${escapeJsArg(cls)}', '${escapeJsArg(subj)}', ${qNum})" class="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-extrabold shadow-xs inline-flex items-center gap-1.5 transition">
                                <i data-lucide="file-check-2" class="w-3.5 h-3.5"></i>
                                <span>Сформировать отчёт</span>
                            </button>
                        </div>
                    </div>
                    ${excludedPlanned && excludedPlanned.length > 0 ? `
                        <div class="px-4 py-1.5 bg-neutral-950/90 border-b border-zinc-800/80 flex items-center gap-2 flex-wrap text-[11px] text-zinc-400">
                            <span>Помечены как обычный урок (ФО):</span>
                            ${excludedPlanned.map(ex => `
                                <button type="button" onclick="setAssessmentKindFromReport('${ex.jKey}', '${ex.defaultKind}', ${ex.maxScore})" class="px-2 py-0.5 rounded-md bg-neutral-900 hover:bg-amber-400 text-zinc-300 hover:text-neutral-950 border border-zinc-700 font-semibold transition" title="Вернуть в СОР/СОЧ">
                                    ${ex.dateShort} ↺ вернуть в ${ex.defaultKind === 'SOCH' ? 'СОЧ' : 'СОР'}
                                </button>
                            `).join('')}
                        </div>
                    ` : ''}
                    <div class="overflow-x-auto">
                        <table class="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr class="bg-neutral-950 text-zinc-400 border-b border-zinc-800">
                                    <th class="py-2 px-2.5 w-8">№</th>
                                    <th class="py-2 px-2.5 min-w-[175px]">Ученик</th>
                                    ${sumHeaders}
                                    <th class="py-2 px-2 text-center border-l border-zinc-700 text-zinc-200">Итог %</th>
                                    <th class="py-2 px-2 text-center border-l border-zinc-800 text-amber-300">${qNum} четв.</th>
                                    <th class="py-2 px-2 text-center border-l border-zinc-800 text-emerald-300">Год</th>
                                </tr>
                            </thead>
                            <tbody>${rowsHtml || `<tr><td colspan="6" class="py-4 text-center text-zinc-500">Нет учащихся в списке класса</td></tr>`}</tbody>
                        </table>
                    </div>
                </div>
            `;
        }).join('');

        const style = getClassStyle(cls);
        return `
            <div class="bg-neutral-900 border ${style.border} rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-md">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                    <div class="flex items-center gap-2.5">
                        <span class="text-sm font-extrabold px-3 py-1 rounded-xl ${style.badgeBg} ${style.badgeText}">${escapeHtml(cls)} класс</span>
                        <span class="text-xs font-semibold text-zinc-400">Учащихся: <strong class="text-white">${students.length}</strong></span>
                    </div>
                    <span class="text-[11px] text-zinc-500">Формула четверти: 25% ФО + 25% СОР + 50% СОЧ</span>
                </div>
                <div class="space-y-3">${subjectBlocksHtml}</div>
            </div>
        `;
    }).join('');

    if (window.lucide) lucide.createIcons();
}

function getKtpGoalsForReport(className, subjectName, qNum) {
    const clsUpper = (className || '').toUpperCase();
    const isLit = /литератур|чтение/i.test(subjectName);
    let courseKey = null;
    if (clsUpper === '5В') courseKey = isLit ? '5_home_read' : '5_home_rus';
    else if (clsUpper.startsWith('6')) courseKey = isLit ? '6_lit' : '6_rus';
    else if (clsUpper.startsWith('7')) courseKey = isLit ? '7_lit' : '7_rus';

    const [qStart, qEnd] = getQuarterBounds(qNum);
    const list = (courseKey && KTP_DATABASE[courseKey]) ? KTP_DATABASE[courseKey] : [];
    const topicsInQ = list.filter(item => {
        const d = parseDDMMYYYY(item[1]);
        return d >= qStart && d <= qEnd;
    });

    const sorItems = topicsInQ.filter(x => /СОР/i.test(x[2]) && !/СОЧ/i.test(x[2]));
    const sochItems = topicsInQ.filter(x => /СОЧ/i.test(x[2]));

    const rows = [];
    sorItems.forEach((sItem, i) => {
        rows.push({
            label: `СОР ${i + 1}`,
            kind: 'SOR',
            topic: sItem[2],
            achieved: `Выполнение заданий раздела «${sItem[2]}» на базовом уровне`,
            difficulties: `Затруднения при применении правил и анализе текста по теме «${sItem[2]}»`
        });
    });
    if (rows.length === 0) {
        rows.push({
            label: 'СОР 1',
            kind: 'SOR',
            topic: topicsInQ[0] ? topicsInQ[0][2] : 'Раздел четверти',
            achieved: 'Выполнение заданий по изученному разделу на уровне требований программы',
            difficulties: 'Недостаточная точность при распознавании признаков изученных понятий'
        });
    }
    rows.push({
        label: 'СОЧ',
        kind: 'SOCH',
        topic: sochItems[0] ? sochItems[0][2] : `Итоговое суммативное оценивание за ${qNum} четверть`,
        achieved: 'Работа с текстом, понимание основной мысли и выполнение типовых заданий программы',
        difficulties: 'Затруднения при комплексном анализе текста, работе с терминами и самопроверке'
    });
    return rows;
}

function computeAssessmentRowStats(entry, students) {
    const totalStudents = students.length;
    let written = 0;
    let low = 0, mid = 0, high = 0;
    let goodCount = 0, passCount = 0;

    if (entry && entry.recMap) {
        students.forEach(st => {
            const r = entry.recMap[st.id];
            if (!r || typeof r.sorGrade !== 'number') return;
            written++;
            const maxSc = entry.maxScore || 20;
            const pct = (r.sorGrade / maxSc) * 100;
            if (pct < 40) low++;
            else if (pct < 85) mid++;
            else high++;

            if (pct >= 65) goodCount++;
            if (pct >= 40) passCount++;
        });
    }

    const qualityPct = written > 0 ? ((goodCount / written) * 100).toFixed(2) : '0.00';
    const passPct = written > 0 ? ((passCount / written) * 100).toFixed(2) : '0.00';

    return {
        written: written > 0 ? written : totalStudents,
        maxScore: entry ? entry.maxScore : 20,
        low: written > 0 ? low : 0,
        mid: written > 0 ? mid : 0,
        high: written > 0 ? high : 0,
        qualityPct: Number(qualityPct),
        passPct: Number(passPct),
        hasRealGrades: written > 0
    };
}

function openSorAnalysisReportModal(className, subjectName, qNum) {
    const students = state.rosters[className] || [];
    const { sumEntries } = getPlannedAndRecordedAssessments(className, qNum, subjectName);
    const sorEntries = sumEntries.filter(e => e.kind === 'SOR');
    const sochEntries = sumEntries.filter(e => e.kind === 'SOCH');
    const goalRows = getKtpGoalsForReport(className, subjectName, qNum);
    const sorGoals = goalRows.filter(x => x.kind === 'SOR');
    const sochGoal = goalRows.find(x => x.kind === 'SOCH') || {
        achieved: 'Работа с текстом, понимание основной мысли и выполнение типовых заданий программы',
        difficulties: 'Затруднения при комплексном анализе текста, работе с терминами и самопроверке'
    };

    const tableRows = [];
    if (sorEntries.length > 0) {
        sorEntries.forEach((entry, i) => {
            const g = sorGoals[i] || {
                achieved: `Выполнение заданий по теме «${entry.topic}» на базовом уровне`,
                difficulties: `Затруднения при применении правил и анализе текста по теме «${entry.topic}»`
            };
            const st = computeAssessmentRowStats(entry, students);
            tableRows.push({
                label: `СОР ${i + 1} (${entry.dateShort})`,
                topic: entry.topic,
                achieved: g.achieved,
                difficulties: g.difficulties,
                ...st
            });
        });
    } else {
        sorGoals.forEach(g => {
            const st = computeAssessmentRowStats(null, students);
            tableRows.push({ label: g.label, topic: g.topic, achieved: g.achieved, difficulties: g.difficulties, ...st });
        });
    }

    if (sochEntries.length > 0) {
        sochEntries.forEach((entry, i) => {
            const st = computeAssessmentRowStats(entry, students);
            tableRows.push({
                label: sochEntries.length > 1 ? `СОЧ ${i + 1} (${entry.dateShort})` : `СОЧ (${entry.dateShort})`,
                topic: entry.topic,
                achieved: sochGoal.achieved,
                difficulties: sochGoal.difficulties,
                ...st
            });
        });
    } else {
        const st = computeAssessmentRowStats(null, students);
        tableRows.push({
            label: 'СОЧ',
            topic: sochGoal.topic || `СОЧ за ${qNum} четверть`,
            achieved: sochGoal.achieved,
            difficulties: sochGoal.difficulties,
            ...st
        });
    }

    const gradedRows = tableRows.filter(r => r.hasRealGrades);
    const avgQuality = gradedRows.length > 0
        ? (gradedRows.reduce((s, r) => s + r.qualityPct, 0) / gradedRows.length).toFixed(2)
        : '0.00';
    const avgPass = gradedRows.length > 0
        ? (gradedRows.reduce((s, r) => s + r.passPct, 0) / gradedRows.length).toFixed(2)
        : '0.00';

    const sumWritten = gradedRows.reduce((s, r) => s + r.written, 0);
    const highShare = sumWritten > 0 ? ((gradedRows.reduce((s, r) => s + r.high, 0) / sumWritten) * 100).toFixed(2) : '0.00';
    const midShare = sumWritten > 0 ? ((gradedRows.reduce((s, r) => s + r.mid, 0) / sumWritten) * 100).toFixed(2) : '0.00';
    const lowShare = sumWritten > 0 ? ((gradedRows.reduce((s, r) => s + r.low, 0) / sumWritten) * 100).toFixed(2) : '0.00';

    currentSorReportState = { className, subjectName, qNum, studentsCount: students.length };

    const rowsHtml = tableRows.map(r => `
        <tr>
            <td style="border:1px solid #444;padding:6px 8px;font-weight:700;">${escapeHtml(r.label)}</td>
            <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.written}</td>
            <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.maxScore}</td>
            <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.low}</td>
            <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.mid}</td>
            <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.high}</td>
            <td style="border:1px solid #444;padding:6px 8px;text-align:center;font-weight:600;">${r.qualityPct}</td>
            <td style="border:1px solid #444;padding:6px 8px;text-align:center;font-weight:600;">${r.passPct}</td>
        </tr>
    `).join('');

    const goalsRowsHtml = tableRows.map(r => `
        <tr>
            <td style="border:1px solid #444;padding:6px 8px;font-weight:700;">${escapeHtml(r.label)}</td>
            <td style="border:1px solid #444;padding:6px 8px;">${escapeHtml(r.achieved)}</td>
            <td style="border:1px solid #444;padding:6px 8px;">${escapeHtml(r.difficulties)}</td>
        </tr>
    `).join('');

    const paper = document.getElementById('sor-report-paper');
    document.getElementById('sor-report-modal-title').textContent = `Анализ СОР и СОЧ • ${className} класс • ${subjectName} (${qNum} четв.)`;

    paper.innerHTML = `
        <div style="text-align:center;font-weight:600;margin-bottom:6px;">
            Коммунальное государственное учреждение «Общеобразовательная школа №48» отдела образования города Караганды управления образования Карагандинской области
        </div>
        <div style="text-align:center;font-size:11px;color:#555;border-bottom:1px solid #999;padding-bottom:8px;margin-bottom:12px;">
            (наименование организации образования)
        </div>

        <h2 style="text-align:center;font-size:15px;font-weight:700;line-height:1.4;margin-bottom:14px;">
            Анализ по итогам проведения суммативного оценивания за раздел и суммативного оценивания за четверть, который формируется автоматически из автоматизированной информационной системы (в случае отсутствия информационных систем – бумажно) за ${qNum} четверть по предмету ${escapeHtml(subjectName)}
        </h2>

        <div style="margin-bottom:14px;line-height:1.65;">
            <div><strong>Класс:</strong> ${escapeHtml(className)}</div>
            <div><strong>Количество учащихся:</strong> ${students.length}</div>
            <div><strong>Педагог:</strong> ${escapeHtml(getTeacherProfile().fullName)}</div>
            <div><strong>Цель:</strong> Анализ результатов СОР и СОЧ</div>
        </div>

        <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:12px;">
            <thead>
                <tr style="background:#f3f4f6;">
                    <th rowspan="2" style="border:1px solid #444;padding:6px 8px;text-align:left;">Предмет / Этап</th>
                    <th rowspan="2" style="border:1px solid #444;padding:6px 6px;text-align:center;">Писали</th>
                    <th rowspan="2" style="border:1px solid #444;padding:6px 6px;text-align:center;">Макс. балл</th>
                    <th colspan="3" style="border:1px solid #444;padding:6px 6px;text-align:center;">Процентное содержание баллов суммативного оценивания</th>
                    <th rowspan="2" style="border:1px solid #444;padding:6px 6px;text-align:center;">% качества</th>
                    <th rowspan="2" style="border:1px solid #444;padding:6px 6px;text-align:center;">% успеваемости</th>
                </tr>
                <tr style="background:#f9fafb;">
                    <th style="border:1px solid #444;padding:5px 6px;text-align:center;">Низкий<br>(0-39%)</th>
                    <th style="border:1px solid #444;padding:5px 6px;text-align:center;">Средний<br>(40-84%)</th>
                    <th style="border:1px solid #444;padding:5px 6px;text-align:center;">Высокий<br>(85-100%)</th>
                </tr>
            </thead>
            <tbody>
                ${rowsHtml}
                <tr style="background:#fef3c7;font-weight:700;">
                    <td colspan="6" style="border:1px solid #444;padding:6px 8px;text-align:right;">Итого за четверть по предмету:</td>
                    <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${avgQuality}</td>
                    <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${avgPass}</td>
                </tr>
            </tbody>
        </table>

        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:12px;">
            <thead>
                <tr style="background:#f3f4f6;">
                    <th style="border:1px solid #444;padding:6px 8px;text-align:left;width:14%;">Этап</th>
                    <th style="border:1px solid #444;padding:6px 8px;text-align:left;width:43%;">Достигнутые цели</th>
                    <th style="border:1px solid #444;padding:6px 8px;text-align:left;width:43%;">Цели, вызвавшие затруднения</th>
                </tr>
            </thead>
            <tbody>
                ${goalsRowsHtml}
            </tbody>
        </table>

        <div style="space-y:10px;line-height:1.6;">
            <p><strong>1. Анализ результатов СОР и СОЧ показал следующий уровень знаний у обучающихся:</strong><br>
            высокий (В): 85-100%, ${highShare}%<br>
            средний (С): 40-84%, ${midShare}%<br>
            низкий (Н): 0-39%, ${lowShare}%</p>

            <p><strong>2. Перечень затруднений, которые возникли у обучающихся при выполнении заданий:</strong><br>
            Трудности при выполнении заданий аналитического и творческого характера по предмету «${escapeHtml(subjectName)}».<br>
            Смешение понятий и правил при выполнении письменных работ.<br>
            Недостаточная внимательность и самоконтроль при оформлении ответов.</p>

            <p><strong>3. Причины, указанных выше затруднений у обучающихся при выполнении заданий:</strong><br>
            Недостаточный уровень сформированности теоретических знаний и практических навыков по отдельным темам раздела.<br>
            Ограниченный словарный запас и недостаточная развитость речи обучающихся.<br>
            Недостаточная сформированность читательской и языковой грамотности.</p>

            <p><strong>4. Планируемая работа по итогам анализа результатов СОР и СОЧ (при необходимости с указанием ФИО (при его наличии) обучающихся):</strong><br>
            Проведение повторения и закрепления теоретических знаний по темам, вызвавшим затруднения.<br>
            Организация практических упражнений и тренажёров на закрепление ключевых умений.<br>
            Индивидуальная и групповая работа с обучающимися, испытывающими затруднения.</p>
        </div>

        <div style="margin-top:28px;display:flex;justify-content:space-between;gap:20px;font-size:12px;border-top:1px solid #e5e7eb;padding-top:14px;">
            <div>Дата ____________________________</div>
            <div>Педагог: ${escapeHtml(getTeacherProfile().fullName)} ____________________________</div>
        </div>
    `;

    const modal = document.getElementById('sor-report-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons();
}

function closeSorReportModal() {
    const modal = document.getElementById('sor-report-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

async function enrichSorReportWithAi() {
    if (!currentSorReportState) return;
    const btn = document.getElementById('sor-report-ai-btn');
    const lbl = document.getElementById('sor-report-ai-label');
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Формирую...';

    const { className, subjectName, qNum } = currentSorReportState;
    const prompt = `Составь содержательные пункты 2, 3 и 4 для официального школьного анализа СОР и СОЧ за ${qNum} четверть по предмету "${subjectName}" в ${className} классе (учитель русского языка и литературы, Казахстан).
Верни ответ строго в формате:
ЗАТРУДНЕНИЯ:
• ...
ПРИЧИНЫ:
• ...
ПЛАН_РАБОТЫ:
• ...
Пиши по-русски, конкретно под предмет "${subjectName}", без лишних вступлений.`;

    if (!requireCloudCredentials()) return;
    try {
        const response = await fetch(getCloudApiUrl(), {
            method: 'POST',
            body: JSON.stringify({
                token: getCloudToken(),
                action: 'ai',
                systemPrompt: 'Ты опытный завуч и методист русского языка и литературы в школе Казахстана. Пиши чёткие, грамотные формулировки для отчёта по итогам СОР и СОЧ.',
                contents: [{ role: 'user', parts: [{ text: prompt }] }]
            })
        });
        const res = await response.json();
        if (res && res.ok && res.text) {
            const txt = res.text;
            const zMatch = txt.match(/ЗАТРУДНЕНИЯ:\s*([\s\S]*?)(?=ПРИЧИНЫ:|$)/i);
            const pMatch = txt.match(/ПРИЧИНЫ:\s*([\s\S]*?)(?=ПЛАН_РАБОТЫ:|$)/i);
            const wMatch = txt.match(/ПЛАН_РАБОТЫ:\s*([\s\S]*?)$/i);

            const paper = document.getElementById('sor-report-paper');
            const ps = paper ? paper.querySelectorAll('p') : [];
            if (ps.length >= 4) {
                if (zMatch && zMatch[1].trim()) {
                    ps[1].innerHTML = `<strong>2. Перечень затруднений, которые возникли у обучающихся при выполнении заданий:</strong><br>${escapeHtml(zMatch[1].trim()).replace(/\n/g, '<br>')}`;
                }
                if (pMatch && pMatch[1].trim()) {
                    ps[2].innerHTML = `<strong>3. Причины, указанных выше затруднений у обучающихся при выполнении заданий:</strong><br>${escapeHtml(pMatch[1].trim()).replace(/\n/g, '<br>')}`;
                }
                if (wMatch && wMatch[1].trim()) {
                    ps[3].innerHTML = `<strong>4. Планируемая работа по итогам анализа результатов СОР и СОЧ (при необходимости с указанием ФИО (при его наличии) обучающихся):</strong><br>${escapeHtml(wMatch[1].trim()).replace(/\n/g, '<br>')}`;
                }
                showToast('Текст анализа обновлён через ИИ-методиста');
            }
        } else {
            showToast('Не удалось получить текст от ИИ');
        }
    } catch (_) {
        showToast('Ошибка связи с ИИ');
    } finally {
        if (btn) btn.disabled = false;
        if (lbl) lbl.textContent = 'Уточнить через ИИ';
    }
}

function copySorReportText() {
    const paper = document.getElementById('sor-report-paper');
    if (!paper) return;
    copyTextSafe(paper.innerText.trim());
    showToast('Текст отчёта скопирован в буфер обмена');
}

function downloadSorReportDoc() {
    const paper = document.getElementById('sor-report-paper');
    if (!paper || !currentSorReportState) return;
    const { className, subjectName, qNum } = currentSorReportState;
    const docHtml = `<!DOCTYPE html>
<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head><meta charset='utf-8'><title>Анализ СОР и СОЧ</title>
<style>body{font-family:'Times New Roman',serif;font-size:12pt;color:#000;}table{border-collapse:collapse;width:100%;}td,th{border:1px solid #000;padding:5pt 6pt;}</style>
</head><body>${paper.innerHTML}</body></html>`;
    const blob = new Blob([docHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Анализ_СОР_СОЧ_${className}_${qNum}четв.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Файл отчёта (.doc) скачан для Word');
}


// --- Отчёт по % качества знаний (структура 1796666069.xls) ---
function buildQualityRowsData(qNum, subjFilter) {
    const classes = Array.from(new Set(['7Б', '6В', '6Г', '5В', ...Object.keys(state.rosters || {})]));
    const classRows = [];

    classes.forEach(cls => {
        const students = state.rosters[cls] || [];
        const total = students.length;
        const subjList = subjFilter && subjFilter !== 'ALL'
            ? (getSubjectsForClass(cls).includes(subjFilter) ? [subjFilter] : [])
            : getSubjectsForClass(cls);

        let otlich = 0, khorosh = 0, troechn = 0, neusp = 0, neatt = 0;
        let homeCnt = 0, exemptCnt = 0, arrivedCnt = 0;

        students.forEach(st => {
            const marks = [];
            let hasAnyRecord = false;
            let absentCount = 0;

            subjList.forEach(subj => {
                const entries = computeQuarterEntries(cls, qNum, subj);
                const calc = calcStudentQuarterGrade(st.id, entries);
                if (entries.some(e => e.recMap && e.recMap[st.id])) {
                    hasAnyRecord = true;
                }
                if (calc.absences > 0) absentCount += calc.absences;
                const numMark = Number(calc.mark);
                if (!isNaN(numMark) && numMark >= 2 && numMark <= 5) {
                    marks.push(numMark);
                }
            });

            const isHomeClass = state.lessons.some(l => l.className === cls && l.shift === 'home');
            if (isHomeClass) homeCnt++;

            if (marks.length === 0) {
                if (hasAnyRecord && absentCount >= 3) neatt++;
                return;
            }

            const avg = marks.reduce((a, b) => a + b, 0) / marks.length;
            const minMark = Math.min(...marks);
            const rounded = Math.round(avg);

            if (minMark === 5) otlich++;
            else if (minMark >= 4 && rounded >= 4) khorosh++;
            else if (rounded >= 3) troechn++;
            else neusp++;
        });

        const evaluatedCnt = otlich + khorosh + troechn + neusp;
        const denom = evaluatedCnt > 0 ? evaluatedCnt : total;
        const kachPct = denom > 0 ? Number((((otlich + khorosh) / denom) * 100).toFixed(2)) : 0;
        const gradeMatch = cls.match(/^(\d+)/);
        const parallelKey = gradeMatch ? `${gradeMatch[1]} классы` : 'Прочие';

        classRows.push({
            label: cls.toLowerCase(),
            rawClass: cls,
            parallelKey,
            total,
            otlich,
            khorosh,
            troechn,
            neusp,
            neatt,
            homeCnt,
            exemptCnt,
            arrivedCnt,
            kachPct
        });
    });

    // Группировка по параллелям и подсчёт «Итого»
    const finalRows = [];
    const parallelOrder = Array.from(new Set(classRows.map(r => r.parallelKey)));
    const totals = { total: 0, otlich: 0, khorosh: 0, troechn: 0, neusp: 0, neatt: 0, homeCnt: 0, exemptCnt: 0, arrivedCnt: 0 };

    parallelOrder.forEach(pKey => {
        const group = classRows.filter(r => r.parallelKey === pKey);
        group.forEach(r => {
            finalRows.push({ ...r, isSummary: false });
            totals.total += r.total;
            totals.otlich += r.otlich;
            totals.khorosh += r.khorosh;
            totals.troechn += r.troechn;
            totals.neusp += r.neusp;
            totals.neatt += r.neatt;
            totals.homeCnt += r.homeCnt;
            totals.exemptCnt += r.exemptCnt;
            totals.arrivedCnt += r.arrivedCnt;
        });

        if (group.length > 1) {
            const pTot = group.reduce((s, x) => s + x.total, 0);
            const pOtl = group.reduce((s, x) => s + x.otlich, 0);
            const pKhor = group.reduce((s, x) => s + x.khorosh, 0);
            const pTroe = group.reduce((s, x) => s + x.troechn, 0);
            const pNeusp = group.reduce((s, x) => s + x.neusp, 0);
            const pNeatt = group.reduce((s, x) => s + x.neatt, 0);
            const pHome = group.reduce((s, x) => s + x.homeCnt, 0);
            const pEx = group.reduce((s, x) => s + x.exemptCnt, 0);
            const pArr = group.reduce((s, x) => s + x.arrivedCnt, 0);
            const pKach = pTot > 0 ? Number((((pOtl + pKhor) / pTot) * 100).toFixed(2)) : 0;

            finalRows.push({
                label: pKey,
                rawClass: pKey,
                parallelKey: pKey,
                total: pTot,
                otlich: pOtl,
                khorosh: pKhor,
                troechn: pTroe,
                neusp: pNeusp,
                neatt: pNeatt,
                homeCnt: pHome,
                exemptCnt: pEx,
                arrivedCnt: pArr,
                kachPct: pKach,
                isSummary: true
            });
        }
    });

    const totalKach = totals.total > 0 ? Number((((totals.otlich + totals.khorosh) / totals.total) * 100).toFixed(2)) : 0;
    finalRows.push({
        label: 'Итого',
        rawClass: 'Итого',
        parallelKey: 'Итого',
        ...totals,
        kachPct: totalKach,
        isSummary: true,
        isTotal: true
    });

    return finalRows;
}

function openQualitySummaryReportModal() {
    const qNum = state.reportsQuarter || 2;
    const subjFilter = document.getElementById('reports-subject-filter')?.value || 'ALL';
    const rows = buildQualityRowsData(qNum, subjFilter);

    document.getElementById('quality-report-modal-title').textContent =
        `Отчёт по качеству знаний • ${qNum} четверть${subjFilter !== 'ALL' ? ' • ' + subjFilter : ''}`;

    const bodyRowsHtml = rows.map(r => {
        const bgStyle = r.isTotal
            ? 'background:#fef3c7;font-weight:700;'
            : (r.isSummary ? 'background:#f3f4f6;font-weight:700;' : '');
        return `
            <tr style="${bgStyle}">
                <td style="border:1px solid #444;padding:6px 8px;">${escapeHtml(r.label)}</td>
                <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.total}</td>
                <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.otlich}</td>
                <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.khorosh}</td>
                <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.troechn}</td>
                <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.neusp}</td>
                <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.neatt}</td>
                <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.homeCnt}</td>
                <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.exemptCnt}</td>
                <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.arrivedCnt}</td>
                <td style="border:1px solid #444;padding:6px 8px;text-align:center;">${r.kachPct.toFixed(2)}</td>
            </tr>
        `;
    }).join('');

    const paper = document.getElementById('quality-report-paper');
    paper.innerHTML = `
        <div style="margin-bottom:10px;font-weight:700;font-size:14px;">
            Отчёт по успеваемости и % качества знаний (${qNum} четверть${subjFilter !== 'ALL' ? ', ' + escapeHtml(subjFilter) : ', все предметы'})
        </div>
        <div style="font-size:12px;color:#374151;margin-bottom:12px;">
            ${escapeHtml(getTeacherProfile().schoolFull)} • Педагог: ${escapeHtml(getTeacherProfile().fullName)}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
                <tr style="background:#f9fafb;">
                    <th rowspan="2" style="border:1px solid #444;padding:6px 8px;text-align:left;">Класс</th>
                    <th rowspan="2" style="border:1px solid #444;padding:6px 6px;text-align:center;">Всего</th>
                    <th rowspan="2" style="border:1px solid #444;padding:6px 6px;text-align:center;">Отличники</th>
                    <th rowspan="2" style="border:1px solid #444;padding:6px 6px;text-align:center;">Хорошисты</th>
                    <th rowspan="2" style="border:1px solid #444;padding:6px 6px;text-align:center;">Троечники</th>
                    <th rowspan="2" style="border:1px solid #444;padding:6px 6px;text-align:center;">Неуспевающие</th>
                    <th rowspan="2" style="border:1px solid #444;padding:6px 6px;text-align:center;">Неаттестованные</th>
                    <th colspan="3" style="border:1px solid #444;padding:6px 6px;text-align:center;">В том числе</th>
                    <th rowspan="2" style="border:1px solid #444;padding:6px 6px;text-align:center;">% качества знаний</th>
                </tr>
                <tr style="background:#f9fafb;">
                    <th style="border:1px solid #444;padding:5px 6px;text-align:center;">Домашнее обучение</th>
                    <th style="border:1px solid #444;padding:5px 6px;text-align:center;">Освобождённые</th>
                    <th style="border:1px solid #444;padding:5px 6px;text-align:center;">Вновь прибывшие</th>
                </tr>
            </thead>
            <tbody>${bodyRowsHtml}</tbody>
        </table>
    `;

    const modal = document.getElementById('quality-report-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons();
}

function closeQualitySummaryReportModal() {
    const modal = document.getElementById('quality-report-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function copyQualityReportForExcel() {
    const qNum = state.reportsQuarter || 2;
    const subjFilter = document.getElementById('reports-subject-filter')?.value || 'ALL';
    const rows = buildQualityRowsData(qNum, subjFilter);

    const line1 = ['Класс', 'Всего', 'Отличники', 'Хорошисты', 'Троечники', 'Неуспевающие', 'Неаттестованные', 'В том числе', '', '', '% качества знаний'].join('\t');
    const line2 = ['', '', '', '', '', '', '', 'Домашнее обучение', 'Освобождённые', 'Вновь прибывшие', ''].join('\t');
    const dataLines = rows.map(r => [
        r.label, r.total, r.otlich, r.khorosh, r.troechn, r.neusp, r.neatt,
        r.homeCnt, r.exemptCnt, r.arrivedCnt, r.kachPct.toFixed(2)
    ].join('\t'));

    copyTextSafe([line1, line2, ...dataLines].join('\n'));
    showToast('Таблица качества знаний скопирована для Excel (Ctrl+V)');
}

function downloadQualityReportXls() {
    const paper = document.getElementById('quality-report-paper');
    if (!paper) return;
    const qNum = state.reportsQuarter || 2;
    const xlsHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><style>table{border-collapse:collapse;}td,th{border:1px solid #000;padding:4px 6px;}</style></head>
<body>${paper.innerHTML}</body></html>`;
    const blob = new Blob([xlsHtml], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Kachestvo_znaniy_${qNum}chetvert.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Отчёт по качеству знаний (.xls) скачан');
}

// --- Годовые оценки ---
function openAnnualSummaryModal() {
    const body = document.getElementById('annual-grades-body');
    if (!body) return;
    const classes = Array.from(new Set(['7Б', '6В', '6Г', '5В', ...Object.keys(state.rosters || {})]));

    body.innerHTML = classes.map(cls => {
        const students = state.rosters[cls] || [];
        const subjects = getSubjectsForClass(cls);
        const subTables = subjects.map(subj => {
            const rows = students.map((st, idx) => {
                const ann = calcStudentAnnualMark(st.id, cls, subj);
                return `
                    <tr class="border-t border-zinc-800/70 hover:bg-neutral-900/80">
                        <td class="py-1.5 px-2.5 text-zinc-500 font-bold">${idx + 1}</td>
                        <td class="py-1.5 px-2.5 font-semibold text-white">${escapeHtml(st.name)}</td>
                        <td class="py-1.5 px-2 text-center border-l border-zinc-800">${ann.qMarks[0].markStr}</td>
                        <td class="py-1.5 px-2 text-center border-l border-zinc-800">${ann.qMarks[1].markStr}</td>
                        <td class="py-1.5 px-2 text-center border-l border-zinc-800">${ann.qMarks[2].markStr}</td>
                        <td class="py-1.5 px-2 text-center border-l border-zinc-800">${ann.qMarks[3].markStr}</td>
                        <td class="py-1.5 px-2 text-center border-l border-zinc-700 text-zinc-400 tabular-nums">${ann.avgNum || '—'}</td>
                        <td class="py-1.5 px-2 text-center border-l border-zinc-800 font-extrabold text-emerald-300">${ann.annualMark}</td>
                    </tr>
                `;
            }).join('');

            return `
                <div class="bg-neutral-950 border border-zinc-800 rounded-xl overflow-hidden">
                    <div class="px-3.5 py-2 bg-neutral-900 border-b border-zinc-800 text-xs font-bold text-amber-300">${escapeHtml(subj)}</div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr class="bg-neutral-950 text-zinc-400 border-b border-zinc-800">
                                    <th class="py-2 px-2.5 w-8">№</th>
                                    <th class="py-2 px-2.5">Ученик</th>
                                    <th class="py-2 px-2 text-center border-l border-zinc-800">I четв.</th>
                                    <th class="py-2 px-2 text-center border-l border-zinc-800">II четв.</th>
                                    <th class="py-2 px-2 text-center border-l border-zinc-800">III четв.</th>
                                    <th class="py-2 px-2 text-center border-l border-zinc-800">IV четв.</th>
                                    <th class="py-2 px-2 text-center border-l border-zinc-700">Ср. балл</th>
                                    <th class="py-2 px-2 text-center border-l border-zinc-800 text-emerald-300">Годовая</th>
                                </tr>
                            </thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                </div>
            `;
        }).join('');

        return `
            <div class="bg-neutral-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <div class="text-sm font-extrabold text-white">${escapeHtml(cls)} класс <span class="text-xs font-normal text-zinc-400">(${students.length} уч.)</span></div>
                <div class="space-y-3">${subTables}</div>
            </div>
        `;
    }).join('');

    const modal = document.getElementById('annual-grades-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeAnnualGradesModal() {
    const modal = document.getElementById('annual-grades-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function copyAnnualGradesForExcel() {
    const classes = Array.from(new Set(['7Б', '6В', '6Г', '5В', ...Object.keys(state.rosters || {})]));
    const lines = [['Класс', 'Предмет', '№', 'ФИО', 'I четв.', 'II четв.', 'III четв.', 'IV четв.', 'Ср. балл', 'Годовая'].join('\t')];
    classes.forEach(cls => {
        const students = state.rosters[cls] || [];
        getSubjectsForClass(cls).forEach(subj => {
            students.forEach((st, idx) => {
                const ann = calcStudentAnnualMark(st.id, cls, subj);
                lines.push([
                    cls, subj, idx + 1, st.name,
                    ann.qMarks[0].markStr, ann.qMarks[1].markStr, ann.qMarks[2].markStr, ann.qMarks[3].markStr,
                    ann.avgNum || '', ann.annualMark
                ].join('\t'));
            });
        });
    });
    copyTextSafe(lines.join('\n'));
    showToast('Годовые оценки скопированы для вставки в Excel');
}

function getPlannedAndRecordedAssessments(className, qNum, subjectName) {
    const recorded = computeQuarterEntries(className, qNum, subjectName);
    const sumEntries = recorded.filter(e => e.kind === 'SOR' || e.kind === 'SOCH');
    const byDate = new Map(sumEntries.map(e => [e.dateISO, e]));
    const excludedPlanned = [];

    const [qStart, qEnd] = getQuarterBounds(qNum);
    const lessonById = {};
    state.lessons.forEach(l => { lessonById[l.id] = l; });

    // 1) Подтягиваем вручную заданные СОР/СОЧ из state.sorSochConfigs (даже если оценок ещё нет)
    Object.entries(state.sorSochConfigs || {}).forEach(([jKey, cfg]) => {
        if (!cfg || !cfg.enabled || cfg.kind === 'FO') return;
        const [dateISO, lessonId] = jKey.split('__');
        if (!dateISO || !lessonId || byDate.has(dateISO)) return;
        const lesson = lessonById[lessonId];
        if (!lesson || lesson.className !== className) return;
        const [y, m, d] = dateISO.split('-').map(Number);
        const dObj = new Date(y, m - 1, d);
        if (dObj < qStart || dObj > qEnd) return;
        const ktpInfo = getLessonKtpInfo(lesson, dObj);
        const effSubj = cfg.subjectName || ktpInfo.subjectName;
        if (subjectName && effSubj !== subjectName) return;

        const topic = ktpInfo.ktpEntry ? ktpInfo.ktpEntry.topic : ktpInfo.subjectName;
        const kind = cfg.kind === 'SOCH' ? 'SOCH' : (cfg.kind === 'SOR' ? 'SOR' : (/СОЧ/i.test(topic) ? 'SOCH' : 'SOR'));
        byDate.set(dateISO, {
            jKey,
            dateISO,
            dateShort: formatDateShort(dObj),
            lessonId,
            kind,
            maxScore: cfg.maxScore || (kind === 'SOCH' ? 20 : 15),
            topic,
            recMap: state.journalRecords[jKey] || {}
        });
    });

    // 2) Подтягиваем плановые СОР/СОЧ из КТП (если учитель не пометил дату как обычный урок ФО)
    const isHomeCls = (state.lessons || []).some(l => l.className === className && l.shift === 'home');
    const courseKey = resolveKtpCourseKey(className, subjectName, isHomeCls, 1);
    const ktpList = getKtpList(courseKey);
    ktpList.forEach(item => {
        const topic = item[2] || '';
        if (!/СОР|СОЧ/i.test(topic)) return;
        const dObj = parseDDMMYYYY(item[1]);
        if (dObj < qStart || dObj > qEnd) return;
        const dateISO = toInputDateValue(dObj);
        if (byDate.has(dateISO)) return;

        const targetLesson = findLessonForClassOnDate(className, dObj);
        if (!targetLesson) return;
        const jKey = getJournalKey(dateISO, targetLesson.id);
        const rawCfg = state.sorSochConfigs[jKey];
        const defaultKind = /СОЧ/i.test(topic) ? 'SOCH' : 'SOR';

        if (rawCfg && (rawCfg.kind === 'FO' || rawCfg.enabled === false)) {
            excludedPlanned.push({
                jKey,
                dateISO,
                dateShort: formatDateShort(dObj),
                defaultKind,
                maxScore: rawCfg.maxScore || (defaultKind === 'SOCH' ? 20 : 15),
                topic
            });
            return;
        }

        const cfg = getLessonSorConfig(jKey, topic);
        const kind = cfg.kind === 'SOCH' ? 'SOCH' : 'SOR';

        const entry = {
            jKey,
            dateISO,
            dateShort: formatDateShort(dObj),
            lessonId: targetLesson.id,
            kind,
            maxScore: cfg.maxScore || (kind === 'SOCH' ? 20 : 15),
            topic,
            recMap: state.journalRecords[jKey] || {}
        };
        byDate.set(dateISO, entry);
    });

    const allSum = Array.from(byDate.values()).sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    const foEntries = recorded.filter(e => e.kind === 'FO');
    return { allEntries: [...foEntries, ...allSum], sumEntries: allSum, excludedPlanned };
}

function setGradesReportCellScore(jKey, studentId, maxScore, rawVal, inputEl, cls, subj, qNum, kindHint) {
    if (!state.sorSochConfigs[jKey]) {
        const resolvedKind = (kindHint === 'SOCH' || kindHint === 'SOR') ? kindHint : 'SOR';
        state.sorSochConfigs[jKey] = { enabled: true, kind: resolvedKind, maxScore: maxScore || (resolvedKind === 'SOCH' ? 20 : 15) };
    }
    if (!state.journalRecords[jKey]) state.journalRecords[jKey] = {};
    if (!state.journalRecords[jKey][studentId]) {
        state.journalRecords[jKey][studentId] = { status: 'present', grade: null, sorGrade: null, comment: '' };
    }

    let num = null;
    if (rawVal === '' || rawVal === null) {
        state.journalRecords[jKey][studentId].sorGrade = null;
    } else {
        num = parseFloat(String(rawVal).replace(',', '.'));
        if (isNaN(num)) return;
        num = Math.max(0, Math.min(maxScore, num));
        if (inputEl) inputEl.value = String(num);
        state.journalRecords[jKey][studentId].status = 'present';
        state.journalRecords[jKey][studentId].sorGrade = num;
    }
    invalidateQuarterCache();
    saveStateDebounced(250);

    // Точечное обновление % и итогов строки без перерисовки всей таблицы (фокус не теряется!)
    const pctSpan = inputEl?.parentElement?.querySelector('.rep-cell-pct');
    if (pctSpan) {
        pctSpan.textContent = (num !== null && maxScore > 0) ? `${Math.round((num / maxScore) * 100)}%` : '';
    }
    const tr = inputEl?.closest('tr');
    if (tr && cls && subj) {
        const { allEntries } = getPlannedAndRecordedAssessments(cls, qNum || state.reportsQuarter || 2, subj);
        const qCalc = calcStudentQuarterGrade(studentId, allEntries);
        const annCalc = calcStudentAnnualMark(studentId, cls, subj);
        const tds = tr.querySelectorAll('td');
        if (tds.length >= 3) {
            const pctTd = tds[tds.length - 3];
            const qTd = tds[tds.length - 2];
            const annTd = tds[tds.length - 1];
            if (pctTd) pctTd.textContent = qCalc.finalPct !== null ? `${qCalc.finalPct}%` : '—';
            if (qTd) {
                const qMarkCls = qCalc.mark === '5' ? 'bg-emerald-500/20 text-emerald-300' : (qCalc.mark === '4' ? 'bg-amber-400/20 text-amber-300' : (qCalc.mark === '3' ? 'bg-orange-500/20 text-orange-300' : (qCalc.mark === '2' ? 'bg-red-600/25 text-red-300' : 'text-zinc-500')));
                qTd.innerHTML = `<span class="inline-block px-2 py-0.5 rounded-md text-xs font-extrabold ${qMarkCls}">${qCalc.mark}</span>`;
            }
            if (annTd) {
                const annMarkCls = annCalc.annualMark === '5' ? 'bg-emerald-500 text-neutral-950' : (annCalc.annualMark === '4' ? 'bg-amber-400 text-neutral-950' : (annCalc.annualMark === '3' ? 'bg-orange-500 text-neutral-950' : (annCalc.annualMark === '2' ? 'bg-red-600 text-white' : 'bg-neutral-800 text-zinc-500')));
                annTd.innerHTML = `<span class="inline-block px-2 py-0.5 rounded-md text-xs font-extrabold ${annMarkCls}">${annCalc.annualMark}</span>`;
            }
        }
    }
}

function handleGradesReportKeydown(e, inputEl) {
    if (e.key === 'Enter') {
        e.preventDefault();
        const colKey = inputEl.getAttribute('data-col-jkey');
        const sameCol = Array.from(document.querySelectorAll(`input[data-col-jkey="${colKey}"]`));
        const idx = sameCol.indexOf(inputEl);
        if (idx !== -1 && idx + 1 < sameCol.length) {
            sameCol[idx + 1].focus();
            sameCol[idx + 1].select();
        } else {
            inputEl.blur();
        }
    }
}

function editAssessmentMaxScoreFromReport(jKey, currentMax) {
    const val = prompt('Укажите максимальный балл для этой работы (СОР/СОЧ):', String(currentMax));
    if (val === null) return;
    const num = parseFloat(val.replace(',', '.'));
    if (isNaN(num) || num <= 0) {
        showToast('Введите положительное число');
        return;
    }
    const cur = state.sorSochConfigs[jKey] || {};
    state.sorSochConfigs[jKey] = { ...cur, enabled: true, maxScore: num, kind: cur.kind === 'SOCH' ? 'SOCH' : (cur.kind || 'SOR') };
    saveState();
    renderGradesAndReportsSection();
    showToast(`Макс. балл обновлён: ${num}`);
}

function setAssessmentKindFromReport(jKey, newKind, currentMax = 15) {
    const cur = state.sorSochConfigs[jKey] || {};
    if (newKind === 'FO') {
        state.sorSochConfigs[jKey] = { ...cur, enabled: false, kind: 'FO', maxScore: cur.maxScore || currentMax || 15 };
        saveState();
        renderGradesAndReportsSection();
        showToast('Урок помечен как обычный (ФО) и убран из СОР/СОЧ');
    } else {
        const validKind = newKind === 'SOCH' ? 'SOCH' : 'SOR';
        const defMax = cur.maxScore || currentMax || (validKind === 'SOCH' ? 20 : 15);
        state.sorSochConfigs[jKey] = { ...cur, enabled: true, kind: validKind, maxScore: defMax };
        saveState();
        renderGradesAndReportsSection();
        showToast(`Вид урока изменён: ${validKind === 'SOCH' ? 'СОЧ' : 'СОР'}`);
    }
}

function openAddAssessmentModal(cls, subj, qNum) {
    document.getElementById('add-assess-class').value = cls;
    document.getElementById('add-assess-subject').value = subj;
    document.getElementById('add-assess-quarter').value = String(qNum || state.reportsQuarter || 2);
    document.getElementById('add-assess-subtitle').textContent = `${cls} класс • ${subj} (${qNum} четв.)`;

    const dateInput = document.getElementById('add-assess-date');
    if (dateInput) {
        const now = new Date();
        const [qStart, qEnd] = getQuarterBounds(qNum || 2);
        const defDate = (now >= qStart && now <= qEnd) ? now : qStart;
        dateInput.value = toInputDateValue(defDate);
    }
    const kindSel = document.getElementById('add-assess-kind');
    if (kindSel) kindSel.value = 'SOR';
    const maxInp = document.getElementById('add-assess-max');
    if (maxInp) maxInp.value = '15';
    handleAddAssessKindChange();

    const modal = document.getElementById('add-assessment-modal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
    if (window.lucide) lucide.createIcons();
}

function closeAddAssessmentModal() {
    const modal = document.getElementById('add-assessment-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function handleAddAssessKindChange() {
    const kind = document.getElementById('add-assess-kind')?.value || 'SOR';
    const wrap = document.getElementById('add-assess-max-wrap');
    const maxInp = document.getElementById('add-assess-max');
    if (wrap) {
        wrap.style.display = kind === 'FO' ? 'none' : 'block';
    }
    if (maxInp) {
        if (kind === 'SOCH' && maxInp.value === '15') maxInp.value = '20';
        else if (kind === 'SOR' && maxInp.value === '20') maxInp.value = '15';
    }
}

function saveAddAssessmentForm(e) {
    e.preventDefault();
    const cls = document.getElementById('add-assess-class').value;
    const subj = document.getElementById('add-assess-subject').value;
    const dateISO = document.getElementById('add-assess-date').value;
    const kind = document.getElementById('add-assess-kind').value;
    const maxScore = parseFloat(document.getElementById('add-assess-max').value) || (kind === 'SOCH' ? 20 : 15);
    if (!dateISO || !cls) return;

    const [y, m, d] = dateISO.split('-').map(Number);
    const dObj = new Date(y, m - 1, d);
    const jsD = dObj.getDay();
    if (jsD === 0 || jsD === 6) {
        showToast('Выберите учебный день (Пн–Пт)');
        return;
    }

    // Ищем урок этого класса и предмета на выбранную дату
    const dayLessons = state.lessons.filter(l => l.className === cls && Number(l.day) === jsD);
    let targetLesson = dayLessons.find(l => getLessonKtpInfo(l, dObj).subjectName === subj) || dayLessons[0];
    if (!targetLesson) {
        targetLesson = state.lessons.find(l => l.className === cls && getLessonKtpInfo(l, getDateForDayOfWeek(state.selectedMonday, l.day)).subjectName === subj)
            || findLessonForClassOnDate(cls, dObj);
    }
    if (!targetLesson) {
        showToast(`Не найден урок для класса ${cls}`);
        return;
    }

    const jKey = getJournalKey(dateISO, targetLesson.id);
    state.sorSochConfigs[jKey] = {
        enabled: kind !== 'FO',
        kind,
        maxScore: kind === 'FO' ? 10 : maxScore,
        subjectName: subj
    };
    saveState();
    closeAddAssessmentModal();
    renderGradesAndReportsSection();
    const labelMap = { SOR: 'СОР', SOCH: 'СОЧ', FO: 'Обычный урок (ФО)' };
    showToast(`${formatDateShort(dObj)} (${cls}): установлен вид «${labelMap[kind] || kind}»`);
}

function openMoveAssessmentDateModal(oldJKey, cls, subj, oldDateISO, kind, maxScore) {
    document.getElementById('move-assess-old-jkey').value = oldJKey;
    document.getElementById('move-assess-class').value = cls;
    document.getElementById('move-assess-subject').value = subj;
    document.getElementById('move-assess-old-date').value = oldDateISO;
    document.getElementById('move-assess-kind').value = kind || 'SOR';
    document.getElementById('move-assess-max').value = String(maxScore || 15);
    document.getElementById('move-assess-subtitle').textContent = `${cls} класс • ${subj}`;
    document.getElementById('move-assess-new-date').value = oldDateISO;

    const recMap = state.journalRecords[oldJKey] || {};
    const gradedCnt = Object.values(recMap).filter(r => r && typeof r.sorGrade === 'number').length;
    const [y, m, d] = oldDateISO.split('-').map(Number);
    const oldShort = formatDateShort(new Date(y, m - 1, d));
    const kindLabel = kind === 'SOCH' ? 'СОЧ' : 'СОР';
    document.getElementById('move-assess-info').innerHTML = `
        <div>Текущая дата: <strong class="text-amber-300">${oldShort}</strong> (<strong class="text-white">${kindLabel}</strong>, макс. ${maxScore} б.)</div>
        <div class="mt-1">Оценок к переносу: <strong class="text-emerald-400">${gradedCnt}</strong></div>
    `;

    const modal = document.getElementById('move-assessment-modal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
    if (window.lucide) lucide.createIcons();
}

function closeMoveAssessmentDateModal() {
    const modal = document.getElementById('move-assessment-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function saveMoveAssessmentDateForm(e) {
    e.preventDefault();
    const oldJKey = document.getElementById('move-assess-old-jkey').value;
    const cls = document.getElementById('move-assess-class').value;
    const subj = document.getElementById('move-assess-subject').value;
    const oldDateISO = document.getElementById('move-assess-old-date').value;
    const kind = document.getElementById('move-assess-kind').value === 'SOCH' ? 'SOCH' : 'SOR';
    const maxScore = parseFloat(document.getElementById('move-assess-max').value) || (kind === 'SOCH' ? 20 : 15);
    const newDateISO = document.getElementById('move-assess-new-date').value;

    if (!newDateISO || newDateISO === oldDateISO) {
        closeMoveAssessmentDateModal();
        return;
    }

    const [ny, nm, nd] = newDateISO.split('-').map(Number);
    const newDateObj = new Date(ny, nm - 1, nd);
    const jsD = newDateObj.getDay();
    if (jsD === 0 || jsD === 6) {
        showToast('Выберите учебный день (Пн–Пт)');
        return;
    }

    const dayLessons = state.lessons.filter(l => l.className === cls && Number(l.day) === jsD);
    let targetLesson = dayLessons.find(l => getLessonKtpInfo(l, newDateObj).subjectName === subj) || dayLessons[0];
    if (!targetLesson) {
        targetLesson = state.lessons.find(l => l.className === cls && getLessonKtpInfo(l, getDateForDayOfWeek(state.selectedMonday, l.day)).subjectName === subj)
            || findLessonForClassOnDate(cls, newDateObj);
    }
    if (!targetLesson) {
        showToast(`Не найден урок для класса ${cls}`);
        return;
    }

    const newJKey = getJournalKey(newDateISO, targetLesson.id);
    if (newJKey === oldJKey) {
        closeMoveAssessmentDateModal();
        return;
    }

    if (typeof pushAutoSnapshot === 'function') {
        pushAutoSnapshot(`Перенос ${kind === 'SOCH' ? 'СОЧ' : 'СОР'} (${cls}) с ${oldDateISO} на ${newDateISO}`);
    }

    // Переносим только баллы СОР/СОЧ (sorGrade), не трогая ФО и посещаемость старого дня
    const oldRecMap = state.journalRecords[oldJKey] || {};
    if (!state.journalRecords[newJKey]) state.journalRecords[newJKey] = {};
    let movedCount = 0;
    Object.entries(oldRecMap).forEach(([stId, rec]) => {
        if (rec && typeof rec.sorGrade === 'number') {
            if (!state.journalRecords[newJKey][stId]) {
                state.journalRecords[newJKey][stId] = { status: 'present', grade: null, sorGrade: null, comment: '' };
            }
            state.journalRecords[newJKey][stId].sorGrade = rec.sorGrade;
            rec.sorGrade = null;
            movedCount++;
        }
    });

    // Старую дату помечаем как обычный урок (ФО), чтобы не вернулась из КТП
    state.sorSochConfigs[oldJKey] = { enabled: false, kind: 'FO', maxScore, subjectName: subj };
    // Новую дату помечаем как СОР/СОЧ с сохранением предмета (не пропадёт при переносе на другой день недели!)
    state.sorSochConfigs[newJKey] = { enabled: true, kind, maxScore, subjectName: subj };

    saveState();
    closeMoveAssessmentDateModal();
    renderGradesAndReportsSection();
    renderAll();
    showToast(`${kind === 'SOCH' ? 'СОЧ' : 'СОР'} перенесён на ${formatDateShort(newDateObj)} (перенесено оценок: ${movedCount})`);
}

function renderRiskMonitor() {
    const box = document.getElementById('risk-monitor-container');
    if (!box) return;
    const qNum = state.reportsQuarter || 2;
    const subjFilter = document.getElementById('reports-subject-filter')?.value || 'ALL';
    const classes = Array.from(new Set([
        ...Object.keys(state.rosters || {}),
        ...(state.lessons || []).map(l => l.className).filter(Boolean)
    ]));

    const lowRisk = [];
    const highAbsences = [];
    const ungradedAlert = [];
    const borderline = [];
    const sorDebtors = [];

    classes.forEach(cls => {
        const students = state.rosters[cls] || [];
        const subjects = getSubjectsForClass(cls);
        const activeSubjs = subjFilter === 'ALL' ? subjects : subjects.filter(s => s === subjFilter);

        activeSubjs.forEach(subj => {
            const entries = computeQuarterEntries(cls, qNum, subj);
            if (!entries.length) return;
            const foEntriesCount = entries.filter(e => e.kind === 'FO').length;
            const sumEntries = entries.filter(e => e.kind === 'SOR' || e.kind === 'SOCH');

            // Должники по уже проведённым СОР/СОЧ (класс писал, а у ученика нет балла)
            sumEntries.forEach(se => {
                const recMap = se.recMap || {};
                const wroteCount = Object.values(recMap).filter(r => r && typeof r.sorGrade === 'number').length;
                if (wroteCount === 0) return;
                students.forEach(st => {
                    const r = recMap[st.id];
                    if (!r || typeof r.sorGrade !== 'number') {
                        sorDebtors.push({
                            cls, subj, stId: st.id, name: st.name,
                            kind: se.kind === 'SOCH' ? 'СОЧ' : 'СОР',
                            dateShort: se.dateShort,
                            wasAbsent: Boolean(r && r.status === 'absent')
                        });
                    }
                });
            });

            students.forEach(st => {
                const calc = calcStudentQuarterGrade(st.id, entries);
                if (calc.finalPct !== null && calc.finalPct < 50) {
                    lowRisk.push({ cls, subj, stId: st.id, name: st.name, pct: calc.finalPct, mark: calc.mark });
                } else if (calc.foAvg !== '—' && parseFloat(calc.foAvg) < 5) {
                    lowRisk.push({ cls, subj, stId: st.id, name: st.name, pct: Math.round(parseFloat(calc.foAvg) * 10), mark: 'ФО<' + 5 });
                }
                if (calc.finalPct !== null && ((calc.finalPct >= 62 && calc.finalPct <= 64) || (calc.finalPct >= 82 && calc.finalPct <= 84))) {
                    const targetMark = calc.finalPct >= 82 ? '5' : '4';
                    const needPct = (calc.finalPct >= 82 ? 85 : 65) - calc.finalPct;
                    borderline.push({ cls, subj, stId: st.id, name: st.name, pct: calc.finalPct, targetMark, needPct });
                }
                if (calc.absences >= 3) {
                    highAbsences.push({ cls, subj, stId: st.id, name: st.name, absences: calc.absences });
                }
                if (foEntriesCount >= 3 && calc.foAvg === '—' && calc.absences < foEntriesCount) {
                    ungradedAlert.push({ cls, subj, stId: st.id, name: st.name });
                }
            });
        });
    });

    window._lastRiskSnapshot = { qNum, lowRisk, highAbsences, ungradedAlert, borderline, sorDebtors };

    if (!lowRisk.length && !highAbsences.length && !ungradedAlert.length && !borderline.length && !sorDebtors.length) {
        box.innerHTML = '';
        return;
    }

    box.innerHTML = `
        <div class="bg-neutral-900 border border-red-500/35 rounded-2xl p-4 space-y-3 shadow-md">
            <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="flex items-center gap-2 flex-wrap">
                    <span class="px-2 py-0.5 rounded-lg bg-red-600/20 text-red-300 border border-red-500/35 text-xs font-extrabold">⚠️ Зона внимания (${qNum} четв.)</span>
                    <span class="text-xs text-zinc-400">Автоматический мониторинг по журналу, долгам СОР/СОЧ и пограничным оценкам</span>
                </div>
                <div class="flex items-center gap-2 flex-wrap">
                    ${sorDebtors.length ? `<button type="button" onclick="copySorDebtorsReport()" class="px-3 py-1 rounded-lg bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white border border-red-500/40 text-xs font-bold transition">📌 Должники СОР/СОЧ (${sorDebtors.length})</button>` : ''}
                    <button type="button" onclick="copyRiskMonitorReport()" class="px-3 py-1 rounded-lg bg-neutral-800 hover:bg-amber-400 text-amber-300 hover:text-neutral-950 border border-amber-400/35 text-xs font-bold transition">📋 Скопировать сводку</button>
                </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 text-xs">
                <div class="bg-neutral-950 border border-sky-500/30 rounded-xl p-3 space-y-1.5">
                    <div class="font-bold text-sky-300">🎯 Пограничные (${borderline.length})</div>
                    ${borderline.length ? borderline.slice(0, 6).map(x => `
                        <button type="button" onclick="openStudentCardModal('${escapeJsArg(x.cls)}', '${escapeJsArg(x.stId)}')" class="w-full text-left flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-neutral-900 transition" title="${escapeHtml(x.subj)}: не хватает ${x.needPct}% до «${x.targetMark}»">
                            <span class="text-zinc-200 truncate"><strong class="text-amber-300">${escapeHtml(x.cls)}</strong> ${escapeHtml(x.name)}</span>
                            <span class="${x.targetMark === '5' ? 'text-emerald-400' : 'text-sky-400'} font-bold shrink-0">${x.pct}% →${x.targetMark}</span>
                        </button>
                    `).join('') : '<div class="text-zinc-500">Нет на границе 62–64% / 82–84%</div>'}
                </div>
                <div class="bg-neutral-950 border border-rose-500/30 rounded-xl p-3 space-y-1.5">
                    <div class="font-bold text-rose-300">📌 Долги СОР/СОЧ (${sorDebtors.length})</div>
                    ${sorDebtors.length ? sorDebtors.slice(0, 6).map(x => `
                        <button type="button" onclick="openStudentCardModal('${escapeJsArg(x.cls)}', '${escapeJsArg(x.stId)}')" class="w-full text-left flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-neutral-900 transition" title="${escapeHtml(x.subj)} • ${x.kind} от ${x.dateShort}">
                            <span class="text-zinc-200 truncate"><strong class="text-amber-300">${escapeHtml(x.cls)}</strong> ${escapeHtml(x.name)}</span>
                            <span class="text-rose-300 font-bold shrink-0">${x.kind} ${x.dateShort}</span>
                        </button>
                    `).join('') : '<div class="text-zinc-500">Все СОР/СОЧ сданы</div>'}
                </div>
                <div class="bg-neutral-950 border border-red-500/25 rounded-xl p-3 space-y-1.5">
                    <div class="font-bold text-red-300">📉 Низкий результат (${lowRisk.length})</div>
                    ${lowRisk.length ? lowRisk.slice(0, 6).map(x => `
                        <button type="button" onclick="openStudentCardModal('${escapeJsArg(x.cls)}', '${escapeJsArg(x.stId)}')" class="w-full text-left flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-neutral-900 transition">
                            <span class="text-zinc-200 truncate"><strong class="text-amber-300">${escapeHtml(x.cls)}</strong> ${escapeHtml(x.name)}</span>
                            <span class="text-red-400 font-bold shrink-0">${x.pct}%</span>
                        </button>
                    `).join('') : '<div class="text-zinc-500">Нет учащихся в группе риска</div>'}
                </div>
                <div class="bg-neutral-950 border border-orange-500/25 rounded-xl p-3 space-y-1.5">
                    <div class="font-bold text-orange-300">🚪 Пропуски 3+ (${highAbsences.length})</div>
                    ${highAbsences.length ? highAbsences.slice(0, 6).map(x => `
                        <button type="button" onclick="openStudentCardModal('${escapeJsArg(x.cls)}', '${escapeJsArg(x.stId)}')" class="w-full text-left flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-neutral-900 transition">
                            <span class="text-zinc-200 truncate"><strong class="text-amber-300">${escapeHtml(x.cls)}</strong> ${escapeHtml(x.name)}</span>
                            <span class="text-orange-400 font-bold shrink-0">${x.absences} Н</span>
                        </button>
                    `).join('') : '<div class="text-zinc-500">Систематических пропусков нет</div>'}
                </div>
                <div class="bg-neutral-950 border border-amber-400/25 rounded-xl p-3 space-y-1.5">
                    <div class="font-bold text-amber-300">❓ Без ФО (${ungradedAlert.length})</div>
                    ${ungradedAlert.length ? ungradedAlert.slice(0, 6).map(x => `
                        <button type="button" onclick="openStudentCardModal('${escapeJsArg(x.cls)}', '${escapeJsArg(x.stId)}')" class="w-full text-left flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-neutral-900 transition">
                            <span class="text-zinc-200 truncate"><strong class="text-amber-300">${escapeHtml(x.cls)}</strong> ${escapeHtml(x.name)}</span>
                            <span class="text-zinc-400 shrink-0">спросить</span>
                        </button>
                    `).join('') : '<div class="text-zinc-500">У всех накоплены оценки ФО</div>'}
                </div>
            </div>
        </div>
    `;
}

function copySorDebtorsReport() {
    const snap = window._lastRiskSnapshot;
    if (!snap || !snap.sorDebtors || !snap.sorDebtors.length) {
        showToast('Должников по СОР/СОЧ нет');
        return;
    }
    const byClass = {};
    snap.sorDebtors.forEach(d => {
        if (!byClass[d.cls]) byClass[d.cls] = [];
        byClass[d.cls].push(`• ${d.name} — ${d.kind} (${d.subj}, ${d.dateShort})${d.wasAbsent ? ' [отсутствовал]' : ''}`);
    });
    const lines = [`📌 Должники по СОР/СОЧ (${snap.qNum} четверть):`, ''];
    Object.entries(byClass).forEach(([cls, items]) => {
        lines.push(`【${cls} класс】`);
        lines.push(...items);
        lines.push('');
    });
    lines.push(`Педагог: ${getTeacherProfile().shortName}`);
    copyTextSafe(lines.join('\n').trim());
    showToast(`📌 Список должников (${snap.sorDebtors.length}) скопирован для кл. руководителя`);
}

function copyRiskMonitorReport() {
    const snap = window._lastRiskSnapshot;
    if (!snap) return;
    const lines = [`⚠️ Сводка «Зона внимания» (${snap.qNum} четверть):`];
    if (snap.borderline && snap.borderline.length) {
        lines.push('\n🎯 Пограничные оценки (можно вытянуть):');
        snap.borderline.forEach(x => lines.push(`• ${x.cls} — ${x.name} (${x.subj}): ${x.pct}% (до «${x.targetMark}» нужно +${x.needPct}%)`));
    }
    if (snap.sorDebtors && snap.sorDebtors.length) {
        lines.push('\n📌 Должники по СОР/СОЧ:');
        snap.sorDebtors.forEach(x => lines.push(`• ${x.cls} — ${x.name}: ${x.kind} от ${x.dateShort} (${x.subj})`));
    }
    if (snap.lowRisk.length) {
        lines.push('\n📉 Низкий результат:');
        snap.lowRisk.forEach(x => lines.push(`• ${x.cls} — ${x.name} (${x.subj}): ${x.pct}%`));
    }
    if (snap.highAbsences.length) {
        lines.push('\n🚪 Частые пропуски (3+):');
        snap.highAbsences.forEach(x => lines.push(`• ${x.cls} — ${x.name} (${x.subj}): ${x.absences} Н`));
    }
    if (snap.ungradedAlert.length) {
        lines.push('\n❓ Без оценок ФО (нужно опросить):');
        snap.ungradedAlert.forEach(x => lines.push(`• ${x.cls} — ${x.name} (${x.subj})`));
    }
    copyTextSafe(lines.join('\n'));
    showToast('Сводка «Зона внимания» скопирована');
}

// ==========================================
// 18.13. V12: КОНТРОЛЬ EDUMARK, ВЫГРУЗКА КСП (.DOC) И ТАБЕЛЬ НАДОМНОГО ОБУЧЕНИЯ 5В (.DOC)
// ==========================================
function isEdumarkSyncedForDate(lessonId, dateISO) {
    const key = getMaterialsKey(dateISO, lessonId);
    return Boolean(state.edumarkSyncedByDate && state.edumarkSyncedByDate[key]);
}

function setEdumarkSyncedForDate(lessonId, dateISO, isSynced) {
    if (!state.edumarkSyncedByDate) state.edumarkSyncedByDate = {};
    const key = getMaterialsKey(dateISO, lessonId);
    if (isSynced) state.edumarkSyncedByDate[key] = true;
    else delete state.edumarkSyncedByDate[key];
    saveState();
}

function toggleEdumarkSynced(lessonId, dateISO) {
    const next = !isEdumarkSyncedForDate(lessonId, dateISO);
    setEdumarkSyncedForDate(lessonId, dateISO, next);
    renderAll();
    showToast(next ? '✓ Отмечено: оценки перенесены в Edumark' : 'Отметка Edumark снята');
}

function downloadLessonKspDoc() {
    const ctx = state.activeMaterialsContext;
    if (!ctx) return;
    const goals = (document.getElementById('mat-goals')?.value || '').trim();
    const handouts = (document.getElementById('mat-handouts')?.value || '').trim();
    const homework = (document.getElementById('mat-homework')?.value || '').trim();
    const extra = (document.getElementById('mat-extra')?.value || '').trim();

    const presList = [];
    document.querySelectorAll('#mat-presentations-list .pres-link-row').forEach(row => {
        const t = row.querySelector('.pres-title-input')?.value.trim() || '';
        const u = row.querySelector('.pres-url-input')?.value.trim() || '';
        if (t || u) presList.push(u ? `${t || 'Ресурс'} (${u})` : t);
    });

    const resourcesText = [extra, ...presList].filter(Boolean).join('; ') || 'Учебник, презентация, раздаточный материал';
    const docHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>КСП — ${escapeHtml(ctx.className)} (${escapeHtml(ctx.dateDisplay)})</title>
<style>
  body { font-family: "Times New Roman", serif; font-size: 11.5pt; color: #000; line-height: 1.35; }
  h2 { text-align: center; font-size: 13pt; margin: 0 0 10pt; text-transform: uppercase; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 10pt; }
  th, td { border: 1px solid #000; padding: 5pt 6pt; vertical-align: top; }
  th { background: #f3f4f6; text-align: left; font-weight: bold; }
  .pre { white-space: pre-wrap; }
</style>
</head>
<body>
  <h2>Краткосрочный план урока (КСП)</h2>
  <table>
    <tr><th style="width:28%;">Организация образования</th><td>${escapeHtml(getTeacherProfile().schoolFull)}</td></tr>
    <tr><th>Предмет / Класс</th><td>${escapeHtml(ctx.subjectName)} • ${escapeHtml(ctx.className)} класс</td></tr>
    <tr><th>ФИО педагога</th><td>${escapeHtml(getTeacherProfile().fullName)}</td></tr>
    <tr><th>Дата</th><td>${escapeHtml(ctx.dateDisplay)}</td></tr>
    <tr><th>Тема урока (по КТП)</th><td><strong>${escapeHtml(ctx.ktpTopic)}</strong></td></tr>
    <tr><th>Цели урока / Критерии успеха</th><td class="pre">${escapeHtml(goals || '1. Освоить ключевые понятия и правила темы урока.\n2. Применить знания на практике с формативным оцениванием (1–10 баллов).')}</td></tr>
    <tr><th>Ресурсы и оборудование</th><td>${escapeHtml(resourcesText)}</td></tr>
  </table>

  <table>
    <thead>
      <tr>
<th style="width:18%;">Этап урока / Время</th>
<th style="width:42%;">Действия педагога и задания</th>
<th style="width:22%;">Оценивание (ФО 1–10)</th>
<th style="width:18%;">Ресурсы</th>
      </tr>
    </thead>
    <tbody>
      <tr>
<td><strong>Начало урока</strong><br>(5 мин)</td>
<td>Организационный момент, проверка готовности, постановка темы и целей урока. Актуализация опорных знаний.</td>
<td>Устная похвала, обратная связь</td>
<td>Доска / проектор</td>
      </tr>
      <tr>
<td><strong>Середина урока</strong><br>(30 мин)</td>
<td class="pre">${escapeHtml(handouts || 'Объяснение материала, первичное закрепление и выполнение практических заданий по теме урока.')}</td>
<td>ФО по дескрипторам (1–10 баллов), взаимопроверка</td>
<td>Карточки А4, учебник, слайды</td>
      </tr>
      <tr>
<td><strong>Конец урока и Д/З</strong><br>(5 мин)</td>
<td class="pre">Рефлексия итогов урока.\n<strong>Домашнее задание:</strong> ${escapeHtml(homework || 'Повторить правило по теме урока, выполнить упражнение по учебнику.')}</td>
<td>Самооценка, выставление ФО в журнал</td>
<td>Дневник / Edumark</td>
      </tr>
    </tbody>
  </table>
</body>
</html>`;

    const blob = new Blob([docHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KSP_${ctx.className}_${ctx.dateISO}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('📄 КСП урока (.doc) скачан для Word');
}

function downloadHomeschoolLogDoc() {
    const qNum = state.reportsQuarter || 2;
    const [qStart, qEnd] = getQuarterBounds(qNum);
    const students = state.rosters['5В'] || [];
    const studentName = students[0]?.name || 'Ученик 5В (надомное обучение)';
    const studentId = students[0]?.id || '5В_init_0';

    const homeLessons = state.lessons.filter(l => (l.className || '').toUpperCase() === '5В' || l.shift === 'home');
    const rows = [];

    // Собираем все плановые и проведённые даты 5В в выбранной четверти
    const cur = new Date(qStart.getFullYear(), qStart.getMonth(), qStart.getDate());
    while (cur <= qEnd) {
        const jsDay = cur.getDay();
        const dateISO = toInputDateValue(cur);
        homeLessons
            .filter(l => Number(l.day) === jsDay)
            .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))
            .forEach(l => {
                const ktp = getLessonKtpInfo(l, cur);
                const jKey = getJournalKey(dateISO, l.id);
                const rec = (state.journalRecords[jKey] || {})[studentId];
                const isDone = isLessonCompletedForDate(l, dateISO);
                const hasData = Boolean(rec && (typeof rec.grade === 'number' || typeof rec.sorGrade === 'number' || rec.status === 'absent' || (rec.comment && rec.comment.trim())));
                if (!isDone && !hasData && !ktp.ktpEntry) return;

                let markStr = '—';
                if (rec) {
                    if (rec.status === 'absent') markStr = 'Н';
                    else {
                        const parts = [];
                        if (typeof rec.grade === 'number') parts.push(`ФО: ${rec.grade}`);
                        if (typeof rec.sorGrade === 'number') {
                            const cfg = getLessonSorConfig(jKey, ktp.ktpEntry ? ktp.ktpEntry.topic : '');
                            parts.push(`СОР/СОЧ: ${rec.sorGrade}/${cfg.maxScore || 20}`);
                        }
                        if (parts.length) markStr = parts.join('; ');
                        else if (isDone) markStr = 'Проведено';
                    }
                } else if (isDone) {
                    markStr = 'Проведено';
                }

                rows.push({
                    dateDisplay: formatDateDDMMYYYY(cur),
                    subject: ktp.subjectName,
                    topic: ktp.ktpEntry ? `№${ktp.ktpEntry.num}. ${ktp.ktpEntry.topic}` : ktp.subjectName,
                    markStr,
                    comment: (rec && rec.comment) ? rec.comment : ''
                });
            });
        cur.setDate(cur.getDate() + 1);
    }

    const rowsHtml = rows.map((r, i) => `
        <tr>
            <td style="text-align:center;">${i + 1}</td>
            <td style="text-align:center;white-space:nowrap;">${r.dateDisplay}</td>
            <td>${escapeHtml(r.subject)}</td>
            <td>${escapeHtml(r.topic)}</td>
            <td style="text-align:center;">${escapeHtml(r.markStr)}</td>
            <td>${escapeHtml(r.comment)}</td>
        </tr>
    `).join('');

    const docHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>Табель надомного обучения 5В (${qNum} четверть)</title>
<style>
  body { font-family: "Times New Roman", serif; font-size: 11pt; color: #000; }
  h2 { text-align: center; font-size: 13pt; margin: 0 0 8pt; }
  .meta { margin-bottom: 10pt; font-size: 11pt; line-height: 1.45; }
  table { border-collapse: collapse; width: 100%; font-size: 10.5pt; }
  th, td { border: 1px solid #000; padding: 4pt 5pt; vertical-align: top; }
  th { background: #f3f4f6; font-weight: bold; }
</style>
</head>
<body>
  <h2>ТАБЕЛЬ ПРОВЕДЁННЫХ ЗАНЯТИЙ НАДОМНОГО ОБУЧЕНИЯ (${qNum} ЧЕТВЕРТЬ)</h2>
  <div class="meta">
    <strong>Организация образования:</strong> ${escapeHtml(getTeacherProfile().schoolFull)}<br>
    <strong>Класс / Учащийся:</strong> 5 «В» — ${escapeHtml(studentName)}<br>
    <strong>Педагог:</strong> ${escapeHtml(getTeacherProfile().fullName)}<br>
    <strong>Всего занятий в табеле:</strong> ${rows.length}
  </div>
  <table>
    <thead>
      <tr>
<th style="width:5%;">№</th>
<th style="width:13%;">Дата</th>
<th style="width:20%;">Предмет</th>
<th style="width:37%;">Тема урока по КТП</th>
<th style="width:13%;">Оценка / Статус</th>
<th style="width:12%;">Примечание</th>
      </tr>
    </thead>
    <tbody>${rowsHtml || '<tr><td colspan="6" style="text-align:center;">Нет данных за выбранную четверть</td></tr>'}</tbody>
  </table>
  <p style="margin-top:20pt;">Педагог: ${escapeHtml(getTeacherProfile().shortName)} ___________________ &nbsp;&nbsp;&nbsp; Родитель: ___________________</p>
</body>
</html>`;

    const blob = new Blob([docHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Tabel_Nadomnoe_5V_${qNum}chetvert.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`🏠 Табель надомного обучения 5В (${qNum} четв.) скачан`);
}


// Регистрация публичного API модуля в глобальной области и ES-экспорт
Object.assign(globalThis, {
  printReportPaper,
  setReportsQuarter,
  getSubjectsForClass,
  calcStudentAnnualMark,
  renderGradesAndReportsSection,
  getKtpGoalsForReport,
  computeAssessmentRowStats,
  openSorAnalysisReportModal,
  closeSorReportModal,
  enrichSorReportWithAi,
  copySorReportText,
  downloadSorReportDoc,
  buildQualityRowsData,
  openQualitySummaryReportModal,
  closeQualitySummaryReportModal,
  copyQualityReportForExcel,
  downloadQualityReportXls,
  openAnnualSummaryModal,
  closeAnnualGradesModal,
  copyAnnualGradesForExcel,
  getPlannedAndRecordedAssessments,
  setGradesReportCellScore,
  handleGradesReportKeydown,
  editAssessmentMaxScoreFromReport,
  setAssessmentKindFromReport,
  openAddAssessmentModal,
  closeAddAssessmentModal,
  handleAddAssessKindChange,
  saveAddAssessmentForm,
  openMoveAssessmentDateModal,
  closeMoveAssessmentDateModal,
  saveMoveAssessmentDateForm,
  renderRiskMonitor,
  copySorDebtorsReport,
  copyRiskMonitorReport,
  isEdumarkSyncedForDate,
  setEdumarkSyncedForDate,
  toggleEdumarkSynced,
  downloadLessonKspDoc,
  downloadHomeschoolLogDoc,
});

export {
  printReportPaper,
  setReportsQuarter,
  getSubjectsForClass,
  calcStudentAnnualMark,
  renderGradesAndReportsSection,
  getKtpGoalsForReport,
  computeAssessmentRowStats,
  openSorAnalysisReportModal,
  closeSorReportModal,
  enrichSorReportWithAi,
  copySorReportText,
  downloadSorReportDoc,
  buildQualityRowsData,
  openQualitySummaryReportModal,
  closeQualitySummaryReportModal,
  copyQualityReportForExcel,
  downloadQualityReportXls,
  openAnnualSummaryModal,
  closeAnnualGradesModal,
  copyAnnualGradesForExcel,
  getPlannedAndRecordedAssessments,
  setGradesReportCellScore,
  handleGradesReportKeydown,
  editAssessmentMaxScoreFromReport,
  setAssessmentKindFromReport,
  openAddAssessmentModal,
  closeAddAssessmentModal,
  handleAddAssessKindChange,
  saveAddAssessmentForm,
  openMoveAssessmentDateModal,
  closeMoveAssessmentDateModal,
  saveMoveAssessmentDateForm,
  renderRiskMonitor,
  copySorDebtorsReport,
  copyRiskMonitorReport,
  isEdumarkSyncedForDate,
  setEdumarkSyncedForDate,
  toggleEdumarkSynced,
  downloadLessonKspDoc,
  downloadHomeschoolLogDoc,
};
