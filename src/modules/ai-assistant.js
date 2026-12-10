// Умный помощник учителя, раздел «ИИ-методист», память рефлексий и ИИ-черновик урока

// ==========================================
// 13. ИНТЕРАКТИВНЫЙ ПОМОЩНИК РАСПИСАНИЯ И ЖУРНАЛА
// ==========================================
let assistantHistory = [
    {
        role: 'bot',
        text: 'Здравствуйте! Я умею работать с расписанием, журналом, заданиями и таблицами оценок по датам (текстом и по фото):\n• Таблица из Excel / Кунделик: вставьте прямо сюда с датами в шапке — разнесу оценки по всем датам!\n• Построчно: «7Б оценки:\n02.12 Иванова 9, Петров 8\n04.12 Иванова 10, Смирнов Н»\n• Задание: «В понедельник 7Б задание в журнал: § 14, упр. 112»\n• Очистка: «Очисти журнал 07.12.2026 7Б»\n• Или прикрепите фото журнала / тетради (Ctrl+V).'
    }
];
let assistantPendingImages = [];

function toggleAssistantPanel() {
    const panel = document.getElementById('assistant-panel');
    if (!panel) return;
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) {
        renderAssistantMessages();
        renderAssistantAttachmentsBar();
        setTimeout(() => {
            const input = document.getElementById('assistant-input');
            if (input) input.focus();
        }, 50);
    }
}

function clearAssistantChat() {
    assistantPendingImages = [];
    renderAssistantAttachmentsBar();
    assistantHistory = [
        {
            role: 'bot',
            text: 'История очищена. Готов выполнить команду по расписанию, журналу, таблице оценок или фото!'
        }
    ];
    renderAssistantMessages();
}

function fillAssistantExample(text) {
    const input = document.getElementById('assistant-input');
    if (!input) return;
    input.value = text;
    input.focus();
}

function handleAssistantKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleAssistantSubmit(e);
    }
}

async function handleAssistantPhotoFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    for (const f of Array.from(fileList)) {
        if (!f.type || !f.type.startsWith('image/')) continue;
        if (assistantPendingImages.length >= 4) {
            showToast('Максимум 4 фото за один раз');
            break;
        }
        const att = await compressImageFileToAttachment(f);
        if (att.base64) assistantPendingImages.push(att);
    }
    const inp = document.getElementById('assistant-photo-input');
    if (inp) inp.value = '';
    renderAssistantAttachmentsBar();
}

function handleAssistantPaste(e) {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    const imgs = [];
    for (const it of Array.from(items)) {
        if (it.kind === 'file' && it.type && it.type.startsWith('image/')) {
            const blob = it.getAsFile();
            if (blob) imgs.push(blob);
        }
    }
    if (imgs.length > 0) {
        e.preventDefault();
        handleAssistantPhotoFiles(imgs);
        showToast('Фото вставлено в помощник');
    }
}

function removeAssistantPendingImage(idx) {
    assistantPendingImages.splice(idx, 1);
    renderAssistantAttachmentsBar();
}

function renderAssistantAttachmentsBar() {
    const bar = document.getElementById('assistant-attachments-bar');
    if (!bar) return;
    if (!assistantPendingImages.length) {
        bar.classList.add('hidden');
        bar.innerHTML = '';
        return;
    }
    bar.classList.remove('hidden');
    bar.innerHTML = assistantPendingImages.map((att, idx) => `
        <div class="relative shrink-0 bg-neutral-900 border border-amber-400/40 rounded-xl p-1 flex items-center gap-1.5 pr-5">
            <img src="${att.dataUrl}" alt="${escapeHtml(att.name)}" class="w-10 h-10 rounded-lg object-cover">
            <span class="text-[10px] text-zinc-200 max-w-[90px] truncate">${escapeHtml(att.name)}</span>
            <button type="button" onclick="removeAssistantPendingImage(${idx})" class="absolute top-0.5 right-1 text-zinc-400 hover:text-red-400 text-xs font-bold leading-none px-1">✕</button>
        </div>
    `).join('');
}

function renderAssistantMessages() {
    const box = document.getElementById('assistant-messages');
    if (!box) return;
    box.innerHTML = assistantHistory.map(msg => {
        if (msg.role === 'user') {
            const imgsHtml = Array.isArray(msg.images) && msg.images.length > 0
                ? `<div class="flex flex-wrap gap-1.5 mb-1.5">${msg.images.map(im => `<img src="${im.dataUrl}" alt="${escapeHtml(im.name || 'Фото')}" class="max-h-36 rounded-lg border border-neutral-950/20 object-contain">`).join('')}</div>`
                : '';
            return `
                <div class="flex justify-end">
                    <div class="bg-amber-400 text-neutral-950 font-medium rounded-2xl rounded-tr-sm px-3 py-2 max-w-[85%] whitespace-pre-line leading-snug shadow-xs">
                        ${imgsHtml}
                        ${msg.text ? `<div>${escapeHtml(msg.text)}</div>` : ''}
                    </div>
                </div>
            `;
        }
        const linksHtml = Array.isArray(msg.links) && msg.links.length > 0
            ? `<div class="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-zinc-800">${msg.links.slice(0, 6).map(lk => `<button type="button" onclick="jumpToDate('${lk.dateISO}'); openJournalModal('${lk.lessonId}', '${lk.dateISO}');" class="px-2 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400 text-amber-300 hover:text-neutral-950 border border-amber-400/35 text-[11px] font-bold transition">📋 ${escapeHtml(lk.className)} • ${escapeHtml(lk.dateDisplay)}</button>`).join('')}</div>`
            : '';
        return `
            <div class="flex justify-start">
                <div class="bg-neutral-900 border border-zinc-800 text-zinc-200 rounded-2xl rounded-tl-sm px-3 py-2 max-w-[94%] whitespace-pre-line leading-relaxed">
                    <div>${escapeHtml(msg.text)}</div>
                    ${linksHtml}
                </div>
            </div>
        `;
    }).join('');
    box.scrollTop = box.scrollHeight;
    if (window.lucide) lucide.createIcons();
}

function inferAcademicYearForMonth(monthNum) {
    return Number(monthNum) >= 9 ? 2026 : 2027;
}

function extractClassFromText(text) {
    const m = String(text || '').match(/(?:^|[^0-9А-Яа-яЁёA-Za-z])([5-9]|1[01])\s*([А-ЯЁа-яёA-Za-z])(?=$|[^А-Яа-яЁёA-Za-z0-9])/i);
    if (!m) return null;
    const cyrMap = { 'A': 'А', 'B': 'В', 'C': 'С', 'E': 'Е', 'H': 'Н', 'K': 'К', 'M': 'М', 'O': 'О', 'P': 'Р', 'T': 'Т', 'X': 'Х' };
    const letter = m[2].toUpperCase();
    return m[1] + (cyrMap[letter] || letter);
}

function parseRussianDateFromText(text) {
    const str = String(text || '');
    // 1) ISO YYYY-MM-DD
    const isoMatch = str.match(/(?:^|[^0-9])(202\d)-(\d{1,2})-(\d{1,2})(?=$|[^0-9])/);
    if (isoMatch) {
        const yyyy = Number(isoMatch[1]);
        const mm = Number(isoMatch[2]);
        const dd = Number(isoMatch[3]);
        if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
            return { date: new Date(yyyy, mm - 1, dd), matchedStr: isoMatch[0].trim() };
        }
    }
    // 2) Russian month names: "7 декабря", "07 дек", "14 января 2027"
    const monthsMap = {
        'янв': 1, 'фев': 2, 'мар': 3, 'апр': 4, 'ма': 5, 'июн': 6,
        'июл': 7, 'авг': 8, 'сен': 9, 'окт': 10, 'ноя': 11, 'дек': 12
    };
    const ruMonthMatch = str.match(/(?:^|[^0-9])(\d{1,2})\s+(янв[а-яё]*|фев[а-яё]*|мар[а-яё]*|апр[а-яё]*|ма[йя]|июн[а-яё]*|июл[а-яё]*|авг[а-яё]*|сен[а-яё]*|окт[а-яё]*|ноя[а-яё]*|дек[а-яё]*)\.?(?:\s+(202\d))?(?=$|[^А-Яа-яЁё0-9])/i);
    if (ruMonthMatch) {
        const dd = Number(ruMonthMatch[1]);
        const monWord = ruMonthMatch[2].toLowerCase();
        let mm = null;
        for (const [prefix, mNum] of Object.entries(monthsMap)) {
            if (monWord.startsWith(prefix)) { mm = mNum; break; }
        }
        if (mm && dd >= 1 && dd <= 31) {
            const yyyy = ruMonthMatch[3] ? Number(ruMonthMatch[3]) : inferAcademicYearForMonth(mm);
            return { date: new Date(yyyy, mm - 1, dd), matchedStr: ruMonthMatch[0].trim() };
        }
    }
    // 3) DD.MM.YYYY or DD.MM or DD/MM
    const dotMatch = str.match(/(?:^|[^:\d])(\d{1,2})[./](\d{2})(?:[./](202\d|\d{2}))?(?![:\d])/);
    if (dotMatch) {
        const dd = Number(dotMatch[1]);
        const mm = Number(dotMatch[2]);
        if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
            let yyyy = inferAcademicYearForMonth(mm);
            if (dotMatch[3]) {
                yyyy = dotMatch[3].length === 2 ? 2000 + Number(dotMatch[3]) : Number(dotMatch[3]);
            }
            return { date: new Date(yyyy, mm - 1, dd), matchedStr: dotMatch[0].trim() };
        }
    }
    return null;
}

function findLessonForClassOnDate(className, dateObj, startTime = null) {
    const dayId = dateObj.getDay();
    const dayLessons = state.lessons
        .filter(l => Number(l.day) === dayId)
        .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

    let target = null;
    if (startTime && className) {
        target = dayLessons.find(l => l.start === startTime && l.className.toUpperCase() === className);
    }
    if (!target && startTime) {
        target = dayLessons.find(l => l.start === startTime);
    }
    if (!target && className) {
        target = dayLessons.find(l => l.className.toUpperCase() === className);
    }
    if (!target && !className && dayLessons.length === 1) {
        target = dayLessons[0];
    }
    // Если на выбранную дату у этого класса нет планового урока (например, перенос), берём первый урок класса из расписания
    if (!target && className) {
        target = state.lessons.find(l => l.className.toUpperCase() === className) || null;
    }
    return target;
}

