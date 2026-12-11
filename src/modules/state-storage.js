// Состояние портала, localStorage, IndexedDB-зеркало, история откатов и бэкап JSON

let _activeStorageScopeId = 'guest';
let STORAGE_KEY = DEFAULT_STORAGE_KEY;

function getStorageKeyForUser(userId) {
    const cleanId = String(userId || '').trim();
    return cleanId ? `${STORAGE_KEY_PREFIX}user_${cleanId}` : DEFAULT_STORAGE_KEY;
}

function getActiveStorageKey() {
    return STORAGE_KEY;
}

function resetInMemoryStateToEmpty() {
    state.profile = JSON.parse(JSON.stringify(DEFAULT_PROFILE));
    state.customKtp = {};
    state.ktpCourseMeta = {};
    state.lessons = [];
    state.rosters = {};
    state.journalRecords = {};
    state.sorSochConfigs = {};
    state.lessonMaterials = {};
    state.lessonNotesByDate = {};
    state.completedByDate = {};
    state.edumarkSyncedByDate = {};
    state.ktpOffsets = {};
    state.notesMigratedToDate = true;
    state.completedMigratedToDate = true;
    state.sorGradesMigrated = true;
    state.onlyToday = false;
    state.onlyPendingEdumark = false;
    state.journalTab = 'lesson';
    state.reportsQuarter = 2;
    state.bellEnabled = false;
    state.driveFiles = JSON.parse(JSON.stringify(DEFAULT_DRIVE_FILES));
    state.aiReflections = [];
    state.aiSources = [];
    state.activeMainSection = 'schedule';
    state.driveFilterClass = 'ALL';
    state.viewMode = 'days';
    state.showGaps = true;
    state.filterClass = 'ALL';
    state.filterShift = 'ALL';
    state.ktpBrowserCourse = '';
    state.activeJournalContext = null;
    state.activeMaterialsContext = null;
}

function setActiveStorageUser(userId) {
    if (_saveStateTimer) {
        clearTimeout(_saveStateTimer);
        _saveStateTimer = null;
    }
    const nextScope = userId ? `user_${String(userId).trim()}` : 'guest';
    _activeStorageScopeId = nextScope;
    STORAGE_KEY = userId ? getStorageKeyForUser(userId) : DEFAULT_STORAGE_KEY;
    resetInMemoryStateToEmpty();
    loadState();
}

const state = {
    profile: JSON.parse(JSON.stringify(DEFAULT_PROFILE)),
    customKtp: {},
    ktpCourseMeta: {},
    lessons: [],
    rosters: {},
    journalRecords: {},
    sorSochConfigs: {},
    lessonMaterials: {},
    lessonNotesByDate: {},
    completedByDate: {},
    edumarkSyncedByDate: {},
    ktpOffsets: {},
    notesMigratedToDate: true,
    completedMigratedToDate: true,
    sorGradesMigrated: true,
    onlyToday: false,
    onlyPendingEdumark: false,
    journalTab: 'lesson',
    reportsQuarter: 2,
    bellEnabled: false,
    driveFiles: [],
    aiReflections: [],
    aiSources: [],
    activeMainSection: 'schedule',
    driveFilterClass: 'ALL',
    viewMode: 'days',
    showGaps: true,
    filterClass: 'ALL',
    filterShift: 'ALL',
    selectedMonday: null,
    ktpBrowserCourse: '',
    activeJournalContext: null,
    activeMaterialsContext: null
};

// ==========================================
// 4. УТИЛИТЫ ВРЕМЕНИ, ДАТ И СОХРАНЕНИЯ
// ==========================================
function buildInitialRosters() {
    const res = {};
    Object.keys(DEFAULT_ROSTERS || {}).forEach(cls => {
        res[cls] = (DEFAULT_ROSTERS[cls] || []).map((name, idx) => ({
            id: `${cls}_init_${idx}`,
            name
        }));
    });
    return res;
}