function applyGradeOrAttendanceToJournal(targetLesson, dateISO, tokenName, tokenVal, extraComment = '', isSor = false) {
    const cls = targetLesson.className;
    const roster = state.rosters[cls] || [];
    const q = String(tokenName || '')
        .toLowerCase()
        .replace(/^(?:ученик(?:у|а|ам)?|оценк[аиуе]?|баллы?|в\s*журнал|журнал|\d+[.)])\s+/i, '')
        .replace(/[,:;\-]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();

    let student = null;
    if (q) {
        student = roster.find(s => s.name.toLowerCase() === q)
            || roster.find(s => s.name.toLowerCase().startsWith(q))
            || roster.find(s => s.name.toLowerCase().includes(q));
        if (!student && q.includes(' ')) {
            const parts = q.split(' ').filter(Boolean);
            student = roster.find(s => parts.every(p => s.name.toLowerCase().includes(p)))
                || roster.find(s => s.name.toLowerCase().startsWith(parts[0]));
        }
    }
    if (!student) return { matched: false, name: tokenName };

    const jKey = getJournalKey(dateISO, targetLesson.id);
    if (!state.journalRecords[jKey]) state.journalRecords[jKey] = {};
    if (!state.journalRecords[jKey][student.id]) {
        state.journalRecords[jKey][student.id] = { status: 'present', grade: null, comment: '' };
    }
    if (extraComment) {
        state.journalRecords[jKey][student.id].comment = extraComment;
    }

    const lowVal = String(tokenVal).trim().toLowerCase();
    if (lowVal === 'н' || lowVal === 'отс' || lowVal === 'absent' || lowVal === 'н/б') {
        state.journalRecords[jKey][student.id].status = 'absent';
        if (isSor) state.journalRecords[jKey][student.id].sorGrade = null;
        else state.journalRecords[jKey][student.id].grade = null;
        return { matched: true, summary: `${student.name}: Н` };
    }
    if (lowVal === 'оп' || lowVal === 'оп.' || lowVal === 'опозд' || lowVal === 'late') {
        state.journalRecords[jKey][student.id].status = 'late';
        return { matched: true, summary: `${student.name}: Оп.` };
    }

    const num = parseFloat(lowVal.replace(',', '.'));
    if (!isNaN(num)) {
        state.journalRecords[jKey][student.id].status = 'present';
        if (isSor) {
            const dParts = dateISO.split('-').map(Number);
            const ktpInfo = getLessonKtpInfo(targetLesson, new Date(dParts[0], dParts[1] - 1, dParts[2]));
            const cfg = getLessonSorConfig(jKey, ktpInfo.ktpEntry ? ktpInfo.ktpEntry.topic : '');
            const maxSc = cfg.maxScore || 20;
            const clamped = Math.max(0, Math.min(maxSc, num));
            state.sorSochConfigs[jKey] = { enabled: true, kind: cfg.kind === 'SOCH' ? 'SOCH' : 'SOR', maxScore: maxSc };
            state.journalRecords[jKey][student.id].sorGrade = clamped;
            return { matched: true, summary: `${student.name}: ${clamped}/${maxSc} (СОР/СОЧ)` };
        } else {
            const clamped = Math.max(1, Math.min(10, num));
            state.journalRecords[jKey][student.id].grade = clamped;
            return { matched: true, summary: `${student.name}: ${clamped}${extraComment ? ` (${extraComment})` : ''}` };
        }
    }
    return { matched: false, name: student.name };
}

function detectClassByStudentNames(text) {
    const lower = String(text || '').toLowerCase();
    let bestCls = null;
    let bestHits = 0;
    Object.entries(state.rosters || {}).forEach(([cls, students]) => {
        let hits = 0;
        (students || []).forEach(st => {
            const surname = (st.name.split(/\s+/)[0] || '').toLowerCase();
            if (surname.length >= 3 && lower.includes(surname)) hits++;
        });
        if (hits > bestHits) {
            bestHits = hits;
            bestCls = cls;
        }
    });
    return bestHits > 0 ? bestCls : null;
}

// Парсер табличной матрицы из Excel / Кунделик / Markdown (столбцы = даты, строки = ученики)
function parseMatrixGradesText(rawText, fallbackClassName = null) {
    const lines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) return null;

    const splitRow = (line) => {
        if (line.includes('\t')) return line.split('\t').map(c => c.trim());
        if (line.includes('|')) return line.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        if (line.includes(';')) return line.split(';').map(c => c.trim());
        return line.split(/\s{2,}/).map(c => c.trim());
    };

    let headerIdx = -1;
    let dateColumns = [];
    for (let i = 0; i < Math.min(lines.length, 4); i++) {
        const cells = splitRow(lines[i]);
        const cols = [];
        cells.forEach((cell, cIdx) => {
            const p = parseRussianDateFromText(cell);
            if (p && !isNaN(p.date.getTime())) {
                cols.push({ colIdx: cIdx, dateObj: p.date });
            }
        });
        if (cols.length >= 2) {
            headerIdx = i;
            dateColumns = cols;
            break;
        }
    }
    if (headerIdx === -1 || dateColumns.length < 2) return null;

    const className = extractClassFromText(rawText)
        || fallbackClassName
        || detectClassByStudentNames(rawText)
        || (state.activeJournalContext ? state.activeJournalContext.className : null);

    if (!className) {
        return { ok: false, reply: 'Распознал таблицу с датами, но не смог определить класс. Укажите класс (например, 7Б) в первой строке.' };
    }

    const dateStats = new Map();
    const links = [];
    const skippedStudents = new Set();
    let totalApplied = 0;

    for (let r = headerIdx + 1; r < lines.length; r++) {
        if (/^[\s|\-:]+$/.test(lines[r])) continue; // Markdown separator row
        const cells = splitRow(lines[r]);
        if (cells.length < 2) continue;

        // Определяем ячейку с фамилией (первая нечисловая ячейка до первого столбца дат)
        let nameCell = '';
        for (let c = 0; c < dateColumns[0].colIdx; c++) {
            const val = (cells[c] || '').replace(/^\d+[.)]\s*/, '').trim();
            if (val && !/^\d+$/.test(val)) {
                nameCell = val;
                break;
            }
        }
        if (!nameCell) continue;

        dateColumns.forEach(dc => {
            const rawVal = (cells[dc.colIdx] || '').trim();
            if (!rawVal || rawVal === '-' || rawVal === '—' || rawVal === '·') return;
            const dObj = dc.dateObj;
            const dateISO = toInputDateValue(dObj);
            const dateDisplay = formatDateDDMMYYYY(dObj);
            const targetLesson = findLessonForClassOnDate(className, dObj);
            if (!targetLesson) return;

            const resItem = applyGradeOrAttendanceToJournal(targetLesson, dateISO, nameCell, rawVal);
            if (resItem.matched) {
                totalApplied++;
                if (!dateStats.has(dateISO)) {
                    dateStats.set(dateISO, { dateDisplay, lessonId: targetLesson.id, count: 0 });
                    links.push({ className, lessonId: targetLesson.id, dateISO, dateDisplay });
                }
                dateStats.get(dateISO).count++;
            } else {
                skippedStudents.add(nameCell);
            }
        });
    }

    if (totalApplied === 0) {
        return { ok: false, reply: `Нашёл таблицу с датами для ${className}, но ни одна фамилия не совпала со списком класса.` };
    }

    saveState();
    if (state.activeJournalContext && state.activeJournalContext.className === className) {
        renderJournalModalContent();
    }
    renderAll();

    const summaryLines = Array.from(dateStats.values())
        .sort((a, b) => a.dateDisplay.localeCompare(b.dateDisplay))
        .map(x => `• ${x.dateDisplay}: внесено ${x.count}`);
    const skipNote = skippedStudents.size > 0 ? `\nНе найдены в ${className}: ${Array.from(skippedStudents).join(', ')}` : '';
    return {
        ok: true,
        reply: `Разнёс таблицу оценок по датам (${className}, всего ${totalApplied}):\n${summaryLines.join('\n')}${skipNote}`,
        links
    };
}

function splitGradeChunks(cleanedPayload) {
    // Если есть запятые, точки с запятой или переносы — режем по ним
    if (/[,;\n]/.test(cleanedPayload)) {
        return cleanedPayload.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
    }
    // Если разделителей нет, но несколько пар вида "Иванова 9 Петров 8 Смирнов Н"
    const multiRegex = /([А-ЯЁа-яёA-Za-zӘІҢҒҮҰҚӨҺәіңғүұқөһ.\s]+?)\s*[-–—:=]?\s*(\d+(?:[.,]\d+)?|н\/б|н|оп\.?|опозд)(?:\s*\([^)]+\))?(?=\s+[А-ЯЁа-яёA-Za-zӘІҢҒҮҰҚӨҺәіңғүұқөһ]|$)/gi;
    const matches = [];
    let m;
    while ((m = multiRegex.exec(cleanedPayload)) !== null) {
        matches.push(m[0].trim());
    }
    return matches.length > 0 ? matches : [cleanedPayload];
}

function isHeaderColon(text, colonIdx) {
    const before = text.slice(0, colonIdx).trim();
    if (!before) return false;
    // Исключаем время вида 12:25
    const after = text.slice(colonIdx + 1);
    if (/\d{1,2}$/.test(before) && /^\d{2}(?:\s|$|-|–)/.test(after)) return false;
    // Двоеточие относится к заголовку, если до него есть ключевое слово, класс, дата или день недели
    return /(оценк[аиуе]?|баллы?|журнал|заметк[аиу]?|дз|д\/з|домашн|задани[еяюй]|раздат|карточк|посещ|понедельник|вторник|сред[ауе]|четверг|пятниц[ауе]|сегодня|завтра|вчера|\d{1,2}[./]\d{2}|[5-9]\s*[а-яёa-z])$/i.test(before);
}

function parseAssistantCommand(rawText, inherited = {}) {
    const text = String(rawText || '').trim();
    const lower = text.toLowerCase();

    let dayId = null;
    let targetDateObj = null;
    let matchedDateStr = '';

    const parsedDateRes = parseRussianDateFromText(text);
    if (parsedDateRes && !isNaN(parsedDateRes.date.getTime())) {
        const parsed = parsedDateRes.date;
        matchedDateStr = parsedDateRes.matchedStr;
        const jsD = parsed.getDay();
        if (jsD === 0 || jsD === 6) {
            return { handled: true, ok: false, reply: `Дата ${formatDateDDMMYYYY(parsed)} выпадает на выходной (Сб/Вс). Укажите будний день (Пн–Пт).` };
        }
        targetDateObj = parsed;
        dayId = jsD;
    }

    if (!dayId) {
        if (/понедельник|(?:^|[^А-Яа-яЁё])пн(?=$|[^А-Яа-яЁё])/i.test(lower)) dayId = 1;
        else if (/вторник|(?:^|[^А-Яа-яЁё])вт(?=$|[^А-Яа-яЁё])/i.test(lower)) dayId = 2;
        else if (/сред[ауе]|(?:^|[^А-Яа-яЁё])ср(?=$|[^А-Яа-яЁё])/i.test(lower)) dayId = 3;
        else if (/четверг|(?:^|[^А-Яа-яЁё])чт(?=$|[^А-Яа-яЁё])/i.test(lower)) dayId = 4;
        else if (/пятниц[ауе]|(?:^|[^А-Яа-яЁё])пт(?=$|[^А-Яа-яЁё])/i.test(lower)) dayId = 5;
        else if (/сегодня/i.test(lower)) {
            const nowD = new Date();
            const d = nowD.getDay();
            if (d >= 1 && d <= 5) {
                dayId = d;
                targetDateObj = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate());
            }
        } else if (/завтра/i.test(lower)) {
            const tmr = new Date(Date.now() + 86400000);
            const d = tmr.getDay();
            if (d >= 1 && d <= 5) {
                dayId = d;
                targetDateObj = new Date(tmr.getFullYear(), tmr.getMonth(), tmr.getDate());
            }
        } else if (/вчера/i.test(lower)) {
            const yst = new Date(Date.now() - 86400000);
            const d = yst.getDay();
            if (d >= 1 && d <= 5) {
                dayId = d;
                targetDateObj = new Date(yst.getFullYear(), yst.getMonth(), yst.getDate());
            }
        }
    }

    let className = extractClassFromText(text) || inherited.className || detectClassByStudentNames(text);

    if (!dayId && className && state.activeJournalContext && state.activeJournalContext.className === className) {
        const [y, m, d] = state.activeJournalContext.dateISO.split('-').map(Number);
        targetDateObj = new Date(y, m - 1, d);
        dayId = targetDateObj.getDay();
    }

    if (!dayId) {
        return {
            handled: false,
            ok: false,
            reply: 'Укажите день недели (понедельник–пятница) или дату (например, 08.12 или 8 декабря), чтобы я знал, куда внести запись.'
        };
    }

    if (!targetDateObj) {
        targetDateObj = getDateForDayOfWeek(state.selectedMonday, dayId);
    }
    const dayName = DAYS_CONFIG.find(d => d.id === dayId)?.name || 'Выбранный день';
    const dateISO = toInputDateValue(targetDateObj);
    const dateDisplay = formatDateDDMMYYYY(targetDateObj);

    let startTime = null;
    let endTime = null;
    const timeRangeMatch = text.match(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/);
    if (timeRangeMatch) {
        startTime = `${String(timeRangeMatch[1]).padStart(2, '0')}:${timeRangeMatch[2]}`;
        endTime = `${String(timeRangeMatch[3]).padStart(2, '0')}:${timeRangeMatch[4]}`;
    } else {
        const singleTimeMatch = text.match(/(?:в\s*)?(\d{1,2}):(\d{2})/);
        if (singleTimeMatch && singleTimeMatch[0] !== matchedDateStr) {
            startTime = `${String(singleTimeMatch[1]).padStart(2, '0')}:${singleTimeMatch[2]}`;
            endTime = minutesToTime(timeToMinutes(startTime) + 40);
        }
    }

    // Ищем двоеточие только после заголовка (не внутри "Иванова: 9")
    let payload = '';
    const firstColonIdx = text.indexOf(':');
    if (firstColonIdx !== -1 && isHeaderColon(text, firstColonIdx)) {
        payload = text.slice(firstColonIdx + 1).trim();
    }

    // Очистка журнала за дату
    if (/^(очисти|сбрось|удали\s+оценки)\s+(?:журнал|оценки)/i.test(lower) || (/очист/i.test(lower) && /журнал/i.test(lower))) {
        const target = findLessonForClassOnDate(className, targetDateObj, startTime);
        if (!target) {
            return { handled: true, ok: false, reply: `Укажите класс для очистки журнала на ${dateDisplay}.` };
        }
        const jKey = getJournalKey(dateISO, target.id);
        delete state.journalRecords[jKey];
        saveState();
        if (state.activeJournalContext && state.activeJournalContext.className === target.className && state.activeJournalContext.dateISO === dateISO) {
            renderJournalModalContent();
        }
        renderAll();
        return { handled: true, ok: true, reply: `Очистил все оценки и отметки в журнале (${target.className}, ${dateDisplay}).` };
    }

    // Удаление урока
    if (/^(удали|убери|отмени)(?=$|[^А-Яа-яЁё])/i.test(lower)) {
        const dayLessons = state.lessons.filter(l => Number(l.day) === dayId);
        let target = null;
        if (startTime) target = dayLessons.find(l => l.start === startTime);
        if (!target && className) target = dayLessons.find(l => l.className.toUpperCase() === className);
        if (!target) {
            return { handled: true, ok: false, reply: `Не нашёл подходящий урок в ${dayName} (${dateDisplay}) для удаления. Уточните класс или время.` };
        }
        state.lessons = state.lessons.filter(l => l.id !== target.id);
        saveState();
        renderAll();
        return { handled: true, ok: true, reply: `Удалил урок: ${dayName}, ${target.start}–${target.end} (${target.className}).` };
    }

    // Добавление нового урока
    const hasContentIntent = /заметк|дз|д\/з|домашн|задани|раздат|карточк|оценк|балл|журнал|посещ|был|присутств/i.test(lower) || Boolean(inherited.intent);
    const isExplicitAddLesson = /^(добавь|поставь|создай|внеси)\s+(?:новый\s+)?(?:урок|занятие|консультац)/i.test(lower)
        || (/^(добавь|поставь|создай)(?=$|[^А-Яа-яЁё])/i.test(lower) && startTime && !hasContentIntent);

    if (isExplicitAddLesson && startTime) {
        const cls = className || '7Б';
        const existingSame = state.lessons.find(l => Number(l.day) === dayId && l.start === startTime && (l.className || '').toUpperCase() === cls);
        if (existingSame) {
            return {
                handled: true,
                ok: false,
                reply: `Урок для ${cls} в ${dayName} в ${startTime} уже есть в расписании — дублировать не стал.`
            };
        }
        let subj = payload;
        if (!subj) {
            subj = text
                .replace(/^(добавь|поставь|создай|внеси)\s*/i, '')
                .replace(/(в\s*)?(понедельник|вторник|среду|среда|четверг|пятницу|пятница|(?:^|[^А-Яа-яЁё])(?:пн|вт|ср|чт|пт)(?=$|[^А-Яа-яЁё]))/gi, '')
                .replace(/\d{1,2}[./]\d{2}(?:[./]\d{2,4})?/g, '')
                .replace(/(в\s*)?\d{1,2}:\d{2}(?:\s*[-–]\s*\d{1,2}:\d{2})?/g, '')
                .replace(/(?:^|[^0-9А-Яа-яЁёA-Za-z])([5-9]|1[01])\s*[а-яёa-z](?=$|[^А-Яа-яЁёA-Za-z0-9])/gi, ' ')
                .replace(/(?:^|[^А-Яа-яЁё])(урок|занятие|класс)(?=$|[^А-Яа-яЁё])/gi, ' ')
                .trim();
        }

        const isHome = cls === '5В' || /надом/i.test(lower);
        const startMins = timeToMinutes(startTime);
        const shift = isHome ? 'home' : (startMins < 13 * 60 + 30 ? '1' : '2');
        const newLesson = {
            id: `ai-${Date.now()}`,
            day: dayId,
            shift,
            number: shift === 'home' ? null : 1,
            start: startTime,
            end: endTime || minutesToTime(startMins + 40),
            className: cls,
            subject: subj || '',
            note: '',
            completed: false
        };
        state.lessons.push(newLesson);
        if (!state.rosters[cls]) state.rosters[cls] = [];
        saveState();
        renderAll();
        return {
            handled: true,
            ok: true,
            reply: `Добавил в расписание:\n📅 ${dayName} (${dateDisplay})\n⏰ ${newLesson.start}–${newLesson.end} • Класс ${cls}${subj ? `\n📘 ${subj}` : ''}`
        };
    }

    const targetLesson = findLessonForClassOnDate(className, targetDateObj, startTime);
    if (!targetLesson) {
        const dayLessons = state.lessons.filter(l => Number(l.day) === dayId);
        const available = dayLessons.map(l => `${l.className} (${l.start})`).join(', ');
        return {
            handled: true,
            ok: false,
            reply: available
                ? `В ${dayName} (${dateDisplay}) несколько уроков: ${available}. Укажите класс (например, 7Б или 6В).`
                : `В ${dayName} (${dateDisplay}) пока нет уроков.`
        };
    }

    if (!payload) {
        payload = text
            .replace(/^(запиши|внеси|добавь|поставь|вставь|выстави)\s*/i, '')
            .replace(/(?:в|на|за)\s*(понедельник|вторник|среду|среда|четверг|пятницу|пятница|пн|вт|ср|чт|пт|сегодня|завтра|вчера)(?=$|[^А-Яа-яЁё])/gi, '')
            .replace(/(?:^|[^0-9])202\d-\d{1,2}-\d{1,2}(?=$|[^0-9])/g, ' ')
            .replace(/(?:^|[^0-9])\d{1,2}\s+(янв[а-яё]*|фев[а-яё]*|мар[а-яё]*|апр[а-яё]*|ма[йя]|июн[а-яё]*|июл[а-яё]*|авг[а-яё]*|сен[а-яё]*|окт[а-яё]*|ноя[а-яё]*|дек[а-яё]*)\.?(?:\s+202\d)?(?=$|[^А-Яа-яЁё0-9])/gi, ' ')
            .replace(/(?:^|[^:\d])\d{1,2}[./]\d{2}(?:[./](?:202\d|\d{2}))?(?![:\d])/g, ' ')
            .replace(/(?:^|[^0-9А-Яа-яЁёA-Za-z])([5-9]|1[01])\s*[а-яёa-z](?=$|[^А-Яа-яЁёA-Za-z0-9])/gi, ' ')
            .replace(/(?:^|[^А-Яа-яЁё])(класс|в\s*журнал|журнал|заметка|заметку|дз|д\/з|домашнее\s+задание|задание|задания|раздатка|раздаточный\s+материал|оценки|оценка|оценку|баллы|за|на)(?=$|[^А-Яа-яЁё])/gi, ' ')
            .replace(/^[-–—:,\s]+/, '')
            .trim();
    }

    if (!payload) {
        return { handled: true, ok: false, reply: 'Напишите текст задания, оценки или заметки (например: «08.12 7Б оценки: Иванова 9, Петров Н»).' };
    }

    // 1) Домашнее задание / Задание в урок и журнал
    const isAssignmentOrHw = inherited.intent === 'hw' || /(?:^|[^А-Яа-яЁё])(дз|д\/з|домашн|задани[еяюй])/i.test(lower);
    if (isAssignmentOrHw) {
        const matKey = getMaterialsKey(dateISO, targetLesson.id);
        const curMat = getLessonMaterials(dateISO, targetLesson.id);
        curMat.homework = curMat.homework ? `${curMat.homework}\n${payload}` : payload;
        state.lessonMaterials[matKey] = curMat;

        if (/журнал/i.test(lower)) {
            const existingNote = state.lessonNotesByDate[matKey] || '';
            const tagged = `Задание: ${payload}`;
            if (!existingNote.includes(payload)) {
                state.lessonNotesByDate[matKey] = existingNote ? `${existingNote}\n${tagged}` : tagged;
            }
        }
        saveState();
        renderAll();
        return {
            handled: true,
            ok: true,
            reply: `Внёс задание (${targetLesson.className}, ${dateDisplay}):\n📝 ${payload}`,
            link: { className: targetLesson.className, lessonId: targetLesson.id, dateISO, dateDisplay }
        };
    }

    // 2) Раздаточный материал
    if (inherited.intent === 'handout' || /(?:^|[^А-Яа-яЁё])(раздат|карточк)/i.test(lower)) {
        const matKey = getMaterialsKey(dateISO, targetLesson.id);
        const curMat = getLessonMaterials(dateISO, targetLesson.id);
        curMat.handouts = curMat.handouts ? `${curMat.handouts}\n${payload}` : payload;
        state.lessonMaterials[matKey] = curMat;
        saveState();
        renderAll();
        return {
            handled: true,
            ok: true,
            reply: `Добавил раздаточный материал (${targetLesson.className}, ${dateDisplay}):\n📄 ${payload}`,
            link: { className: targetLesson.className, lessonId: targetLesson.id, dateISO, dateDisplay }
        };
    }

    // 3) Оценки, баллы и посещаемость в журнал
    const looksLikeJournalCmd = inherited.intent === 'grades'
        || /(?:^|[^А-Яа-яЁё])(оценк[аиуе]?|баллы?|в\s*журнал|журнал|посещ|был|присутств)(?=$|[^А-Яа-яЁё])/i.test(lower)
        || /(?:^|[,;\n\s])[А-ЯЁа-яёA-Za-zӘІҢҒҮҰҚӨҺәіңғүұқөһ.]{2,}\s*[-–—:=]?\s*(\d+(?:[.,]\d+)?|н\/б|н|оп\.?|опозд)(?:$|[,;\n\s(])/i.test(payload);

    if (looksLikeJournalCmd) {
        const cleanedPayload = payload
            .replace(/^(?:оценк[аиуе]?|баллы?|в\s*журнал|журнал)\s*[:\-–—]?\s*/i, '')
            .trim();
        const items = splitGradeChunks(cleanedPayload);
        const applied = [];
        const skipped = [];
        items.forEach(chunk => {
            const commentMatch = chunk.match(/\(([^)]+)\)/);
            const extraComm = commentMatch ? commentMatch[1].trim() : '';
            const cleanChunk = chunk.replace(/\([^)]+\)/g, '').trim();
            const m = cleanChunk.match(/^([А-ЯЁа-яёA-Za-zӘІҢҒҮҰҚӨҺәіңғүұқөһ\s.]+?)\s*[-–—:=]?\s*(\d+(?:[.,]\d+)?|н\/б|н|оп\.?|опозд)$/i);
            if (m) {
                const isExplicitSor = /(?:^|[^А-Яа-яЁё])(сор|соч)(?=$|[^А-Яа-яЁё0-9])/i.test(lower);
                const resItem = applyGradeOrAttendanceToJournal(targetLesson, dateISO, m[1].trim(), m[2].trim(), extraComm, isExplicitSor);
                if (resItem.matched) applied.push(resItem.summary);
                else skipped.push(chunk);
            } else if (chunk) {
                skipped.push(chunk);
            }
        });
        if (applied.length > 0) {
            saveState();
            if (state.activeJournalContext && state.activeJournalContext.className === targetLesson.className && state.activeJournalContext.dateISO === dateISO) {
                renderJournalModalContent();
            }
            renderAll();
            const skipNote = skipped.length > 0 ? `\nНе найдено в списке ${targetLesson.className}: ${skipped.join(', ')}` : '';
            return {
                handled: true,
                ok: true,
                reply: `Внёс в журнал (${targetLesson.className}, ${dateDisplay}):\n✅ ${applied.join(', ')}${skipNote}`,
                link: { className: targetLesson.className, lessonId: targetLesson.id, dateISO, dateDisplay }
            };
        }
        return {
            handled: true,
            ok: false,
            reply: `Не нашёл учеников в классе ${targetLesson.className} на ${dateDisplay} по запросу «${cleanedPayload}». Проверьте написание фамилии или откройте «Журнал → Список».`
        };
    }

    // 4) Заметка к уроку на конкретную дату
    const noteKey = getMaterialsKey(dateISO, targetLesson.id);
    const existingNote = state.lessonNotesByDate[noteKey] || '';
    state.lessonNotesByDate[noteKey] = existingNote ? `${existingNote}\n${payload}` : payload;
    saveState();
    renderAll();
    return {
        handled: true,
        ok: true,
        reply: `Внёс заметку (${targetLesson.className}, ${dateDisplay}):\n📌 ${payload}`,
        link: { className: targetLesson.className, lessonId: targetLesson.id, dateISO, dateDisplay }
    };
}