function deduplicateLessonsList(lessonsList) {
    if (!Array.isArray(lessonsList)) return [];
    const seen = new Set();
    const result = [];
    for (const item of lessonsList) {
        if (!item) continue;
        const key = `${Number(item.day)}__${String(item.start || '').trim()}__${String(item.className || '').trim().toUpperCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(item);
    }
    return result;
}

function loadState() {
    if (typeof invalidateQuarterCache === 'function') invalidateQuarterCache();
    resetInMemoryStateToEmpty();
    try {
        let raw = localStorage.getItem(STORAGE_KEY);
        if (!raw && STORAGE_KEY === DEFAULT_STORAGE_KEY) {
            raw = localStorage.getItem('teacher_portal_khomin_2026_2027_v1');
        }
        if (raw) {
            const parsed = JSON.parse(raw);
            const pIn = (parsed.profile && typeof parsed.profile === 'object') ? parsed.profile : {};
            const hasExistingWork = Boolean(
                (parsed.journalRecords && Object.keys(parsed.journalRecords).length > 0) ||
                (parsed.rosters && Object.values(parsed.rosters).some(arr => Array.isArray(arr) && arr.length > 0)) ||
                (Array.isArray(parsed.lessons) && parsed.lessons.length > 0) ||
                (Array.isArray(parsed.aiReflections) && parsed.aiReflections.length > 0)
            );
            state.profile = {
                ...JSON.parse(JSON.stringify(DEFAULT_PROFILE)),
                ...pIn,
                quarters: {
                    ...JSON.parse(JSON.stringify(DEFAULT_PROFILE.quarters)),
                    ...(pIn.quarters || {})
                },
                onboardingDone: Boolean(pIn.onboardingDone || hasExistingWork)
            };
            state.customKtp = (parsed.customKtp && typeof parsed.customKtp === 'object') ? parsed.customKtp : {};
            state.ktpCourseMeta = (parsed.ktpCourseMeta && typeof parsed.ktpCourseMeta === 'object') ? parsed.ktpCourseMeta : {};
            state.lessons = Array.isArray(parsed.lessons) ? parsed.lessons : [];
            state.rosters = (parsed.rosters && typeof parsed.rosters === 'object') ? parsed.rosters : {};
            state.journalRecords = parsed.journalRecords || {};
            state.sorSochConfigs = parsed.sorSochConfigs || {};
            state.lessonMaterials = parsed.lessonMaterials || {};
            state.lessonNotesByDate = parsed.lessonNotesByDate || {};
            state.completedByDate = parsed.completedByDate || {};
            state.edumarkSyncedByDate = parsed.edumarkSyncedByDate || {};
            state.ktpOffsets = parsed.ktpOffsets || {};
            state.notesMigratedToDate = Boolean(parsed.notesMigratedToDate);
            state.completedMigratedToDate = Boolean(parsed.completedMigratedToDate);
            state.sorGradesMigrated = Boolean(parsed.sorGradesMigrated);
            state.bellEnabled = Boolean(parsed.bellEnabled);
            state.driveFiles = Array.isArray(parsed.driveFiles) && parsed.driveFiles.length > 0
                ? parsed.driveFiles
                : JSON.parse(JSON.stringify(DEFAULT_DRIVE_FILES));
            state.aiReflections = Array.isArray(parsed.aiReflections) ? parsed.aiReflections : [];
            state.aiSources = Array.isArray(parsed.aiSources) ? parsed.aiSources : [];
            if (typeof parsed.showGaps === 'boolean') state.showGaps = parsed.showGaps;
        }
    } catch (e) {
        resetInMemoryStateToEmpty();
    }

    state.lessons = deduplicateLessonsList(state.lessons);

    Object.keys(DEFAULT_ROSTERS || {}).forEach(cls => {
        if (!Array.isArray(state.rosters[cls])) {
            state.rosters[cls] = [];
        }
    });

    // Однократная миграция старых «сквозных» заметок на конкретные даты текущей недели
    if (!state.notesMigratedToDate) {
        const curMon = getMondayOfWeek(new Date());
        let migratedAny = false;
        state.lessons.forEach(l => {
            if (l.note && l.note.trim()) {
                const dObj = getDateForDayOfWeek(curMon, l.day);
                const nKey = getMaterialsKey(toInputDateValue(dObj), l.id);
                if (!state.lessonNotesByDate[nKey]) {
                    state.lessonNotesByDate[nKey] = l.note.trim();
                }
                l.note = '';
                migratedAny = true;
            }
        });
        state.notesMigratedToDate = true;
        if (migratedAny) saveState();
    }

    // Однократная миграция отметок «Урок проведён» на даты текущей недели
    if (!state.completedMigratedToDate) {
        const curMon = getMondayOfWeek(new Date());
        let migratedComp = false;
        state.lessons.forEach(l => {
            if (l.completed) {
                const dObj = getDateForDayOfWeek(curMon, l.day);
                const cKey = getMaterialsKey(toInputDateValue(dObj), l.id);
                state.completedByDate[cKey] = true;
                l.completed = false;
                migratedComp = true;
            }
        });
        state.completedMigratedToDate = true;
        if (migratedComp) saveState();
    }

    // Автоматический перенос старых оценок СОР/СОЧ из поля ФО (r.grade) в отдельное поле (r.sorGrade)
    let migratedSorAny = false;
    const lessonByIdMig = {};
    state.lessons.forEach(l => { lessonByIdMig[l.id] = l; });
    Object.entries(state.journalRecords || {}).forEach(([jKey, recMap]) => {
        if (!recMap || typeof recMap !== 'object') return;
        const [dateISO, lessonId] = jKey.split('__');
        const lesson = lessonByIdMig[lessonId];
        let topic = '';
        if (lesson && dateISO) {
            const [yy, mm, dd] = dateISO.split('-').map(Number);
            if (yy && mm && dd) {
                const ktp = getLessonKtpInfo(lesson, new Date(yy, mm - 1, dd));
                topic = ktp.ktpEntry ? ktp.ktpEntry.topic : '';
            }
        }
        const cfg = state.sorSochConfigs[jKey];
        const isExplicitFo = Boolean(cfg && (cfg.kind === 'FO' || cfg.enabled === false));
        const isSorTopic = /(^|[^А-Яа-яЁёA-Za-z])(СОР|СОЧ)([^А-Яа-яЁёA-Za-z]|$)/i.test(topic);
        const vals = Object.values(recMap);
        const hasOverTen = vals.some(r => r && typeof r.grade === 'number' && r.grade > 10);
        const hasAnySorGrade = vals.some(r => r && typeof r.sorGrade === 'number');
        const isSorLesson = Boolean((!isExplicitFo && ((cfg && cfg.enabled) || isSorTopic)) || hasOverTen);

        if (isSorLesson) {
            let maxMoved = 0;
            let movedThisKey = false;
            Object.values(recMap).forEach(r => {
                if (!r || typeof r.grade !== 'number') return;
                if (r.grade > 10 || (!isExplicitFo && !hasAnySorGrade && typeof r.sorGrade !== 'number')) {
                    r.sorGrade = r.grade;
                    if (r.grade > maxMoved) maxMoved = r.grade;
                    r.grade = null;
                    migratedSorAny = true;
                    movedThisKey = true;
                }
            });
            if (movedThisKey && (!cfg || !cfg.enabled || (maxMoved > (cfg.maxScore || 0)))) {
                const detectedKind = (cfg && (cfg.kind === 'SOCH' || cfg.kind === 'SOR'))
                    ? cfg.kind
                    : (/СОЧ/i.test(topic) ? 'SOCH' : 'SOR');
                const prevMax = (cfg && cfg.maxScore) ? cfg.maxScore : (detectedKind === 'SOCH' ? 20 : 15);
                state.sorSochConfigs[jKey] = {
                    enabled: true,
                    kind: detectedKind,
                    maxScore: Math.max(prevMax, maxMoved)
                };
            }
        }
    });
    if (migratedSorAny || !state.sorGradesMigrated) {
        state.sorGradesMigrated = true;
        if (migratedSorAny) saveState();
    }
}

const _quarterEntriesCache = new Map();
function invalidateQuarterCache() {
    _quarterEntriesCache.clear();
}

let _saveStateTimer = null;
function saveState() {
    invalidateQuarterCache();
    if (_saveStateTimer) {
        clearTimeout(_saveStateTimer);
        _saveStateTimer = null;
    }
    const serializedState = JSON.stringify({
        profile: state.profile,
        customKtp: state.customKtp,
        ktpCourseMeta: state.ktpCourseMeta,
        lessons: state.lessons,
        rosters: state.rosters,
        journalRecords: state.journalRecords,
        sorSochConfigs: state.sorSochConfigs,
        lessonMaterials: state.lessonMaterials,
        lessonNotesByDate: state.lessonNotesByDate,
        completedByDate: state.completedByDate,
        edumarkSyncedByDate: state.edumarkSyncedByDate,
        ktpOffsets: state.ktpOffsets,
        notesMigratedToDate: state.notesMigratedToDate,
        completedMigratedToDate: state.completedMigratedToDate,
        sorGradesMigrated: state.sorGradesMigrated,
        bellEnabled: state.bellEnabled,
        driveFiles: state.driveFiles,
        aiReflections: state.aiReflections,
        aiSources: state.aiSources,
        showGaps: state.showGaps
    });
    try {
        localStorage.setItem(STORAGE_KEY, serializedState);
    } catch (e) {
        if (typeof showToast === 'function') {
            showToast('⚠️ Память localStorage заполнена — данные сохранены в IndexedDB');
        }
    }
    if (typeof mirrorMainStateToIdb === 'function') {
        mirrorMainStateToIdb(serializedState);
    }
    updateSidebarCounters();
    if (typeof markCloudDirty === 'function') markCloudDirty(true);
    if (typeof updateStorageMeter === 'function') updateStorageMeter();
}

function saveStateDebounced(delayMs = 300) {
    if (_saveStateTimer) clearTimeout(_saveStateTimer);
    _saveStateTimer = setTimeout(() => {
        _saveStateTimer = null;
        saveState();
    }, delayMs);
}

function flushPendingSaveState() {
    if (_saveStateTimer) saveState();
}

window.addEventListener('beforeunload', () => {
    flushPendingSaveState();
});

function timeToMinutes(tStr) {
    if (!tStr) return 0;
    const [h, m] = tStr.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
}

function minutesToTime(mins) {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, mins));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatDuration(mins) {
    if (mins <= 0) return '0 мин';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m} мин`;
    if (m === 0) return `${h} ч`;
    return `${h} ч ${m} мин`;
}

function getMondayOfWeek(dateObj) {
    const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
    const day = d.getDay();
    if (day === 0) {
        d.setDate(d.getDate() + 1);
    } else if (day === 6) {
        d.setDate(d.getDate() + 2);
    } else {
        d.setDate(d.getDate() - (day - 1));
    }
    return d;
}

function getDateForDayOfWeek(mondayDate, dayId) {
    const d = new Date(mondayDate.getFullYear(), mondayDate.getMonth(), mondayDate.getDate());
    d.setDate(d.getDate() + (Number(dayId) - 1));
    return d;
}

function toInputDateValue(dateObj) {
    const yyyy = dateObj.getFullYear();
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const dd = String(dateObj.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function formatDateDDMMYYYY(dateObj) {
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const yyyy = dateObj.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
}

function formatDateShort(dateObj) {
    const monthsShort = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    return `${dateObj.getDate()} ${monthsShort[dateObj.getMonth()]}`;
}

function parseDDMMYYYY(str) {
    const [dd, mm, yyyy] = str.split('.').map(Number);
    return new Date(yyyy, (mm || 1) - 1, dd || 1);
}

function makeShortTeacherName(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 3) return `${parts[0]} ${parts[1][0].toUpperCase()}.${parts[2][0].toUpperCase()}.`;
    if (parts.length === 2) return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
    return parts[0] || 'Педагог';
}

function getTeacherProfile() {
    const p = state.profile || DEFAULT_PROFILE;
    const fullName = (p.fullName || DEFAULT_PROFILE.fullName).trim();
    const shortName = (p.shortName && p.shortName.trim()) ? p.shortName.trim() : makeShortTeacherName(fullName);
    const schoolName = (p.schoolName || DEFAULT_PROFILE.schoolName).trim();
    const city = (p.city || '').trim();
    const schoolFull = city ? `${schoolName}, ${city}` : schoolName;
    const academicYear = (p.academicYear || DEFAULT_PROFILE.academicYear).trim();
    const subjects = Array.isArray(p.subjects) && p.subjects.length > 0 ? p.subjects : DEFAULT_PROFILE.subjects;
    const quarters = (p.quarters && typeof p.quarters === 'object') ? p.quarters : DEFAULT_PROFILE.quarters;
    return { fullName, shortName, schoolName, city, schoolFull, academicYear, subjects, quarters, onboardingDone: Boolean(p.onboardingDone) };
}

function parseIsoLocal(isoStr, fallbackDate) {
    if (!isoStr || typeof isoStr !== 'string') return fallbackDate;
    const m = isoStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return fallbackDate;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function getAllKtpCourses() {
    const out = [];
    Object.entries(BUILTIN_KTP_META).forEach(([key, meta]) => {
        const isEdited = Boolean(state.customKtp && Array.isArray(state.customKtp[key]));
        const rows = isEdited ? state.customKtp[key] : (KTP_DATABASE[key] || []);
        out.push({ key, ...meta, count: rows.length, builtin: true, isEdited });
    });
    Object.entries(state.ktpCourseMeta || {}).forEach(([key, meta]) => {
        if (BUILTIN_KTP_META[key]) return;
        const rows = (state.customKtp && Array.isArray(state.customKtp[key])) ? state.customKtp[key] : [];
        out.push({ key, ...meta, count: rows.length, builtin: false, isEdited: true });
    });
    return out;
}

function getKtpList(courseKey) {
    if (!courseKey) return [];
    if (state.customKtp && Array.isArray(state.customKtp[courseKey])) {
        return state.customKtp[courseKey];
    }
    return KTP_DATABASE[courseKey] || [];
}

function resolveKtpCourseKey(className, subjectName, isHome = false, dayId = 1) {
    const cls = (className || '').toUpperCase().trim();
    const subjLow = (subjectName || '').toLowerCase().trim();
    // 1) Сначала ищем пользовательские курсы КТП по точному классу или параллели + предмету
    const customMetaEntries = Object.entries(state.ktpCourseMeta || {});
    for (const [k, m] of customMetaEntries) {
        if (!m) continue;
        const pat = String(m.classPattern || '').toUpperCase().trim();
        const mSubj = String(m.subjectName || '').toLowerCase().trim();
        const classOk = !pat || cls === pat || cls.startsWith(pat);
        const subjOk = !mSubj || !subjLow || mSubj === subjLow;
        if (classOk && subjOk) return k;
    }
    // 2) Встроенные курсы КТП
    if (cls === '5В' || isHome) {
        if (subjLow.includes('чтен') || (!subjLow && Number(dayId) === 5)) return '5_home_read';
        return '5_home_rus';
    }
    if (cls.startsWith('6')) {
        if (subjLow.includes('литер') || (!subjLow && (Number(dayId) === 2 || Number(dayId) === 4))) return '6_lit';
        if (!subjLow || subjLow.includes('русск')) return '6_rus';
    }
    if (cls.startsWith('7')) {
        if (subjLow.includes('литер') || (!subjLow && (Number(dayId) === 2 || Number(dayId) === 4))) return '7_lit';
        if (!subjLow || subjLow.includes('русск')) return '7_rus';
    }
    return null;
}

function getAcademicQuarterLabel(dateObj) {
    const t = dateObj.getTime();
    const labels = { 1: 'I четверть', 2: 'II четверть', 3: 'III четверть', 4: 'IV четверть' };
    for (let q = 1; q <= 4; q++) {
        const [s, e] = getQuarterBounds(q);
        if (t >= s.getTime() && t <= e.getTime()) return labels[q];
    }
    return 'Каникулы / Межчетвертной период';
}

function exportFullBackupJson() {
    const payload = {
        version: 'portal-2026-2027-backup',
        exportedAt: new Date().toISOString(),
        data: {
            profile: state.profile,
            customKtp: state.customKtp,
            ktpCourseMeta: state.ktpCourseMeta,
            lessons: state.lessons,
            rosters: state.rosters,
            journalRecords: state.journalRecords,
            sorSochConfigs: state.sorSochConfigs,
            lessonMaterials: state.lessonMaterials,
            lessonNotesByDate: state.lessonNotesByDate,
            completedByDate: state.completedByDate,
            edumarkSyncedByDate: state.edumarkSyncedByDate,
            ktpOffsets: state.ktpOffsets,
            driveFiles: state.driveFiles,
            aiReflections: state.aiReflections,
            aiSources: state.aiSources,
            showGaps: state.showGaps
        }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portal-backup-${toInputDateValue(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Резервная копия (.json) скачана');
}

function triggerImportBackupJson() {
    const inp = document.getElementById('backup-json-input');
    if (inp) { inp.value = ''; inp.click(); }
}

function importFullBackupJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(String(reader.result || '{}'));
            const d = parsed.data || parsed;
            if (!d || typeof d !== 'object') throw new Error('Неверный формат файла');
            if (d.profile && typeof d.profile === 'object') state.profile = { ...JSON.parse(JSON.stringify(DEFAULT_PROFILE)), ...d.profile };
            if (d.customKtp && typeof d.customKtp === 'object') state.customKtp = d.customKtp;
            if (d.ktpCourseMeta && typeof d.ktpCourseMeta === 'object') state.ktpCourseMeta = d.ktpCourseMeta;
            if (Array.isArray(d.lessons) && d.lessons.length > 0) state.lessons = deduplicateLessonsList(d.lessons);
            if (d.rosters) state.rosters = d.rosters;
            if (d.journalRecords) state.journalRecords = d.journalRecords;
            if (d.sorSochConfigs) state.sorSochConfigs = d.sorSochConfigs;
            if (d.lessonMaterials) state.lessonMaterials = d.lessonMaterials;
            if (d.lessonNotesByDate) state.lessonNotesByDate = d.lessonNotesByDate;
            if (d.completedByDate) state.completedByDate = d.completedByDate;
            if (d.edumarkSyncedByDate) state.edumarkSyncedByDate = d.edumarkSyncedByDate;
            if (d.ktpOffsets) state.ktpOffsets = d.ktpOffsets;
            if (Array.isArray(d.driveFiles)) state.driveFiles = d.driveFiles;
            if (Array.isArray(d.aiReflections)) state.aiReflections = d.aiReflections;
            if (Array.isArray(d.aiSources)) state.aiSources = d.aiSources;
            saveState();
            applyProfileToUI();
            renderAll();
            if (state.activeMainSection === 'grades_reports') renderGradesAndReportsSection();
            if (state.activeMainSection === 'drive') renderDriveRepository();
            if (state.activeMainSection === 'ai_coach') { renderAiMemoryList(); renderAiSourcesList(); }
            showToast('Данные успешно восстановлены из резервной копии!');
        } catch (err) {
            alert('Ошибка восстановления файла: ' + err.message);
        }
    };
    reader.readAsText(file, 'utf-8');
}

const SNAPSHOT_DB_NAME = 'teacher_portal_snapshots_v1';
const SNAPSHOT_STORE = 'snapshots';
const MAX_SNAPSHOTS = 10;

function openSnapshotDb() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('IndexedDB недоступен'));
        const req = indexedDB.open(SNAPSHOT_DB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
                db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'id' });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function pushAutoSnapshot(reason = 'Снимок') {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const db = await openSnapshotDb();
        const snap = {
            id: Date.now(),
            createdAt: new Date().toLocaleString('ru-RU'),
            reason,
            sizeKb: Math.max(1, Math.round((raw.length * 2) / 1024)),
            payload: raw
        };
        await new Promise((resolve, reject) => {
            const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
            const store = tx.objectStore(SNAPSHOT_STORE);
            store.put(snap);
            const allReq = store.getAllKeys();
            allReq.onsuccess = () => {
                const keys = (allReq.result || []).sort((a, b) => a - b);
                while (keys.length > MAX_SNAPSHOTS) {
                    store.delete(keys.shift());
                }
            };
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
        });
    } catch (_) {}
}

async function listSnapshots() {
    try {
        const db = await openSnapshotDb();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(SNAPSHOT_STORE, 'readonly');
            const req = tx.objectStore(SNAPSHOT_STORE).getAll();
            req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.id - a.id));
            req.onerror = () => reject(req.error);
        });
    } catch (_) {
        return [];
    }
}

async function restoreSnapshotById(snapId) {
    const snaps = await listSnapshots();
    const target = snaps.find(s => s.id === snapId);
    if (!target) return;
    if (!confirm(`Откатить портал к снимку от ${target.createdAt} (${target.reason})?`)) return;
    localStorage.setItem(STORAGE_KEY, target.payload);
    loadState();
    saveState();
    renderAll();
    renderDriveRepository();
    renderAiMemoryList();
    renderAiSourcesList();
    closeSnapshotsModal();
    showToast('⏪ Версия успешно восстановлена');
}

async function undoLastSnapshot() {
    const snaps = await listSnapshots();
    if (!snaps.length) {
        showToast('История откатов пока пуста');
        return;
    }
    await restoreSnapshotById(snaps[0].id);
}

async function saveManualSnapshot() {
    await pushAutoSnapshot('Ручной снимок');
    await renderSnapshotsModalList();
    showToast('Снимок сохранён в историю');
}