function extractAiCommands(botReply) {
    const cmds = [];
    const lines = String(botReply || '').split(/\r?\n/);
    for (const rawLine of lines) {
        const stripped = rawLine
            .replace(/^\s*(?:[-*•]+|\d+[.)])\s*/, '')
            .replace(/^[`*_\s]+/, '')
            .replace(/[`*_\s]+$/, '')
            .trim();
        const m = stripped.match(/^КОМАНДА\s*[:\-–—]\s*(.+)$/i);
        if (m && m[1]) {
            cmds.push(m[1].replace(/[`*]+/g, '').trim());
        }
    }
    return cmds;
}

function runMultiDateTextCommands(val, fallbackClass = null) {
    // 1) Проверка на табличную матрицу (Excel / Кунделик / Markdown)
    const matrixRes = parseMatrixGradesText(val, fallbackClass);
    if (matrixRes) return matrixRes;

    // 2) Многострочный ввод с сохранением контекста (класса и намерения из первой строки)
    const rawLines = val.split(/\r?\n+/).map(s => s.trim()).filter(Boolean);
    const linesWithDates = rawLines.filter(l => parseRussianDateFromText(l));
    if (linesWithDates.length >= 2) {
        let ctxClass = extractClassFromText(val) || fallbackClass || detectClassByStudentNames(val);
        let ctxIntent = null;
        if (/(?:^|[^А-Яа-яЁё])(оценк|балл|журнал)/i.test(rawLines[0])) ctxIntent = 'grades';
        else if (/(?:^|[^А-Яа-яЁё])(дз|д\/з|домашн|задани)/i.test(rawLines[0])) ctxIntent = 'hw';

        const replies = [];
        const links = [];
        let anyOk = false;
        for (const line of rawLines) {
            const lineCls = extractClassFromText(line);
            if (lineCls) ctxClass = lineCls;
            if (!parseRussianDateFromText(line)) continue;
            const r = parseAssistantCommand(line, { className: ctxClass, intent: ctxIntent });
            if (r.ok) anyOk = true;
            if (r.reply) replies.push(r.reply);
            if (r.link) links.push(r.link);
        }
        if (anyOk) {
            return { ok: true, reply: replies.join('\n\n'), links };
        }
    }

    // 3) Однострочный ввод с несколькими датами через ";" (например: "7Б 02.12 Иванова 8; 04.12 Петров 9")
    if (val.includes(';')) {
        const segs = val.split(';').map(s => s.trim()).filter(Boolean);
        if (segs.filter(s => parseRussianDateFromText(s)).length >= 2) {
            let ctxClass = extractClassFromText(val) || fallbackClass || detectClassByStudentNames(val);
            const replies = [];
            const links = [];
            let anyOk = false;
            for (const seg of segs) {
                const segCls = extractClassFromText(seg);
                if (segCls) ctxClass = segCls;
                const r = parseAssistantCommand(seg, { className: ctxClass, intent: 'grades' });
                if (r.ok) anyOk = true;
                if (r.reply) replies.push(r.reply);
                if (r.link) links.push(r.link);
            }
            if (anyOk) {
                return { ok: true, reply: replies.join('\n\n'), links };
            }
        }
    }
    return null;
}

async function handleAssistantSubmit(e) {
    if (e) e.preventDefault();
    const input = document.getElementById('assistant-input');
    const sendBtn = document.getElementById('assistant-send-btn');
    if (!input) return;
    const val = input.value.trim();
    const imgs = [...assistantPendingImages];
    if (!val && imgs.length === 0) return;

    assistantHistory.push({ role: 'user', text: val, images: imgs });
    input.value = '';
    assistantPendingImages = [];
    renderAssistantAttachmentsBar();
    renderAssistantMessages();

    // 1) Локальная обработка текстовых команд, таблиц и списков с несколькими датами
    if (imgs.length === 0) {
        const multiRes = runMultiDateTextCommands(val);
        if (multiRes) {
            assistantHistory.push({ role: 'bot', text: multiRes.reply, links: multiRes.links || [] });
            renderAssistantMessages();
            if (multiRes.ok) showToast('Оценки распределены по датам');
            return;
        }

        const res = parseAssistantCommand(val);
        if (res.handled && res.ok) {
            assistantHistory.push({ role: 'bot', text: res.reply, links: res.link ? [res.link] : [] });
            renderAssistantMessages();
            showToast('Помощник обновил данные');
            return;
        }
        if (res.handled && !res.ok && !/помоги|составь|придумай|объясни|как\s/i.test(val)) {
            assistantHistory.push({ role: 'bot', text: res.reply });
            renderAssistantMessages();
            return;
        }
    }

    // 2) Обработка через ИИ (фото таблицы оценок, свободные запросы)
    if (sendBtn) sendBtn.disabled = true;
    assistantHistory.push({ role: 'bot', text: imgs.length > 0 ? 'Изучаю фото и распределяю данные по датам...' : 'Обрабатываю запрос через ИИ...' });
    renderAssistantMessages();

    const rosterHint = Object.entries(state.rosters || {})
        .map(([cls, list]) => `${cls}: ${(list || []).map(s => s.name).join(', ')}`)
        .join(' | ');

    const sysPrompt = [
        `Ты умный помощник учителя в портале расписания и журнала (${getTeacherProfile().schoolName}, ${getTeacherProfile().academicYear} учебный год).`,
        `Списки учеников по классам: ${rosterHint}.`,
        `Текущая открытая неделя начинается в понедельник: ${state.selectedMonday ? toInputDateValue(state.selectedMonday) : ''}.`,
        'КРИТИЧЕСКИ ВАЖНО ПРО ДАТЫ:',
        '1) Если на фото или в тексте таблица журнала с несколькими столбцами дат (например 02.12, 04.12, 07.12, 09.12), прочитай КАЖДЫЙ столбец отдельно и НИКОГДА не сваливай все оценки в одну дату!',
        '2) Для КАЖДОЙ даты выведи свою отдельную строку БЕЗ маркеров списка и БЕЗ звёздочек строго в формате:',
        'КОМАНДА: 02.12.2026 7Б оценки: Иванова 8, Петров Н',
        'КОМАНДА: 04.12.2026 7Б оценки: Иванова 9, Смирнов 10',
        '3) Если нужно внести задание или заметку:',
        'КОМАНДА: 08.12.2026 7Б задание в журнал: текст задания',
        'КОМАНДА: 09.12.2026 6В заметка: текст заметки',
        '4) Если нужно очистить ошибочные оценки за дату:',
        'КОМАНДА: Очисти журнал 07.12.2026 7Б',
        'Используй точные фамилии из списка класса. Отвечай кратко и по делу на русском языке.'
    ].join('\n');

    const parts = [];
    imgs.forEach(im => {
        if (im && im.base64 && im.mimeType) {
            parts.push({ inlineData: { mimeType: im.mimeType, data: im.base64 } });
        }
    });
    parts.push({ text: val || 'Прочитай фото и разнеси оценки/пропуски строго по их датам в журнал.' });

    let botReply = '';
    let replyLinks = [];
    if (!requireCloudCredentials()) { assistantPendingImages = []; renderAssistantAttachmentsBar(); return; }
    try {
        const resp = await fetch(getCloudApiUrl(), {
            method: 'POST',
            body: JSON.stringify({
                token: getCloudToken(),
                action: 'ai',
                systemPrompt: sysPrompt,
                contents: [{ role: 'user', parts }]
            })
        });
        const data = await resp.json();
        if (data && data.ok && data.text) {
            botReply = data.text.trim();
            const cmds = extractAiCommands(botReply);
            if (cmds.length > 0) {
                const appliedReplies = [];
                for (const cmdText of cmds) {
                    const appliedRes = parseAssistantCommand(cmdText);
                    if (appliedRes && appliedRes.reply) {
                        appliedReplies.push(appliedRes.reply);
                    }
                    if (appliedRes && appliedRes.link) {
                        replyLinks.push(appliedRes.link);
                    }
                }
                const cleanBody = botReply
                    .split(/\r?\n/)
                    .filter(l => !/КОМАНДА\s*[:\-–—]/i.test(l))
                    .join('\n')
                    .replace(/\n{3,}/g, '\n\n')
                    .trim();
                if (appliedReplies.length > 0) {
                    botReply = (cleanBody ? cleanBody + '\n\n' : '') + appliedReplies.join('\n');
                    showToast(`Выполнено команд: ${appliedReplies.length}`);
                }
            } else {
                // Если ИИ вернул Markdown-таблицу вместо строк КОМАНДА:, пробуем разобрать её локально!
                const fallbackMatrix = parseMatrixGradesText(botReply, extractClassFromText(val));
                if (fallbackMatrix && fallbackMatrix.ok) {
                    botReply = botReply + '\n\n' + fallbackMatrix.reply;
                    replyLinks = fallbackMatrix.links || [];
                    showToast('Таблица от ИИ внесена в журнал');
                }
            }
        } else {
            botReply = `Ошибка ИИ: ${data?.error || 'сервер не вернул ответ'}`;
        }
    } catch (err) {
        botReply = `Не удалось связаться с ИИ: ${err.message}`;
    } finally {
        if (sendBtn) sendBtn.disabled = false;
    }

    assistantHistory.pop();
    assistantHistory.push({ role: 'bot', text: botReply, links: replyLinks });
    renderAssistantMessages();
}

// ==========================================
// 18. ИИ-МЕТОДИСТ, РЕФЛЕКСИЯ И ИСТОЧНИКИ ЗНАНИЙ
// ==========================================
let aiCoachChatHistory = [
    {
        role: 'model',
        text: 'Здравствуйте! Я ваш педагогический ИИ-методист.\n\nВыберите проведённый урок слева и нажмите «Начать разбор урока» — я задам несколько коротких вопросов о том, как прошло занятие, сохраню выводы в память и буду опираться на них (а также на привязанные вами конспекты и источники из Gemini), чтобы помогать вам на следующих уроках.'
    }
];

function populateAiLessonSelector() {
    const sel = document.getElementById('ai-lesson-selector');
    if (!sel) return;
    const options = [];
    DAYS_CONFIG.forEach(day => {
        const dDate = getDateForDayOfWeek(state.selectedMonday, day.id);
        const dayLessons = state.lessons
            .filter(l => Number(l.day) === day.id)
            .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
        dayLessons.forEach(l => {
            const ktpInfo = getLessonKtpInfo(l, dDate);
            const topicShort = ktpInfo.ktpEntry ? ` — №${ktpInfo.ktpEntry.num}: ${ktpInfo.ktpEntry.topic}` : '';
            const val = JSON.stringify({
                lessonId: l.id,
                dateISO: toInputDateValue(dDate),
                dateDisplay: formatDateDDMMYYYY(dDate),
                dayName: day.name,
                className: l.className,
                subjectName: ktpInfo.subjectName,
                topic: ktpInfo.ktpEntry ? ktpInfo.ktpEntry.topic : ktpInfo.subjectName
            });
            options.push(`<option value="${escapeHtml(val)}">${day.short} (${formatDateShort(dDate)}) • ${l.className} • ${ktpInfo.subjectName}${escapeHtml(topicShort.slice(0, 65))}</option>`);
        });
    });
    sel.innerHTML = options.join('');
}

function getSelectedAiLessonContext() {
    const sel = document.getElementById('ai-lesson-selector');
    if (!sel || !sel.value) return null;
    try {
        return JSON.parse(sel.value);
    } catch (e) {
        return null;
    }
}

function formatAiMarkdown(rawText) {
    let safe = escapeHtml(rawText || '');
    // Code inline
    safe = safe.replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-neutral-950 text-amber-300 font-mono text-[11px] border border-zinc-800">$1</code>');
    // Headings
    safe = safe.replace(/^###\s+(.+)$/gm, '<div class="font-bold text-amber-300 text-sm mt-2.5 mb-1">$1</div>');
    safe = safe.replace(/^##\s+(.+)$/gm, '<div class="font-extrabold text-amber-400 text-sm sm:text-base mt-3 mb-1">$1</div>');
    // Bold & italic
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-bold text-white">$1</strong>');
    safe = safe.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em class="italic text-zinc-200">$2</em>');
    // Bullet points
    safe = safe.replace(/^\s*[-*•]\s+(.+)$/gm, '<div class="flex items-start gap-2 pl-1 my-0.5"><span class="text-amber-400 font-bold">•</span><span class="flex-1">$1</span></div>');
    // Numbered items
    safe = safe.replace(/^\s*(\d+)\.\s+(.+)$/gm, '<div class="flex items-start gap-2 pl-1 my-0.5"><span class="text-amber-400 font-bold shrink-0">$1.</span><span class="flex-1">$2</span></div>');
    // Line breaks
    safe = safe.replace(/\n{2,}/g, '<div class="h-2"></div>');
    safe = safe.replace(/\n/g, '<br>');
    return safe;
}

function applyAiReplyToLesson(msgIndex, targetField) {
    const msg = aiCoachChatHistory[msgIndex];
    if (!msg || !msg.text) return;
    const ctx = getSelectedAiLessonContext();
    if (!ctx) {
        showToast('Сначала выберите урок слева');
        return;
    }
    const matKey = getMaterialsKey(ctx.dateISO, ctx.lessonId);
    const curMat = getLessonMaterials(ctx.dateISO, ctx.lessonId);
    const cleanText = msg.text.trim();
    if (targetField === 'homework') {
        curMat.homework = curMat.homework ? `${curMat.homework}\n\n${cleanText}` : cleanText;
    } else {
        curMat.handouts = curMat.handouts ? `${curMat.handouts}\n\n${cleanText}` : cleanText;
    }
    state.lessonMaterials[matKey] = curMat;
    saveState();
    renderAll();
    showToast(targetField === 'homework'
        ? `Добавлено в Д/З (${ctx.className}, ${ctx.dateDisplay})`
        : `Добавлено в раздатку (${ctx.className}, ${ctx.dateDisplay})`);
}

function copyAiReplyText(msgIndex) {
    const msg = aiCoachChatHistory[msgIndex];
    if (!msg || !msg.text) return;
    copyTextSafe(msg.text);
    showToast('Ответ методиста скопирован');
}

function renderAiCoachChat() {
    const box = document.getElementById('ai-coach-messages');
    if (!box) return;
    box.innerHTML = aiCoachChatHistory.map((msg, idx) => {
        if (msg.role === 'user') {
            const imgsHtml = Array.isArray(msg.images) && msg.images.length > 0
                ? `<div class="flex flex-wrap gap-2 mb-2">${msg.images.map(im => `<img src="${im.dataUrl}" alt="${escapeHtml(im.name || 'Фото')}" class="max-h-44 rounded-xl border border-neutral-950/25 object-contain bg-neutral-950/20">`).join('')}</div>`
                : '';
            return `
                <div class="flex justify-end">
                    <div class="bg-amber-400 text-neutral-950 font-medium rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[85%] whitespace-pre-line leading-relaxed shadow-xs">
                        ${imgsHtml}
                        ${msg.text ? `<div>${escapeHtml(msg.text)}</div>` : ''}
                    </div>
                </div>
            `;
        }
        const isActionable = idx > 0 && !msg.isLoading && !/^Ошибка ИИ:|^Не удалось связаться/.test(msg.text || '');
        return `
            <div class="flex flex-col items-start gap-1.5 max-w-[94%]">
                <div class="bg-neutral-900 border border-zinc-800 text-zinc-100 rounded-2xl rounded-tl-sm px-4 py-3 w-full leading-relaxed shadow-xs">
                    ${formatAiMarkdown(msg.text)}
                </div>
                ${isActionable ? `
                    <div class="flex items-center gap-1.5 pl-1 flex-wrap">
                        <button type="button" onclick="applyAiReplyToLesson(${idx}, 'homework')" class="text-[11px] px-2 py-0.5 rounded-lg bg-neutral-900 hover:bg-amber-400 text-amber-300 hover:text-neutral-950 border border-amber-400/30 font-semibold transition">📝 В Д/З</button>
                        <button type="button" onclick="applyAiReplyToLesson(${idx}, 'handouts')" class="text-[11px] px-2 py-0.5 rounded-lg bg-neutral-900 hover:bg-orange-500 text-orange-300 hover:text-neutral-950 border border-orange-500/30 font-semibold transition">📄 В раздатку</button>
                        <button type="button" onclick="copyAiReplyText(${idx})" class="text-[11px] px-2 py-0.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-zinc-400 hover:text-white border border-zinc-800 font-medium transition">📋 Копировать</button>
                    </div>
                ` : ''}
            </div>
        `;
    }).join('');
    box.scrollTop = box.scrollHeight;
}

function renderAiMemoryList() {
    const listEl = document.getElementById('ai-memory-list');
    const badgeEl = document.getElementById('ai-memory-badge');
    if (badgeEl) badgeEl.textContent = `${state.aiReflections.length} записей`;
    if (!listEl) return;

    if (state.aiReflections.length === 0) {
        listEl.innerHTML = `<div class="text-xs text-zinc-500 bg-neutral-950 border border-dashed border-zinc-800 rounded-xl p-4 text-center">Память пока пуста. Проведите разбор урока в чате справа и нажмите «Запомнить итог».</div>`;
        return;
    }

    listEl.innerHTML = state.aiReflections.map(item => `
        <div class="bg-neutral-950 border border-zinc-800 rounded-xl p-3 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 border border-amber-400/30">${escapeHtml(item.className)} • ${escapeHtml(item.date)}</span>
                <button type="button" onclick="deleteAiReflection('${item.id}')" class="text-zinc-500 hover:text-red-400 transition" title="Удалить запись">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
            </div>
            <div class="text-xs font-semibold text-white">${escapeHtml(item.topic)}</div>
            <p class="text-[11px] text-zinc-400 whitespace-pre-line leading-relaxed">${escapeHtml(item.summary)}</p>
        </div>
    `).join('');
    if (window.lucide) lucide.createIcons();
}

function deleteAiReflection(id) {
    state.aiReflections = state.aiReflections.filter(r => r.id !== id);
    saveState();
    renderAiMemoryList();
    showToast('Запись удалена из памяти');
}

function openAddSourceModal() {
    const modal = document.getElementById('ai-source-modal');
    const drivePick = document.getElementById('ai-src-drive-pick');
    if (drivePick) {
        drivePick.innerHTML = '<option value="">— Выбрать файл из библиотеки —</option>' +
            state.driveFiles.map(f => `<option value="${f.id}">${escapeHtml(f.className)}: ${escapeHtml(f.title)}</option>`).join('');
    }
    document.getElementById('ai-src-title').value = '';
    document.getElementById('ai-src-class').value = 'ALL';
    document.getElementById('ai-src-content').value = '';
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons();
}

function closeAddSourceModal() {
    const modal = document.getElementById('ai-source-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function fillSourceFromDrive(fileId) {
    if (!fileId) return;
    const f = state.driveFiles.find(x => x.id === fileId);
    if (!f) return;
    document.getElementById('ai-src-title').value = f.title;
    if (['7Б', '6В', '6Г', '5В'].includes(f.className)) {
        document.getElementById('ai-src-class').value = f.className;
    }
    document.getElementById('ai-src-content').value = `Материал с Google Диска: ${f.title}\nСсылка: ${f.url}\nОписание: ${f.desc || 'Методический материал к уроку.'}`;
}

function saveAiSourceForm(e) {
    e.preventDefault();
    const title = document.getElementById('ai-src-title').value.trim();
    const className = document.getElementById('ai-src-class').value;
    const content = document.getElementById('ai-src-content').value.trim();
    if (!title || !content) return;

    state.aiSources.unshift({
        id: `src-${Date.now()}`,
        title,
        className,
        content,
        createdAt: formatDateDDMMYYYY(new Date())
    });
    saveState();
    closeAddSourceModal();
    renderAiSourcesList();
    showToast('Источник привязан к ИИ-методисту');
}

function deleteAiSource(id) {
    state.aiSources = state.aiSources.filter(s => s.id !== id);
    saveState();
    renderAiSourcesList();
    showToast('Источник отвязан');
}

function renderAiSourcesList() {
    const listEl = document.getElementById('ai-sources-list');
    if (!listEl) return;
    if (state.aiSources.length === 0) {
        listEl.innerHTML = `<div class="text-xs text-zinc-500 bg-neutral-950 border border-dashed border-zinc-800 rounded-xl p-3.5 text-center">Источники не добавлены. Нажмите «Добавить», чтобы вставить выжимку из чата Gemini или план урока.</div>`;
        return;
    }

    listEl.innerHTML = state.aiSources.map(src => `
        <div class="bg-neutral-950 border border-zinc-800 rounded-xl p-3 space-y-1">
            <div class="flex items-center justify-between gap-2">
                <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600/20 text-red-300 border border-red-500/30">
                    ${src.className === 'ALL' ? 'Все классы' : escapeHtml(src.className)}
                </span>
                <button type="button" onclick="deleteAiSource('${src.id}')" class="text-zinc-500 hover:text-red-400 transition" title="Удалить источник">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
            </div>
            <div class="text-xs font-bold text-amber-300">${escapeHtml(src.title)}</div>
            <p class="text-[11px] text-zinc-400 line-clamp-2 leading-snug">${escapeHtml(src.content)}</p>
        </div>
    `).join('');
    if (window.lucide) lucide.createIcons();
}

async function callGeminiCoachApi(userPrompt, attachedImages = []) {
    const ctx = getSelectedAiLessonContext();
    const relevantMemory = state.aiReflections
        .filter(r => !ctx || r.className === ctx.className)
        .slice(0, 6)
        .map(r => `[${r.date}, ${r.className}, тема "${r.topic}"]: ${r.summary}`)
        .join('\n');

    const relevantSources = state.aiSources
        .filter(s => s.className === 'ALL' || !ctx || s.className === ctx.className)
        .slice(0, 5)
        .map(s => `--- ИСТОЧНИК "${s.title}" (${s.className}) ---\n${s.content.slice(0, 2200)}`)
        .join('\n\n');

    const journalContext = buildAiJournalContext(ctx);
    const lessonMat = ctx ? getLessonMaterials(ctx.dateISO, ctx.lessonId) : null;
    const goalsBlock = lessonMat && lessonMat.goals ? `\nЦЕЛИ УРОКА / КСП:\n${lessonMat.goals.slice(0, 1200)}` : '';

    const systemPrompt = [
        `Ты опытный, доброжелательный педагогический методист и наставник педагога (${getTeacherProfile().fullName}, ${getTeacherProfile().schoolFull}, предметы: ${getTeacherProfile().subjects.join(', ')}).`,
        'Твоя задача: проводить рефлексию после уроков (задавать 2–3 точных, живых вопроса о том, как прошёл урок, что удалось, где возникли сложности у учеников), а также давать практические советы к следующим занятиям.',
        'Обязательно опирайся на реальные данные журнала (если они есть), цели КСП, привязанные источники учителя и память прошлых уроков.',
        ctx ? `Текущий выбранный урок: ${ctx.dayName} (${ctx.dateDisplay}), класс ${ctx.className}, предмет "${ctx.subjectName}", тема КТП: "${ctx.topic}".` : '',
        goalsBlock,
        journalContext ? `\nДАННЫЕ ЖУРНАЛА ПО ЭТОМУ УРОКУ:\n${journalContext}` : '',
        relevantSources ? `\nПРИВЯЗАННЫЕ ИСТОЧНИКИ И КОНСПЕКТЫ УЧИТЕЛЯ:\n${relevantSources}` : '',
        relevantMemory ? `\nПАМЯТЬ ПРОШЛЫХ УРОКОВ ПО ЭТОМУ КЛАССУ:\n${relevantMemory}` : '',
        'Отвечай структурированно, с понятными списками, по делу, без лишней воды, с уважением и конкретными приёмами для урока.'
    ].filter(Boolean).join('\n');

    const contents = aiCoachChatHistory
        .filter(m => !m.isLoading && m.text !== 'Анализирую урок, журнал, память и привязанные источники...')
        .slice(-10)
        .map(m => {
            const parts = [];
            if (Array.isArray(m.images)) {
                m.images.forEach(im => {
                    if (im && im.base64 && im.mimeType) {
                        parts.push({ inlineData: { mimeType: im.mimeType, data: im.base64 } });
                    }
                });
            }
            if (m.text) parts.push({ text: m.text });
            return {
                role: m.role === 'user' ? 'user' : 'model',
                parts: parts.length > 0 ? parts : [{ text: 'Вложение' }]
            };
        });

    if (!requireCloudCredentials()) return 'Укажите URL и токен в настройках облака (🔑), чтобы подключить ИИ-методиста.';
    try {
        const response = await fetch(getCloudApiUrl(), {
            method: 'POST',
            body: JSON.stringify({
                token: getCloudToken(),
                action: 'ai',
                systemPrompt,
                contents
            })
        });
        const result = await response.json();
        if (result && result.ok && result.text) {
            return result.text;
        }
        const apiErr = result?.raw?.error?.message || result?.error || 'Неизвестная ошибка ответа ИИ';
        return `Ошибка ИИ: ${apiErr}`;
    } catch (err) {
        return `Не удалось связаться с сервером ИИ: ${err.message}`;
    }
}

let aiPendingAttachments = [];

function compressImageFileToAttachment(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
            const rawDataUrl = String(reader.result || '');
            const img = new Image();
            img.onload = () => {
                const maxSide = 1280;
                let w = img.width;
                let h = img.height;
                if (w > maxSide || h > maxSide) {
                    if (w >= h) {
                        h = Math.round((h * maxSide) / w);
                        w = maxSide;
                    } else {
                        w = Math.round((w * maxSide) / h);
                        h = maxSide;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, w, h);
                const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
                const dataUrl = canvas.toDataURL(mimeType, 0.82);
                const base64 = dataUrl.split(',')[1] || '';
                resolve({ name: file.name || 'фото.jpg', mimeType, base64, dataUrl });
            };
            img.onerror = () => {
                const parts = rawDataUrl.split(',');
                const base64 = parts[1] || '';
                resolve({ name: file.name || 'фото.jpg', mimeType: file.type || 'image/jpeg', base64, dataUrl: rawDataUrl });
            };
            img.src = rawDataUrl;
        };
        reader.readAsDataURL(file);
    });
}

async function handleAiPhotoFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    for (const f of Array.from(fileList)) {
        if (!f.type || !f.type.startsWith('image/')) continue;
        if (aiPendingAttachments.length >= 4) {
            showToast('Максимум 4 фото за одно сообщение');
            break;
        }
        const att = await compressImageFileToAttachment(f);
        if (att.base64) aiPendingAttachments.push(att);
    }
    const inputEl = document.getElementById('ai-photo-input');
    if (inputEl) inputEl.value = '';
    renderAiAttachmentsBar();
}

function handleAiCoachPaste(e) {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    const imageFiles = [];
    for (const it of Array.from(items)) {
        if (it.kind === 'file' && it.type && it.type.startsWith('image/')) {
            const blob = it.getAsFile();
            if (blob) imageFiles.push(blob);
        }
    }
    if (imageFiles.length > 0) {
        e.preventDefault();
        handleAiPhotoFiles(imageFiles);
        showToast('Фото вставлено из буфера обмена');
    }
}

function removeAiPendingAttachment(index) {
    aiPendingAttachments.splice(index, 1);
    renderAiAttachmentsBar();
}

function renderAiAttachmentsBar() {
    const bar = document.getElementById('ai-attachments-bar');
    if (!bar) return;
    if (!aiPendingAttachments.length) {
        bar.classList.add('hidden');
        bar.innerHTML = '';
        return;
    }
    bar.classList.remove('hidden');
    bar.innerHTML = aiPendingAttachments.map((att, idx) => `
        <div class="relative shrink-0 bg-neutral-900 border border-amber-400/40 rounded-xl p-1 flex items-center gap-2 pr-6">
            <img src="${att.dataUrl}" alt="${escapeHtml(att.name)}" class="w-11 h-11 rounded-lg object-cover">
            <span class="text-[11px] text-zinc-200 max-w-[110px] truncate">${escapeHtml(att.name)}</span>
            <button type="button" onclick="removeAiPendingAttachment(${idx})" class="absolute top-1 right-1 text-zinc-400 hover:text-red-400 text-xs font-bold leading-none px-1">✕</button>
        </div>
    `).join('');
}

async function sendMessageToAiCoach(userText) {
    const sendBtn = document.getElementById('ai-coach-send-btn');
    const imgsToSend = [...aiPendingAttachments];
    aiPendingAttachments = [];
    renderAiAttachmentsBar();

    const effectiveText = userText || (imgsToSend.length > 0 ? 'Проанализируй прикреплённое фото урока/работы и дай методические выводы и советы.' : '');
    if (!effectiveText && imgsToSend.length === 0) return;

    aiCoachChatHistory.push({ role: 'user', text: effectiveText, images: imgsToSend });
    renderAiCoachChat();

    if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.classList.add('opacity-60');
    }

    aiCoachChatHistory.push({ role: 'model', text: 'Анализирую урок, журнал, память и привязанные источники...', isLoading: true });
    renderAiCoachChat();

    const reply = await callGeminiCoachApi(effectiveText, imgsToSend);
    aiCoachChatHistory.pop();
    aiCoachChatHistory.push({ role: 'model', text: reply });
    renderAiCoachChat();

    if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.classList.remove('opacity-60');
    }
}

function handleAiCoachKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleAiCoachSubmit(e);
    }
}

function handleAiCoachSubmit(e) {
    e.preventDefault();
    const input = document.getElementById('ai-coach-input');
    if (!input) return;
    const text = input.value.trim();
    if (!text && (!aiPendingAttachments || aiPendingAttachments.length === 0)) return;
    input.value = '';
    sendMessageToAiCoach(text);
}

function sendQuickAiPrompt(text) {
    sendMessageToAiCoach(text);
}

function startAiLessonReflection() {
    const ctx = getSelectedAiLessonContext();
    const prompt = ctx
        ? `Я только что провёл урок в ${ctx.className} (${ctx.dateDisplay}) по предмету «${ctx.subjectName}», тема: «${ctx.topic}». Задай мне 3 коротких вопроса для рефлексии, чтобы мы разобрали, как прошёл урок, и сохранили выводы на будущее.`
        : 'Я только что провёл урок. Задай мне 3 коротких вопроса для педагогической рефлексии.';
    sendMessageToAiCoach(prompt);
}

function askAiNextLessonAdvice() {
    const ctx = getSelectedAiLessonContext();
    const prompt = ctx
        ? `Дай конкретные методические рекомендации к следующему уроку в ${ctx.className} по теме «${ctx.topic}», учитывая нашу память прошлых уроков и привязанные источники.`
        : 'Дай методические рекомендации к следующему уроку на основе сохранённой памяти и привязанных источников.';
    sendMessageToAiCoach(prompt);
}

async function saveCurrentChatToMemory() {
    const ctx = getSelectedAiLessonContext();
    const meaningfulMsgs = aiCoachChatHistory.filter((m, i) => i > 0 && !m.isLoading);
    if (meaningfulMsgs.length === 0) {
        showToast('Сначала обсудите урок в чате');
        return;
    }

    const btn = document.getElementById('ai-save-memory-btn');
    const lbl = document.getElementById('ai-save-memory-label');
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Сжимаю итог...';

    let summaryText = '';
    if (hasCloudCredentials()) try {
        const dialogText = meaningfulMsgs
            .slice(-10)
            .map(m => `${m.role === 'user' ? 'Учитель' : 'Методист'}: ${m.text}`)
            .join('\n\n');
        const response = await fetch(getCloudApiUrl(), {
            method: 'POST',
            body: JSON.stringify({
                token: getCloudToken(),
                action: 'ai',
                systemPrompt: 'Ты педагогический методист. Сожми диалог в 3 очень коротких тезиса (без заголовков, только пункты через «•»): 1) что удалось, 2) где возникли трудности, 3) что учесть на следующем уроке. Максимум 380 символов.',
                contents: [{ role: 'user', parts: [{ text: dialogText }] }]
            })
        });
        const result = await response.json();
        if (result && result.ok && result.text) {
            summaryText = result.text.trim();
        }
    } catch (_) {}

    if (!summaryText) {
        const userNotes = meaningfulMsgs.filter(m => m.role === 'user').map(m => m.text).slice(-2).join(' | ');
        const lastModel = [...meaningfulMsgs].reverse().find(m => m.role === 'model');
        summaryText = userNotes
            ? `Заметки учителя: ${userNotes.slice(0, 240)}${lastModel ? `\nВывод ИИ: ${lastModel.text.slice(0, 200)}...` : ''}`
            : (lastModel ? lastModel.text.slice(0, 320) : 'Итоги обсуждения урока');
    }

    state.aiReflections.unshift({
        id: `ref-${Date.now()}`,
        className: ctx ? ctx.className : 'Общее',
        date: ctx ? ctx.dateDisplay : formatDateDDMMYYYY(new Date()),
        topic: ctx ? ctx.topic : 'Общая рефлексия',
        summary: summaryText
    });
    saveState();
    renderAiMemoryList();
    if (btn) btn.disabled = false;
    if (lbl) lbl.textContent = 'Запомнить итог';
    showToast('Умное резюме урока сохранено в память!');
}

function resetAiCoachChat() {
    aiCoachChatHistory = [
        {
            role: 'model',
            text: 'Готов к новому обсуждению! Выберите урок в панели слева или задайте любой вопрос по теме, опираясь на ваши привязанные источники.'
        }
    ];
    renderAiCoachChat();
}


function openAiCoachForLesson(lessonId, dateISO) {
    switchMainSection('ai_coach');
    const sel = document.getElementById('ai-lesson-selector');
    if (sel) {
        for (let i = 0; i < sel.options.length; i++) {
            try {
                const parsed = JSON.parse(sel.options[i].value);
                if (parsed.lessonId === lessonId && parsed.dateISO === dateISO) {
                    sel.selectedIndex = i;
                    break;
                }
            } catch (_) {}
        }
    }
    const input = document.getElementById('ai-coach-input');
    if (input) input.focus();
    showToast('Урок выбран в ИИ-методисте');
}


function buildAiJournalContext(ctx) {
    if (!ctx) return '';
    const key = getJournalKey(ctx.dateISO, ctx.lessonId);
    const recMap = state.journalRecords && state.journalRecords[key];
    if (!recMap) return '';
    const students = state.rosters[ctx.className] || [];
    const nameById = {};
    students.forEach(s => { nameById[s.id] = s.name; });

    const cfg = getLessonSorConfig(key, ctx.topic);
    const summary = getLessonJournalSummary(ctx.dateISO, ctx.lessonId, ctx.className);
    const metrics = getJournalQualityMetrics(ctx.dateISO, ctx.lessonId, ctx.topic);
    if (!summary.hasData) return '';

    const absentNames = [];
    const lowScorers = [];
    const comments = [];

    Object.entries(recMap).forEach(([stId, r]) => {
        const sName = nameById[stId] || 'Ученик';
        if (r.status === 'absent') absentNames.push(sName);
        const valForCtx = cfg.enabled ? r.sorGrade : r.grade;
        if (typeof valForCtx === 'number') {
            const isLow = cfg.enabled
                ? (valForCtx / (cfg.maxScore || 20)) < 0.5
                : valForCtx <= 4;
            if (isLow) {
                lowScorers.push(`${sName} (${valForCtx}${cfg.enabled ? '/' + cfg.maxScore : ''})`);
            }
        }
        if (r.comment && r.comment.trim()) {
            comments.push(`${sName}: ${r.comment.trim()}`);
        }
    });

    const lines = [];
    lines.push(`Режим оценивания: ${cfg.enabled ? `СОР/СОЧ (макс. ${cfg.maxScore} б.)` : 'ФО (10-балльная шкала)'}.`);
    if (summary.gradedCount > 0) {
        lines.push(`Выставлено оценок: ${summary.gradedCount}, средний балл: ${summary.avgGrade}${summary.maxScoreLabel}${metrics ? `, качество знаний: ${metrics.quality}%, успеваемость: ${metrics.pass}%` : ''}.`);
    }
    if (absentNames.length > 0) {
        lines.push(`Отсутствовали (${absentNames.length}): ${absentNames.slice(0, 8).join(', ')}.`);
    }
    if (lowScorers.length > 0) {
        lines.push(`Низкий результат (нужна поддержка/карточка): ${lowScorers.slice(0, 8).join(', ')}.`);
    }
    if (comments.length > 0) {
        lines.push(`Комментарии учителя в журнале: ${comments.slice(0, 5).join('; ')}.`);
    }
    return lines.join('\n');
}

function sendLessonGoalsToAi() {
    const ctx = state.activeMaterialsContext;
    if (!ctx) return;
    const goals = (document.getElementById('mat-goals')?.value || '').trim();
    const key = getMaterialsKey(ctx.dateISO, ctx.lessonId);
    const curMat = getLessonMaterials(ctx.dateISO, ctx.lessonId);
    curMat.goals = goals;
    state.lessonMaterials[key] = curMat;
    saveState();
    closeMaterialsModal();
    openAiCoachForLesson(ctx.lessonId, ctx.dateISO);
    if (goals) {
        sendMessageToAiCoach(`Подбери 2–3 конкретных задания и быструю рефлексию для урока в ${ctx.className} по теме «${ctx.ktpTopic}», строго опираясь на цели КСП, которые я добавил в материалы урока.`);
    }
}


async function generateLessonDraftWithAi() {
    const ctx = state.activeMaterialsContext;
    if (!ctx) return;
    const btn = document.getElementById('mat-ai-draft-btn');
    const lbl = document.getElementById('mat-ai-draft-label');
    const gEl = document.getElementById('mat-goals');
    const hEl = document.getElementById('mat-handouts');
    const hwEl = document.getElementById('mat-homework');
    const eEl = document.getElementById('mat-extra');

    if ((gEl?.value.trim() || hEl?.value.trim() || hwEl?.value.trim()) &&
        !confirm('В полях уже есть текст. Заменить его новым черновиком от ИИ?')) {
        return;
    }

    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Генерирую...';

    const classMem = (state.aiReflections || [])
        .filter(r => r.className === ctx.className)
        .slice(0, 3)
        .map(r => `[${r.date || r.dateDisplay || ''}] ${r.summary}`)
        .join(' | ');

    const promptText = [
        'Составь готовый практичный черновик урока для школы Казахстана (10-балльная система ФО).',
        `Класс: ${ctx.className}. Предмет: ${ctx.subjectName}. Тема по КТП: ${ctx.ktpTopic}.`,
        classMem ? `Учти заметки по этому классу: ${classMem}.` : '',
        'Верни ответ СТРОГО с четырьмя разделителями (без markdown-звёздочек):',
        '===ЦЕЛИ===',
        '(2–3 конкретные цели обучения и критерии успеха)',
        '===РАЗДАТКА===',
        '(Готовые задания-карточки для печати: Вариант 1 и Вариант 2, по 3 разноуровневых задания)',
        '===ДЗ===',
        '(Краткое, чёткое домашнее задание на 10–15 минут)',
        '===ОБОРУДОВАНИЕ===',
        '(1 строка: что подготовить к уроку)'
    ].filter(Boolean).join('\n');

    if (!requireCloudCredentials()) return;
    try {
        const resp = await fetch(getCloudApiUrl(), {
            method: 'POST',
            body: JSON.stringify({
                token: getCloudToken(),
                action: 'ai',
                systemPrompt: 'Ты опытный методист по русскому языку и литературе в школе Казахстана. Пиши конкретно, без воды, готово к уроку.',
                contents: [{ role: 'user', parts: [{ text: promptText }] }]
            })
        });
        const data = await resp.json();
        if (!data || !data.ok || !data.text) throw new Error(data?.error || 'Пустой ответ ИИ');
        const txt = data.text.trim();
        const extractSec = (tag, nextTag) => {
            const re = nextTag
                ? new RegExp(`===${tag}===\\s*([\\s\\S]*?)(?====${nextTag}===|$)`, 'i')
                : new RegExp(`===${tag}===\\s*([\\s\\S]*)$`, 'i');
            const m = txt.match(re);
            return m ? m[1].trim() : '';
        };
        const goalsVal = extractSec('ЦЕЛИ', 'РАЗДАТКА');
        const handVal = extractSec('РАЗДАТКА', 'ДЗ');
        const hwVal = extractSec('ДЗ', 'ОБОРУДОВАНИЕ');
        const eqVal = extractSec('ОБОРУДОВАНИЕ', null);

        if (goalsVal && gEl) gEl.value = goalsVal;
        if (handVal && hEl) hEl.value = handVal;
        else if (!goalsVal && hEl) hEl.value = txt;
        if (hwVal && hwEl) hwEl.value = hwVal;
        if (eqVal && eEl) eEl.value = eqVal;
        showToast('✨ Черновик урока готов — проверьте и сохраните');
    } catch (err) {
        showToast('Ошибка ИИ: ' + err.message);
    } finally {
        if (btn) btn.disabled = false;
        if (lbl) lbl.textContent = 'Собрать черновик через ИИ';
    }
}


// Регистрация публичного API модуля в глобальной области и ES-экспорт
Object.assign(globalThis, {
  toggleAssistantPanel,
  clearAssistantChat,
  fillAssistantExample,
  handleAssistantKeydown,
  handleAssistantPhotoFiles,
  handleAssistantPaste,
  removeAssistantPendingImage,
  renderAssistantAttachmentsBar,
  renderAssistantMessages,
  inferAcademicYearForMonth,
  extractClassFromText,
  parseRussianDateFromText,
  findLessonForClassOnDate,
  applyGradeOrAttendanceToJournal,
  detectClassByStudentNames,
  parseMatrixGradesText,
  splitGradeChunks,
  isHeaderColon,
  parseAssistantCommand,
  extractAiCommands,
  runMultiDateTextCommands,
  handleAssistantSubmit,
  populateAiLessonSelector,
  getSelectedAiLessonContext,
  formatAiMarkdown,
  applyAiReplyToLesson,
  copyAiReplyText,
  renderAiCoachChat,
  renderAiMemoryList,
  deleteAiReflection,
  openAddSourceModal,
  closeAddSourceModal,
  fillSourceFromDrive,
  saveAiSourceForm,
  deleteAiSource,
  renderAiSourcesList,
  callGeminiCoachApi,
  compressImageFileToAttachment,
  handleAiPhotoFiles,
  handleAiCoachPaste,
  removeAiPendingAttachment,
  renderAiAttachmentsBar,
  sendMessageToAiCoach,
  handleAiCoachKeydown,
  handleAiCoachSubmit,
  sendQuickAiPrompt,
  startAiLessonReflection,
  askAiNextLessonAdvice,
  saveCurrentChatToMemory,
  resetAiCoachChat,
  openAiCoachForLesson,
  buildAiJournalContext,
  sendLessonGoalsToAi,
  generateLessonDraftWithAi,
});

export {
  toggleAssistantPanel,
  clearAssistantChat,
  fillAssistantExample,
  handleAssistantKeydown,
  handleAssistantPhotoFiles,
  handleAssistantPaste,
  removeAssistantPendingImage,
  renderAssistantAttachmentsBar,
  renderAssistantMessages,
  inferAcademicYearForMonth,
  extractClassFromText,
  parseRussianDateFromText,
  findLessonForClassOnDate,
  applyGradeOrAttendanceToJournal,
  detectClassByStudentNames,
  parseMatrixGradesText,
  splitGradeChunks,
  isHeaderColon,
  parseAssistantCommand,
  extractAiCommands,
  runMultiDateTextCommands,
  handleAssistantSubmit,
  populateAiLessonSelector,
  getSelectedAiLessonContext,
  formatAiMarkdown,
  applyAiReplyToLesson,
  copyAiReplyText,
  renderAiCoachChat,
  renderAiMemoryList,
  deleteAiReflection,
  openAddSourceModal,
  closeAddSourceModal,
  fillSourceFromDrive,
  saveAiSourceForm,
  deleteAiSource,
  renderAiSourcesList,
  callGeminiCoachApi,
  compressImageFileToAttachment,
  handleAiPhotoFiles,
  handleAiCoachPaste,
  removeAiPendingAttachment,
  renderAiAttachmentsBar,
  sendMessageToAiCoach,
  handleAiCoachKeydown,
  handleAiCoachSubmit,
  sendQuickAiPrompt,
  startAiLessonReflection,
  askAiNextLessonAdvice,
  saveCurrentChatToMemory,
  resetAiCoachChat,
  openAiCoachForLesson,
  buildAiJournalContext,
  sendLessonGoalsToAi,
  generateLessonDraftWithAi,
};