async function openSnapshotsModal() {
    const modal = document.getElementById('snapshots-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    updateStorageMeter();
    await renderSnapshotsModalList();
    if (window.lucide) lucide.createIcons();
}

function closeSnapshotsModal() {
    const modal = document.getElementById('snapshots-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

async function renderSnapshotsModalList() {
    const box = document.getElementById('snapshots-list');
    if (!box) return;
    const snaps = await listSnapshots();
    if (!snaps.length) {
        box.innerHTML = `<div class="text-center py-8 text-zinc-500 text-xs">Снимков пока нет. Они создаются автоматически перед очисткой, импортом или загрузкой из облака.</div>`;
        return;
    }
    box.innerHTML = snaps.map(s => `
        <div class="bg-neutral-900 border border-zinc-800 rounded-xl p-3 flex items-center justify-between gap-3">
            <div class="min-w-0">
                <div class="text-xs font-bold text-white truncate">${escapeHtml(s.reason)}</div>
                <div class="text-[11px] text-zinc-400 mt-0.5">${escapeHtml(s.createdAt)} • ~${s.sizeKb} КБ</div>
            </div>
            <button type="button" onclick="restoreSnapshotById(${s.id})" class="shrink-0 px-3 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400 text-amber-300 hover:text-neutral-950 border border-amber-400/35 text-xs font-bold transition">Откатить</button>
        </div>
    `).join('');
}

function updateStorageMeter() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY) || '';
        const kb = Math.max(1, Math.round((raw.length * 2) / 1024));
        const pct = Math.min(100, Math.round((kb / 5120) * 100));
        const meter = document.getElementById('cloud-storage-meter');
        if (meter) {
            meter.textContent = `Память: ${kb} КБ / ~5 МБ (${pct}%)`;
            meter.style.color = pct >= 70 ? '#f87171' : '#94a3b8';
        }
        const snapInfo = document.getElementById('snapshots-storage-info');
        if (snapInfo) {
            snapInfo.textContent = `Занято в localStorage: ${kb} КБ из ~5 120 КБ (${pct}%)`;
        }
    } catch (_) {}
}

const MAIN_IDB_NAME = 'teacher_portal_main_db_v1';
const MAIN_IDB_STORE = 'kv';

function openMainStateIdb() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('No IDB'));
        const req = indexedDB.open(MAIN_IDB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(MAIN_IDB_STORE)) {
                db.createObjectStore(MAIN_IDB_STORE);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function mirrorMainStateToIdb(serializedStr) {
    try {
        const db = await openMainStateIdb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(MAIN_IDB_STORE, 'readwrite');
            tx.objectStore(MAIN_IDB_STORE).put(serializedStr, getActiveStorageKey());
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
        });
    } catch (_) {}
}

async function restoreMainStateFromIdbIfEmpty() {
    const curKey = getActiveStorageKey();
    if (localStorage.getItem(curKey)) return false;
    try {
        const db = await openMainStateIdb();
        let saved = await new Promise((resolve, reject) => {
            const tx = db.transaction(MAIN_IDB_STORE, 'readonly');
            const req = tx.objectStore(MAIN_IDB_STORE).get(curKey);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
        if (!saved && curKey === DEFAULT_STORAGE_KEY) {
            saved = await new Promise((resolve, reject) => {
                const tx = db.transaction(MAIN_IDB_STORE, 'readonly');
                const req = tx.objectStore(MAIN_IDB_STORE).get('teacher_portal_khomin_2026_2027_v1');
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => reject(req.error);
            });
        }
        if (saved && typeof saved === 'string') {
            try { localStorage.setItem(STORAGE_KEY, saved); } catch (_) {}
            loadState();
            renderAll();
            renderDriveRepository();
            renderAiMemoryList();
            renderAiSourcesList();
            showToast('💾 Данные восстановлены из резервного хранилища IndexedDB');
            return true;
        }
    } catch (_) {}
    return false;
}


// Регистрация публичного API модуля в глобальной области и ES-экспорт
Object.assign(globalThis, {
  state,
  STORAGE_KEY,
  getStorageKeyForUser,
  getActiveStorageKey,
  resetInMemoryStateToEmpty,
  setActiveStorageUser,
  buildInitialRosters,
  deduplicateLessonsList,
  loadState,
  _quarterEntriesCache,
  invalidateQuarterCache,
  saveState,
  saveStateDebounced,
  flushPendingSaveState,
  timeToMinutes,
  minutesToTime,
  formatDuration,
  getMondayOfWeek,
  getDateForDayOfWeek,
  toInputDateValue,
  formatDateDDMMYYYY,
  formatDateShort,
  parseDDMMYYYY,
  makeShortTeacherName,
  getTeacherProfile,
  parseIsoLocal,
  getAllKtpCourses,
  getKtpList,
  resolveKtpCourseKey,
  getAcademicQuarterLabel,
  exportFullBackupJson,
  triggerImportBackupJson,
  importFullBackupJsonFile,
  SNAPSHOT_DB_NAME,
  SNAPSHOT_STORE,
  MAX_SNAPSHOTS,
  openSnapshotDb,
  pushAutoSnapshot,
  listSnapshots,
  restoreSnapshotById,
  undoLastSnapshot,
  saveManualSnapshot,
  openSnapshotsModal,
  closeSnapshotsModal,
  renderSnapshotsModalList,
  updateStorageMeter,
  MAIN_IDB_NAME,
  MAIN_IDB_STORE,
  openMainStateIdb,
  mirrorMainStateToIdb,
  restoreMainStateFromIdbIfEmpty,
});

export {
  state,
  STORAGE_KEY,
  getStorageKeyForUser,
  getActiveStorageKey,
  resetInMemoryStateToEmpty,
  setActiveStorageUser,
  buildInitialRosters,
  deduplicateLessonsList,
  loadState,
  _quarterEntriesCache,
  invalidateQuarterCache,
  saveState,
  saveStateDebounced,
  flushPendingSaveState,
  timeToMinutes,
  minutesToTime,
  formatDuration,
  getMondayOfWeek,
  getDateForDayOfWeek,
  toInputDateValue,
  formatDateDDMMYYYY,
  formatDateShort,
  parseDDMMYYYY,
  makeShortTeacherName,
  getTeacherProfile,
  parseIsoLocal,
  getAllKtpCourses,
  getKtpList,
  resolveKtpCourseKey,
  getAcademicQuarterLabel,
  exportFullBackupJson,
  triggerImportBackupJson,
  importFullBackupJsonFile,
  SNAPSHOT_DB_NAME,
  SNAPSHOT_STORE,
  MAX_SNAPSHOTS,
  openSnapshotDb,
  pushAutoSnapshot,
  listSnapshots,
  restoreSnapshotById,
  undoLastSnapshot,
  saveManualSnapshot,
  openSnapshotsModal,
  closeSnapshotsModal,
  renderSnapshotsModalList,
  updateStorageMeter,
  MAIN_IDB_NAME,
  MAIN_IDB_STORE,
  openMainStateIdb,
  mirrorMainStateToIdb,
  restoreMainStateFromIdbIfEmpty,
};
