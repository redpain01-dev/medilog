import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Play, Pause, Square, RotateCcw, ChevronLeft, ChevronRight, ChevronDown, ChevronUp,
  BookOpen, Timer as TimerIcon, BarChart3, Stethoscope, Download, Upload, X,
  Settings, Bell, BellOff, HelpCircle, Plus, Check, Trash2, LayoutGrid, ListChecks, PenLine,
  Mic, Square as StopIcon, CopyPlus, BookmarkPlus, MessageSquare,
  ShieldAlert, Share2, Copy, Clock,
} from 'lucide-react';

// ============================================================
//  Hyperdoctor MediLog
//  medilog.hyperdoctor.app
// ============================================================
const C = {
  paper: '#F3F1E9',
  card: '#FCFBF6',
  line: '#DBD6C7',
  ink: '#22303A',
  inkSoft: '#68737C',
  teal: '#2E7D6E',
  clay: '#C1502E',
  amber: '#D98A2B',
};
const MONO = "'IBM Plex Mono', ui-monospace, monospace";
const SANS = "'IBM Plex Sans', ui-sans-serif, system-ui, sans-serif";

// ============================================================
//  저장소 어댑터
//  아티팩트에서는 window.storage, 배포된 사이트에서는 localStorage를 씁니다.
// ============================================================
const store = {
  async get(key) {
    if (typeof window !== 'undefined' && window.storage) {
      const r = await window.storage.get(key, false);
      return r ? r.value : null;
    }
    return window.localStorage.getItem(key);
  },
  async set(key, value) {
    if (typeof window !== 'undefined' && window.storage) {
      const r = await window.storage.set(key, value, false);
      return !!r;
    }
    window.localStorage.setItem(key, value);
    return true;
  },
};

// ============================================================
//  유틸
// ============================================================
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
}
function fmtDuration(sec) {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60), mm = m % 60;
  return mm === 0 ? `${h}시간` : `${h}시간 ${mm}분`;
}
function startOfWeek(d) {
  const x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  x.setHours(0, 0, 0, 0);
  return x;
}
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sameDay = (a, b) => keyOf(a) === keyOf(b);
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function getLinkedDiaryState() {
  const fallback = { date: new Date(), view: 'day', hasDeepLink: false };
  if (typeof window === 'undefined') return fallback;

  const params = new URLSearchParams(window.location.search);
  const rawDate = params.get('date');
  const rawView = params.get('view');
  let date = fallback.date;

  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate || '')) {
    const [year, month, day] = rawDate.split('-').map(Number);
    const parsed = new Date(year, month - 1, day);
    if (
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    ) {
      date = parsed;
    }
  }

  return {
    date,
    view: ['day', 'week', 'month'].includes(rawView) ? rawView : 'day',
    hasDeepLink: params.has('date') || params.has('view'),
  };
}

// 예전 저장 형식(문자열, 태그만 있던 형식)과의 호환을 유지합니다.
function normalizeEntry(v) {
  if (!v) return { text: '', tags: [], todos: [], blocks: {} };
  if (typeof v === 'string') return { text: v, tags: [], todos: [], blocks: {} };
  return {
    text: v.text || '',
    tags: Array.isArray(v.tags) ? v.tags : [],
    todos: Array.isArray(v.todos) ? v.todos : [],
    blocks: v.blocks && typeof v.blocks === 'object' ? v.blocks : {},
  };
}

const SUGGESTED_TAGS = ['외래', '병동', '당직', '응급', '수술', '회의', '연구', '학회'];

// 구글 폼을 만든 뒤 아래 주소만 바꾸면 '의견 보내기' 버튼이 연결됩니다.
const FEEDBACK_URL = '';

// 주/월 메모는 일별 기록과 분리된 별도 저장소에 보관합니다.
const weekKeyOf = (d) => `W:${keyOf(startOfWeek(d))}`;
const monthKeyOf = (d) => `M:${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

function normalizeNote(v) {
  if (!v) return { text: '', goals: [], carryDismissed: false };
  if (typeof v === 'string') return { text: v, goals: [], carryDismissed: false };
  return {
    text: v.text || '',
    goals: Array.isArray(v.goals) ? v.goals : [],
    carryDismissed: !!v.carryDismissed,
  };
}

// 시간 블록 한 칸: 예전엔 문자열이었고 지금은 { text, done } 입니다.
function normalizeBlock(v) {
  if (!v) return { text: '', done: false };
  if (typeof v === 'string') return { text: v, done: false };
  return { text: v.text || '', done: !!v.done };
}

// ============================================================
//  백업 알림
//  이 앱의 기록은 브라우저 저장소에만 남습니다. 사파리 방문기록 삭제,
//  기기 교체, 장기 미방문(iOS의 7일 저장소 정리) 어느 쪽이든 통째로 사라지므로
//  주기적으로 내보내기를 권하는 알림을 둡니다.
// ============================================================
const DAY_MS = 86400000;
const BACKUP_INTERVALS = [
  { days: 7, label: '주 1회' },
  { days: 14, label: '2주에 한 번' },
  { days: 30, label: '월 1회' },
  { days: 0, label: '알리지 않음' },
];
const DEFAULT_BACKUP_META = { lastBackupAt: null, intervalDays: 14, snoozedUntil: null };
const SNOOZE_DAYS = 3;

function normalizeBackupMeta(v) {
  if (!v || typeof v !== 'object') return { ...DEFAULT_BACKUP_META };
  const iv = BACKUP_INTERVALS.some(o => o.days === v.intervalDays)
    ? v.intervalDays : DEFAULT_BACKUP_META.intervalDays;
  return {
    lastBackupAt: Number.isFinite(v.lastBackupAt) ? v.lastBackupAt : null,
    intervalDays: iv,
    snoozedUntil: Number.isFinite(v.snoozedUntil) ? v.snoozedUntil : null,
  };
}

// 기록이 어느 정도 쌓이기 전에는 재촉하지 않습니다.
const FIRST_NAG_DIARY_DAYS = 3;
const FIRST_NAG_SESSIONS = 10;

function backupReminderState(meta, diaryDays, sessionCount, now = Date.now()) {
  const daysSince = meta.lastBackupAt == null
    ? null : Math.floor((now - meta.lastBackupAt) / DAY_MS);
  const base = { due: false, daysSince, everBackedUp: meta.lastBackupAt != null };
  if (!meta.intervalDays) return base;                                  // 사용자가 끔
  if (diaryDays === 0 && sessionCount === 0) return base;               // 지킬 기록이 없음
  if (meta.snoozedUntil && meta.snoozedUntil > now) return base;        // 나중에 보기
  if (meta.lastBackupAt == null) {
    return { ...base, due: diaryDays >= FIRST_NAG_DIARY_DAYS || sessionCount >= FIRST_NAG_SESSIONS };
  }
  return { ...base, due: daysSince >= meta.intervalDays };
}

const SESSION_TYPES = {
  consult: { label: '진료', color: C.clay },
  focus: { label: '집중', color: C.teal },
  stopwatch: { label: '스톱워치', color: C.inkSoft },
};

// ---- 알림 수단 ---------------------------------------------
function beep(times = 3) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    for (let i = 0; i < times; i++) {
      const t0 = ctx.currentTime + i * 0.35;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = 880;
      o.start(t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
      o.stop(t0 + 0.32);
    }
  } catch (e) { /* 오디오 미지원 */ }
}
function vibrate() {
  try { if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 500]); } catch (e) { /* 미지원 */ }
}
function notify(title, body) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    new Notification(title, { body, tag: 'medilog-timer', renotify: true, icon: '/icon-192.png' });
  } catch (e) { /* 알림 미지원 */ }
}

// ============================================================
//  메인
// ============================================================
export default function App() {
  const [initialDiaryState] = useState(getLinkedDiaryState);
  const [tab, setTab] = useState('diary');
  const [diary, setDiary] = useState({});
  const [sessions, setSessions] = useState([]);
  const [templates, setTemplates] = useState({});
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [saveErr, setSaveErr] = useState(false);
  const [selectedDate, setSelectedDate] = useState(initialDiaryState.date);
  const [showBackup, setShowBackup] = useState(false);
  const [backupMeta, setBackupMeta] = useState(DEFAULT_BACKUP_META);
  const [showTour, setShowTour] = useState(false);
  const [notifPerm, setNotifPerm] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    let on = true;
    (async () => {
      try {
        const [d, s, o, tpl, nt, bm] = await Promise.all([
          store.get('diary-entries').catch(() => null),
          store.get('timer-sessions').catch(() => null),
          store.get('onboarded-v1').catch(() => null),
          store.get('block-templates').catch(() => null),
          store.get('period-notes').catch(() => null),
          store.get('backup-meta').catch(() => null),
        ]);
        if (on && d) {
          const raw = JSON.parse(d), norm = {};
          Object.keys(raw).forEach(k => { norm[k] = normalizeEntry(raw[k]); });
          setDiary(norm);
        }
        if (on && s) setSessions(JSON.parse(s));
        if (on && tpl) setTemplates(JSON.parse(tpl));
        if (on && nt) setNotes(JSON.parse(nt));
        if (on && bm) setBackupMeta(normalizeBackupMeta(JSON.parse(bm)));
        if (on && !o && !initialDiaryState.hasDeepLink) setShowTour(true);
      } catch (e) { if (on && !initialDiaryState.hasDeepLink) setShowTour(true); }
      finally { if (on) setLoading(false); }
    })();
    return () => { on = false; };
  }, [initialDiaryState.hasDeepLink]);

  const saveDiary = useCallback(async (next) => {
    setDiary(next);
    try { setSaveErr(!(await store.set('diary-entries', JSON.stringify(next)))); }
    catch { setSaveErr(true); }
  }, []);
  const saveSessions = useCallback(async (next) => {
    setSessions(next);
    try { setSaveErr(!(await store.set('timer-sessions', JSON.stringify(next)))); }
    catch { setSaveErr(true); }
  }, []);

  const saveTemplates = useCallback(async (next) => {
    setTemplates(next);
    try { setSaveErr(!(await store.set('block-templates', JSON.stringify(next)))); }
    catch { setSaveErr(true); }
  }, []);

  const saveNotes = useCallback(async (next) => {
    setNotes(next);
    try { setSaveErr(!(await store.set('period-notes', JSON.stringify(next)))); }
    catch { setSaveErr(true); }
  }, []);

  // 백업 알림 설정은 기록이 아니라 환경설정이므로 저장 실패해도 배너를 띄우지 않습니다.
  const saveBackupMeta = useCallback(async (next) => {
    setBackupMeta(next);
    try { await store.set('backup-meta', JSON.stringify(next)); } catch (e) { /* 무시 */ }
  }, []);

  const markBackedUp = useCallback(() => {
    setBackupMeta((prev) => {
      const next = { ...prev, lastBackupAt: Date.now(), snoozedUntil: null };
      store.set('backup-meta', JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const snoozeBackup = useCallback(() => {
    setBackupMeta((prev) => {
      const next = { ...prev, snoozedUntil: Date.now() + SNOOZE_DAYS * DAY_MS };
      store.set('backup-meta', JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const reminder = useMemo(
    () => backupReminderState(backupMeta, Object.keys(diary).length, sessions.length),
    [backupMeta, diary, sessions.length]
  );

  const recordSession = useCallback((s) => { saveSessions([...sessions, s]); }, [sessions, saveSessions]);

  const finishTour = async (goTimer) => {
    setShowTour(false);
    try { await store.set('onboarded-v1', '1'); } catch (e) { /* 무시 */ }
    if (goTimer) setTab('timer');
  };

  const requestNotif = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const p = await Notification.requestPermission();
      setNotifPerm(p);
      if (p === 'granted') notify('Hyperdoctor MediLog', '이제 타이머가 끝나면 알림으로 알려드려요.');
    } catch (e) { /* 무시 */ }
  };

  if (loading) {
    return <div style={{ background: C.paper, fontFamily: MONO, color: C.inkSoft }}
      className="min-h-screen flex items-center justify-center text-sm">불러오는 중…</div>;
  }

  return (
    <div style={{ background: C.paper, fontFamily: SANS, color: C.ink }} className="min-h-screen w-full">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap');
        * { -webkit-tap-highlight-color: transparent; }
        textarea, input { font-family: ${SANS}; }
        @keyframes ml-flash { 0%,100% { opacity: 0; } 50% { opacity: 0.55; } }
        .ml-flash { animation: ml-flash 0.55s steps(1,end) infinite; }
        @media (prefers-reduced-motion: reduce) { .ml-flash { animation: none; opacity: 0.3; } }
      `}</style>

      <div className="max-w-3xl mx-auto px-4 pb-36 pt-8">
        {/* 헤더 */}
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2 min-w-0">
            <Stethoscope size={18} style={{ color: C.teal }} className="shrink-0" />
            <span style={{ fontFamily: MONO, color: C.teal }} className="text-sm font-bold tracking-tight">Hyperdoctor</span>
            <span style={{ fontFamily: MONO }} className="text-sm font-semibold">MediLog</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={() => setShowTour(true)} aria-label="사용법 보기"
              className="p-1.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
              style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}><HelpCircle size={14} /></button>
            <button onClick={() => setShowBackup(true)}
              className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
              style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}>
              <Settings size={13} /> 백업
            </button>
          </div>
        </div>
        <p style={{ color: C.inkSoft }} className="text-xs mb-4">진료 사이의 시간을 기록하고, 하루를 남기는 다이어리</p>

        {/* 알림 권한 배너 */}
        {notifPerm === 'default' && (
          <div className="rounded-md p-3 mb-4 flex items-center gap-3" style={{ background: C.card, border: `1px solid ${C.line}` }}>
            <Bell size={16} style={{ color: C.teal }} className="shrink-0" />
            <div className="flex-1 text-xs" style={{ color: C.inkSoft }}>
              진료 중 화면을 못 볼 때도 타이머 종료를 알려드릴까요?
            </div>
            <button onClick={requestNotif}
              className="text-xs px-3 py-1.5 rounded shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
              style={{ background: C.teal, color: '#fff' }}>알림 켜기</button>
          </div>
        )}
        {notifPerm === 'denied' && (
          <div className="rounded-md p-3 mb-4 flex items-center gap-2 text-xs" style={{ background: C.card, border: `1px solid ${C.line}`, color: C.inkSoft }}>
            <BellOff size={14} className="shrink-0" />
            알림이 차단돼 있어요. 브라우저 주소창의 자물쇠 아이콘에서 알림을 허용할 수 있습니다.
          </div>
        )}

        {reminder.due && (
          <BackupReminder state={reminder} onBackup={() => setShowBackup(true)} onSnooze={snoozeBackup} />
        )}

        {saveErr && <div className="text-xs mb-4" style={{ color: C.clay }}>저장에 실패했어요 — 이 화면에서는 계속 사용할 수 있어요.</div>}

        {tab === 'diary' && <DiaryView diary={diary} sessions={sessions} selectedDate={selectedDate} setSelectedDate={setSelectedDate}
          initialRange={initialDiaryState.view}
          onSaveDiary={saveDiary} templates={templates} onSaveTemplates={saveTemplates}
          notes={notes} onSaveNotes={saveNotes} />}
        {tab === 'timer' && <TimerView onRecord={recordSession} todaySessions={sessions.filter(s => s.date === keyOf(new Date()))} notifPerm={notifPerm} />}
        {tab === 'stats' && <StatsView sessions={sessions} diary={diary} />}

        <AdSlot />

        <footer className="mt-6 text-center text-xs" style={{ color: C.inkSoft }}>
          <a href="/privacy.html" className="underline">개인정보처리방침</a>
          <span className="mx-2">·</span>
          <span>Hyperdoctor MediLog</span>
        </footer>
      </div>

      {showTour && <Onboarding onFinish={finishTour} />}
      {showBackup && (
        <BackupPanel
          diary={diary} sessions={sessions} notes={notes} templates={templates}
          meta={backupMeta} reminder={reminder}
          onSaveMeta={saveBackupMeta} onMarkBackedUp={markBackedUp}
          onClose={() => setShowBackup(false)}
          onRestore={(d, s, n, tpl) => {
            saveDiary(d);
            saveSessions(s);
            if (n) saveNotes(n);
            if (tpl) saveTemplates(tpl);
          }} />
      )}

      {/* 아이폰 홈 인디케이터가 탭을 가리지 않도록 그만큼 아래에 여백을 둡니다. */}
      <nav className="fixed bottom-0 left-0 right-0"
        style={{ background: C.card, borderTop: `1px solid ${C.line}`, paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        <div className="max-w-3xl mx-auto grid grid-cols-3">
          <TabButton active={tab === 'diary'} onClick={() => setTab('diary')} icon={<BookOpen size={18} />} label="다이어리" />
          <TabButton active={tab === 'timer'} onClick={() => setTab('timer')} icon={<TimerIcon size={18} />} label="타이머" />
          <TabButton active={tab === 'stats'} onClick={() => setTab('stats')} icon={<BarChart3 size={18} />} label="통계" />
        </div>
      </nav>
    </div>
  );
}

function BackupReminder({ state, onBackup, onSnooze }) {
  const headline = state.everBackedUp
    ? `마지막 백업 후 ${state.daysSince}일 지났어요`
    : '아직 한 번도 백업하지 않았어요';
  return (
    <div className="rounded-md p-3 mb-4 flex items-start gap-3"
      style={{ background: C.card, border: `1px solid ${C.amber}` }}>
      <ShieldAlert size={16} style={{ color: C.amber }} className="shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <div className="text-xs font-semibold mb-1">{headline}</div>
        <p className="text-xs leading-relaxed" style={{ color: C.inkSoft }}>
          기록은 이 브라우저 안에만 있습니다. 방문기록을 지우거나 기기를 바꾸면 그대로 사라져요.
          파일로 내보내 두면 나중에 어느 기기에서든 되돌릴 수 있습니다.
        </p>
        <div className="flex flex-wrap gap-2 mt-2.5">
          <button onClick={onBackup}
            className="text-xs px-3 py-1.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
            style={{ background: C.teal, color: '#fff' }}>지금 백업하기</button>
          <button onClick={onSnooze}
            className="text-xs px-3 py-1.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
            style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}>{SNOOZE_DAYS}일 뒤에 다시</button>
        </div>
      </div>
    </div>
  );
}

function TabButton({ active, onClick, icon, label }) {
  return (
    <button onClick={onClick}
      className="flex flex-col items-center gap-1 py-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
      style={{ color: active ? C.teal : C.inkSoft }}>
      {icon}<span className="text-xs" style={{ fontWeight: active ? 600 : 400 }}>{label}</span>
    </button>
  );
}

// ============================================================
//  온보딩 / 튜토리얼
// ============================================================
const TOUR_STEPS = [
  {
    icon: <BookOpen size={24} />,
    title: '화면은 아래 세 개 탭으로 나뉘어요',
    body: '화면 맨 아래에 탭 세 개가 항상 붙어 있습니다.\n\n· 왼쪽 [다이어리] — 시간 블록, 할 일, 일지를 적는 곳입니다. 앱을 켜면 여기가 먼저 열려요.\n· 가운데 [타이머] — 2분·3분·5분 진료 타이머와 스톱워치가 있습니다.\n· 오른쪽 [통계] — 주간·월간 기록을 모아서 보여줍니다.\n\n다이어리 안에서는 위쪽 [일 / 주 / 월] 버튼으로 기간을 바꿉니다.',
  },
  {
    icon: <LayoutGrid size={24} />,
    title: '하루를 시간 블록으로 짭니다',
    body: '일론 머스크의 타임블로킹을 진료 일과에 맞춰 옮겼습니다. 왼쪽에 계획을 적으면, 오른쪽 "실제" 칸은 타이머 기록에서 자동으로 채워집니다.\n\n· 마이크 버튼을 누르면 말한 내용이 그대로 적히고, 이후 손으로 고칠 수 있습니다.\n· 끝낸 일은 왼쪽 체크박스를 누르면 취소선으로 표시됩니다.\n· [계획 불러오기]로 어제 계획을 가져오거나, 요일별 템플릿을 저장해 둘 수 있습니다.',
  },
  {
    icon: <TimerIcon size={24} />,
    title: '3분·5분 진료 타이머',
    body: '타이머 탭에서 3분·5분·10분 진료 타이머를 바로 켤 수 있습니다. 종료되면 소리·화면 깜빡임·진동으로 알려드리고, 실행 중에는 화면이 꺼지지 않습니다.',
  },
  {
    icon: <ListChecks size={24} />,
    title: '오늘의 할 일',
    body: '날짜별로 할 일을 적고 체크합니다. 진료 사이에 처리해야 할 짧은 일들을 놓치지 않도록 하루 단위로만 가볍게 관리합니다.',
  },
  {
    icon: <PenLine size={24} />,
    title: '일지와 태그',
    body: '하루를 마치며 짧게 남겨보세요. #외래 #당직 같은 태그를 붙이면 월간 화면에서 어떤 날이 많았는지 보입니다. 환자를 특정할 수 있는 정보는 적지 마세요.',
  },
  {
    icon: <ShieldAlert size={24} />,
    title: '기록은 이 브라우저에만 저장됩니다',
    body: '서버로 보내지 않기 때문에 진료 기록이 밖으로 나가지 않습니다. 대신 방문기록을 지우거나 기기를 바꾸면 그대로 사라져요.\n\n· 상단 [백업] 버튼에서 JSON 파일로 내보내 두세요.\n· 같은 화면에서 그 파일을 다시 불러오면 기록이 그대로 돌아옵니다.\n· 한동안 백업하지 않으면 앱을 열 때 알려드립니다. 주기는 백업 화면에서 바꿀 수 있어요.',
  },
  {
    icon: <Bell size={24} />,
    title: '홈 화면에 추가하면 앱처럼 쓸 수 있어요',
    body: 'iPhone: 사파리 하단 공유 버튼 → "홈 화면에 추가". 알림은 홈 화면 아이콘으로 실행했을 때만 동작합니다.\nAndroid: 크롬 메뉴 → "앱 설치".',
  },
];

function Onboarding({ onFinish }) {
  const [i, setI] = useState(0);
  const last = i === TOUR_STEPS.length - 1;
  const step = TOUR_STEPS[i];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(34,48,58,0.55)' }}>
      <div className="w-full max-w-sm rounded-xl p-6" style={{ background: C.paper }}>
        <div className="flex items-center justify-between mb-5">
          <div className="flex gap-1.5">
            {TOUR_STEPS.map((_, n) => (
              <span key={n} className="h-1.5 rounded-full"
                style={{ width: n === i ? 20 : 8, background: n === i ? C.teal : C.line, transition: 'width .2s' }} />
            ))}
          </div>
          <button onClick={() => onFinish(false)} className="text-xs" style={{ color: C.inkSoft }}>건너뛰기</button>
        </div>

        <div className="mb-3" style={{ color: C.teal }}>{step.icon}</div>
        <h2 className="text-lg font-semibold mb-2">{step.title}</h2>
        <p className="text-sm leading-relaxed mb-6 whitespace-pre-line" style={{ color: C.inkSoft }}>{step.body}</p>

        <div className="flex items-center gap-2">
          {i > 0 && (
            <button onClick={() => setI(i - 1)}
              className="px-4 py-2 rounded text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
              style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}>이전</button>
          )}
          <button onClick={() => (last ? onFinish(true) : setI(i + 1))}
            className="flex-1 px-4 py-2.5 rounded text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
            style={{ background: C.teal, color: '#fff' }}>
            {last ? '시작하기 · 다시 보지 않기' : '다음'}
          </button>
        </div>
        {last && (
          <p className="text-xs mt-3 text-center" style={{ color: C.inkSoft }}>
            이 안내는 다음부터 표시되지 않습니다. 상단 ? 버튼으로 언제든 다시 볼 수 있어요.
          </p>
        )}
      </div>
    </div>
  );
}

// ============================================================
//  다이어리
// ============================================================
function DiaryView({ diary, sessions, selectedDate, setSelectedDate, initialRange, onSaveDiary, templates, onSaveTemplates, notes, onSaveNotes }) {
  const [range, setRange] = useState(initialRange);
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold">다이어리</h1>
        <div className="flex rounded-md overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
          {[['day', '일'], ['week', '주'], ['month', '월']].map(([v, lbl]) => (
            <button key={v} onClick={() => setRange(v)}
              className="px-3 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
              style={{ background: range === v ? C.ink : 'transparent', color: range === v ? C.paper : C.inkSoft, fontFamily: MONO }}>{lbl}</button>
          ))}
        </div>
      </div>
      {range === 'day' && <DayDiary diary={diary} sessions={sessions} selectedDate={selectedDate} setSelectedDate={setSelectedDate}
        onSaveDiary={onSaveDiary} templates={templates} onSaveTemplates={onSaveTemplates}
        notes={notes} onSaveNotes={onSaveNotes} />}
      {range === 'week' && <WeekDiary diary={diary} sessions={sessions} selectedDate={selectedDate} setSelectedDate={setSelectedDate}
        notes={notes} onSaveNotes={onSaveNotes} onOpenDay={(d) => { setSelectedDate(d); setRange('day'); }} />}
      {range === 'month' && <MonthDiary diary={diary} sessions={sessions} selectedDate={selectedDate} setSelectedDate={setSelectedDate}
        notes={notes} onSaveNotes={onSaveNotes} onOpenDay={(d) => { setSelectedDate(d); setRange('day'); }} />}
    </div>
  );
}

const secOfDay = (sessions, k) => sessions.filter(s => s.date === k).reduce((a, s) => a + s.durationSec, 0);

function DayDiary({ diary, sessions, selectedDate, setSelectedDate, onSaveDiary, templates, onSaveTemplates, notes, onSaveNotes }) {
  const k = keyOf(selectedDate);
  const entry = normalizeEntry(diary[k]);
  const [draft, setDraft] = useState(entry.text);
  const [dirty, setDirty] = useState(false);
  const [tagInput, setTagInput] = useState('');
  useEffect(() => { setDraft(normalizeEntry(diary[k]).text); setDirty(false); setTagInput(''); }, [k]);

  const isToday = sameDay(selectedDate, new Date());
  const daySessions = useMemo(
    () => sessions.filter(s => s.date === k).sort((a, b) => a.endedAt - b.endedAt),
    [sessions, k]
  );

  const patch = (fields) => onSaveDiary({ ...diary, [k]: { ...normalizeEntry(diary[k]), ...fields } });
  const saveText = (text) => patch({ text });
  const setTags = (tags) => patch({ tags });
  const toggleTag = (t) => {
    const cur = normalizeEntry(diary[k]).tags;
    setTags(cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t]);
  };
  const addTagFromInput = () => {
    const t = tagInput.trim().replace(/^#/, '');
    if (!t) return;
    const cur = normalizeEntry(diary[k]).tags;
    if (!cur.includes(t)) setTags([...cur, t]);
    setTagInput('');
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => setSelectedDate(addDays(selectedDate, -1))} aria-label="이전 날"
          className="p-2 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ color: C.inkSoft }}><ChevronLeft size={18} /></button>
        <div className="text-center">
          <div className="text-lg font-semibold" style={{ fontFamily: MONO }}>
            {selectedDate.getFullYear()}.{pad(selectedDate.getMonth() + 1)}.{pad(selectedDate.getDate())}
            <span className="ml-2 text-sm" style={{ color: C.inkSoft }}>({WEEKDAYS[selectedDate.getDay()]})</span>
          </div>
          {!isToday && <button onClick={() => setSelectedDate(new Date())} className="text-xs underline mt-0.5" style={{ color: C.teal }}>오늘로</button>}
        </div>
        <button onClick={() => setSelectedDate(addDays(selectedDate, 1))} aria-label="다음 날"
          className="p-2 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ color: C.inkSoft }}><ChevronRight size={18} /></button>
      </div>

      <WeeklyGoalPeek
        note={normalizeNote(notes[weekKeyOf(selectedDate)])}
        onChange={(n) => onSaveNotes({ ...notes, [weekKeyOf(selectedDate)]: n })} />

      <TodoList todos={entry.todos} onChange={(todos) => patch({ todos })} />

      <TimeBlocks blocks={entry.blocks} onChange={(blocks) => patch({ blocks })}
        sessions={daySessions} isToday={isToday} selectedDate={selectedDate}
        diary={diary} templates={templates} onSaveTemplates={onSaveTemplates} />

      {/* 태그 */}
      <div className="mb-3">
        <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>태그</div>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {SUGGESTED_TAGS.map(t => {
            const on = entry.tags.includes(t);
            return (
              <button key={t} onClick={() => toggleTag(t)}
                className="text-xs px-2.5 py-1 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
                style={{ border: `1px solid ${on ? C.teal : C.line}`, background: on ? C.teal : 'transparent', color: on ? '#fff' : C.inkSoft, fontFamily: MONO }}>#{t}</button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {entry.tags.filter(t => !SUGGESTED_TAGS.includes(t)).map(t => (
            <span key={t} className="text-xs px-2.5 py-1 rounded-full flex items-center gap-1" style={{ background: C.teal, color: '#fff', fontFamily: MONO }}>
              #{t}
              <button onClick={() => toggleTag(t)} aria-label={`${t} 태그 제거`} className="opacity-80 hover:opacity-100"><X size={11} /></button>
            </span>
          ))}
          <input type="text" value={tagInput} onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTagFromInput(); } }}
            onBlur={addTagFromInput} placeholder="+ 태그 추가"
            className="text-xs px-2 py-1 rounded bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800 w-24"
            style={{ border: `1px dashed ${C.line}`, color: C.ink }} />
        </div>
      </div>

      {/* 일지 */}
      <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>일지</div>
      <div className="rounded-md p-4 mb-2" style={{ background: C.card, border: `1px solid ${C.line}` }}>
        <textarea value={draft}
          onChange={(e) => { setDraft(e.target.value); setDirty(true); }}
          onBlur={() => { if (dirty) { saveText(draft); setDirty(false); } }}
          placeholder="오늘 진료·업무·컨디션에 대해 남겨보세요."
          rows={7} className="w-full resize-y bg-transparent text-sm leading-relaxed focus:outline-none" style={{ color: C.ink }} />
        <div className="flex items-center justify-between mt-2 pt-2" style={{ borderTop: `1px solid ${C.line}` }}>
          <span className="text-xs" style={{ color: C.inkSoft }}>{draft.length}자 {dirty && '· 저장 안 됨'}</span>
          <button onClick={() => { saveText(draft); setDirty(false); }} disabled={!dirty}
            className="text-xs px-3 py-1.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800 disabled:opacity-40"
            style={{ background: C.ink, color: C.paper }}>저장</button>
        </div>
      </div>
      <p className="text-xs mb-5" style={{ color: C.inkSoft }}>환자 이름·차트번호 등 환자를 특정할 수 있는 내용은 적지 마세요.</p>

      <SessionList sessions={daySessions} />
    </div>
  );
}

// ---- 오늘의 할 일 -------------------------------------------
function TodoList({ todos, onChange, title = '할 일', placeholder = '할 일 추가', emptyText = '오늘 처리할 일을 적어보세요.' }) {
  const [text, setText] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const done = todos.filter(t => t.done).length;

  const add = () => {
    const v = text.trim();
    if (!v) return;
    onChange([...todos, { id: uid(), text: v, done: false }]);
    setText('');
  };
  const toggle = (id) => onChange(todos.map(t => (t.id === id ? { ...t, done: !t.done } : t)));
  const remove = (id) => onChange(todos.filter(t => t.id !== id));

  return (
    <div className="mb-5">
      <button onClick={() => setCollapsed(c => !c)} aria-expanded={!collapsed}
        className="w-full flex items-center gap-2 mb-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800">
        <span className="text-xs tracking-widest uppercase" style={{ fontFamily: MONO, color: C.inkSoft }}>{title}</span>
        {todos.length > 0 && (
          <span className="text-xs" style={{ fontFamily: MONO, color: done === todos.length ? C.teal : C.inkSoft }}>{done}/{todos.length}</span>
        )}
        <span className="flex-1" />
        {collapsed ? <ChevronDown size={15} style={{ color: C.inkSoft }} /> : <ChevronUp size={15} style={{ color: C.inkSoft }} />}
      </button>

      {!collapsed && (
        <div className="rounded-md p-3" style={{ background: C.card, border: `1px solid ${C.line}` }}>
          {todos.length === 0 && <div className="text-sm mb-2" style={{ color: C.inkSoft }}>{emptyText}</div>}
          {todos.map(t => (
            <div key={t.id} className="flex items-center gap-2.5 py-1.5">
              <button onClick={() => toggle(t.id)} aria-label={t.done ? '완료 취소' : '완료 표시'}
                className="w-5 h-5 rounded shrink-0 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
                style={{ border: `1.5px solid ${t.done ? C.teal : C.line}`, background: t.done ? C.teal : 'transparent' }}>
                {t.done && <Check size={13} color="#fff" />}
              </button>
              <span className="flex-1 text-sm" style={{ color: t.done ? C.inkSoft : C.ink, textDecoration: t.done ? 'line-through' : 'none' }}>{t.text}</span>
              <button onClick={() => remove(t.id)} aria-label="삭제"
                className="p-1 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ color: C.inkSoft }}>
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          <div className="flex items-center gap-2 mt-2 pt-2" style={{ borderTop: `1px solid ${C.line}` }}>
            <input type="text" value={text} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
              placeholder={placeholder}
              className="flex-1 bg-transparent text-sm px-1 py-1 focus:outline-none" style={{ color: C.ink }} />
            <button onClick={add} disabled={!text.trim()} aria-label="추가"
              className="p-1.5 rounded shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800 disabled:opacity-30"
              style={{ background: C.ink, color: C.paper }}><Plus size={14} /></button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- 일별 화면에 보이는 이번 주 목표 요약 -------------------
function WeeklyGoalPeek({ note, onChange }) {
  if (!note.goals || note.goals.length === 0) return null;
  const done = note.goals.filter(g => g.done).length;
  const toggle = (id) => onChange({ ...note, goals: note.goals.map(g => (g.id === id ? { ...g, done: !g.done } : g)) });

  return (
    <div className="rounded-md px-3 py-2.5 mb-5" style={{ background: 'rgba(46,125,110,0.07)', border: `1px solid ${C.line}` }}>
      <div className="flex items-center gap-2 mb-1.5">
        <span className="text-xs tracking-widest uppercase" style={{ fontFamily: MONO, color: C.teal }}>이번 주 목표</span>
        <span className="text-xs" style={{ fontFamily: MONO, color: C.inkSoft }}>{done}/{note.goals.length}</span>
      </div>
      <div className="space-y-1">
        {note.goals.map(g => (
          <button key={g.id} onClick={() => toggle(g.id)}
            className="w-full flex items-center gap-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800 rounded">
            <span className="w-4 h-4 rounded shrink-0 flex items-center justify-center"
              style={{ border: `1.5px solid ${g.done ? C.teal : C.line}`, background: g.done ? C.teal : 'transparent' }}>
              {g.done && <Check size={10} color="#fff" />}
            </span>
            <span className="text-xs" style={{ color: g.done ? C.inkSoft : C.ink, textDecoration: g.done ? 'line-through' : 'none' }}>
              {g.text}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---- 지난주 미완료 목표 이월 --------------------------------
function CarryOverCard({ pending, onCarry, onCarryAll, onDismiss }) {
  return (
    <div className="rounded-md p-3 mb-5" style={{ background: C.card, border: `1px solid ${C.amber}` }}>
      <div className="flex items-start gap-2 mb-2">
        <div className="flex-1 text-sm">
          지난주에 끝내지 못한 목표가 <strong>{pending.length}개</strong> 있어요.
          <div className="text-xs mt-0.5" style={{ color: C.inkSoft }}>이번 주로 가져올 항목만 선택하세요.</div>
        </div>
        <button onClick={onDismiss} aria-label="닫기" className="p-1 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ color: C.inkSoft }}>
          <X size={15} />
        </button>
      </div>
      <div className="space-y-1 mb-2">
        {pending.map(g => (
          <div key={g.id} className="flex items-center gap-2 py-1" style={{ borderTop: `1px solid ${C.line}` }}>
            <span className="flex-1 text-sm" style={{ color: C.ink }}>{g.text}</span>
            <button onClick={() => onCarry(g)}
              className="text-xs px-2.5 py-1 rounded shrink-0 flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
              style={{ border: `1px solid ${C.line}`, color: C.ink }}>
              <Plus size={11} /> 가져오기
            </button>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <button onClick={onCarryAll}
          className="text-xs px-3 py-1.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
          style={{ background: C.amber, color: '#fff' }}>모두 가져오기</button>
        <button onClick={onDismiss}
          className="text-xs px-3 py-1.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
          style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}>이번 주는 넘어가기</button>
      </div>
    </div>
  );
}

// ---- 주간 / 월간 목표 · 메모 --------------------------------
function PeriodNotes({ note, onChange, goalTitle, goalPlaceholder, goalEmpty, memoTitle, memoPlaceholder }) {
  const [draft, setDraft] = useState(note.text);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { setDraft(note.text); setDirty(false); }, [note.text]);

  return (
    <div className="mb-5">
      <TodoList todos={note.goals} onChange={(goals) => onChange({ ...note, goals })}
        title={goalTitle} placeholder={goalPlaceholder} emptyText={goalEmpty} />

      <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>{memoTitle}</div>
      <div className="rounded-md p-4" style={{ background: C.card, border: `1px solid ${C.line}` }}>
        <textarea value={draft}
          onChange={(e) => { setDraft(e.target.value); setDirty(true); }}
          onBlur={() => { if (dirty) { onChange({ ...note, text: draft }); setDirty(false); } }}
          placeholder={memoPlaceholder}
          rows={4} className="w-full resize-y bg-transparent text-sm leading-relaxed focus:outline-none" style={{ color: C.ink }} />
        <div className="flex items-center justify-between mt-2 pt-2" style={{ borderTop: `1px solid ${C.line}` }}>
          <span className="text-xs" style={{ color: C.inkSoft }}>{draft.length}자 {dirty && '· 저장 안 됨'}</span>
          <button onClick={() => { onChange({ ...note, text: draft }); setDirty(false); }} disabled={!dirty}
            className="text-xs px-3 py-1.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800 disabled:opacity-40"
            style={{ background: C.ink, color: C.paper }}>저장</button>
        </div>
      </div>
    </div>
  );
}

// ---- 시간 블록 (계획 vs 실제) -------------------------------
const GRAN_OPTIONS = [60, 30, 15];

function TimeBlocks({ blocks, onChange, sessions, isToday, selectedDate, diary, templates, onSaveTemplates }) {
  const [gran, setGran] = useState(30);
  const [startH, setStartH] = useState(8);
  const [endH, setEndH] = useState(19);
  const [collapsed, setCollapsed] = useState(false);
  const [micRow, setMicRow] = useState(null);
  const [toast, setToast] = useState(null);
  const [menu, setMenu] = useState(false);
  const recogRef = useRef(null);

  const speechSupported = typeof window !== 'undefined' &&
    !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const weekday = selectedDate.getDay();

  const say = (text) => { setToast(text); setTimeout(() => setToast(null), 2200); };

  // 타이머 세션이 각 블록에서 실제로 차지한 분을 계산합니다.
  const actualByMin = useMemo(() => {
    const map = new Map();
    sessions.forEach(s => {
      const end = new Date(s.endedAt);
      const endMin = end.getHours() * 60 + end.getMinutes() + end.getSeconds() / 60;
      const startMin = endMin - s.durationSec / 60;
      for (let b = 0; b < 24 * 60; b += gran) {
        const overlap = Math.min(endMin, b + gran) - Math.max(startMin, b);
        if (overlap > 0.5) {
          const cur = map.get(b) || { min: 0, types: new Set() };
          cur.min += overlap; cur.types.add(s.type);
          map.set(b, cur);
        }
      }
    });
    return map;
  }, [sessions, gran]);

  const slots = useMemo(() => {
    const out = [];
    for (let m = startH * 60; m < endH * 60; m += gran) out.push(m);
    return out;
  }, [startH, endH, gran]);

  const label = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

  const setText = (lbl, text) => {
    const next = { ...blocks };
    const cur = normalizeBlock(blocks[lbl]);
    if (text.trim()) next[lbl] = { ...cur, text };
    else delete next[lbl];
    onChange(next);
  };
  const toggleDone = (lbl) => {
    const cur = normalizeBlock(blocks[lbl]);
    if (!cur.text) return;
    onChange({ ...blocks, [lbl]: { ...cur, done: !cur.done } });
  };

  // ---- 음성 입력 ----
  const stopMic = useCallback(() => {
    try { recogRef.current && recogRef.current.stop(); } catch (e) {}
    recogRef.current = null;
    setMicRow(null);
  }, []);

  const startMic = (lbl) => {
    if (!speechSupported) { say('이 브라우저는 음성 입력을 지원하지 않아요.'); return; }
    if (micRow === lbl) { stopMic(); return; }
    stopMic();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const r = new SR();
    r.lang = 'ko-KR'; r.interimResults = false; r.continuous = false; r.maxAlternatives = 1;
    r.onresult = (e) => {
      const said = Array.from(e.results).map(x => x[0].transcript).join(' ').trim();
      if (!said) return;
      const cur = normalizeBlock(blocks[lbl]).text;
      setText(lbl, cur ? `${cur} ${said}` : said);
    };
    r.onerror = (e) => {
      setMicRow(null);
      if (e && e.error === 'not-allowed') say('마이크 권한이 필요합니다.');
      else say('음성을 인식하지 못했어요.');
    };
    r.onend = () => setMicRow(null);
    recogRef.current = r;
    setMicRow(lbl);
    try { r.start(); } catch (e) { setMicRow(null); }
  };

  useEffect(() => () => { try { recogRef.current && recogRef.current.abort(); } catch (e) {} }, []);

  // ---- 계획 불러오기 / 템플릿 ----
  const copyFrom = (srcBlocks, msg) => {
    const src = srcBlocks || {};
    if (Object.keys(src).length === 0) { say('가져올 계획이 없어요.'); return; }
    const next = { ...blocks };
    Object.entries(src).forEach(([t, v]) => {
      const b = normalizeBlock(v);
      if (b.text && !normalizeBlock(next[t]).text) next[t] = { text: b.text, done: false };
    });
    onChange(next);
    setMenu(false);
    say(msg);
  };

  const copyYesterday = () => {
    const prev = normalizeEntry(diary[keyOf(addDays(selectedDate, -1))]).blocks;
    copyFrom(prev, '어제 계획을 가져왔어요. (빈 칸에만 채웁니다)');
  };
  const loadTemplate = () => copyFrom(templates[weekday], `${WEEKDAYS[weekday]}요일 템플릿을 불러왔어요.`);
  const saveTemplate = () => {
    const clean = {};
    Object.entries(blocks).forEach(([t, v]) => {
      const b = normalizeBlock(v);
      if (b.text) clean[t] = { text: b.text, done: false };
    });
    if (Object.keys(clean).length === 0) { say('저장할 계획이 없어요.'); return; }
    onSaveTemplates({ ...templates, [weekday]: clean });
    setMenu(false);
    say(`${WEEKDAYS[weekday]}요일 템플릿으로 저장했어요.`);
  };

  const plannedCount = Object.values(blocks).filter(v => normalizeBlock(v).text).length;
  const doneCount = Object.values(blocks).filter(v => normalizeBlock(v).done).length;
  const hasTemplate = templates[weekday] && Object.keys(templates[weekday]).length > 0;

  return (
    <div className="mb-5">
      <button onClick={() => setCollapsed(c => !c)} aria-expanded={!collapsed}
        className="w-full flex items-center gap-2 mb-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800">
        <span className="text-xs tracking-widest uppercase" style={{ fontFamily: MONO, color: C.inkSoft }}>시간 블록</span>
        {plannedCount > 0 && (
          <span className="text-xs" style={{ fontFamily: MONO, color: doneCount === plannedCount ? C.teal : C.inkSoft }}>
            {doneCount}/{plannedCount}
          </span>
        )}
        <span className="flex-1" />
        {collapsed ? <ChevronDown size={15} style={{ color: C.inkSoft }} /> : <ChevronUp size={15} style={{ color: C.inkSoft }} />}
      </button>

      {!collapsed && (
        <div className="rounded-md overflow-hidden relative" style={{ background: C.card, border: `1px solid ${C.line}` }}>
          {/* 설정 줄 */}
          <div className="flex items-center gap-2 px-3 py-2 flex-wrap" style={{ borderBottom: `1px solid ${C.line}` }}>
            <span className="text-xs" style={{ color: C.inkSoft }}>단위</span>
            {GRAN_OPTIONS.map(g => (
              <button key={g} onClick={() => setGran(g)}
                className="text-xs px-2 py-0.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
                style={{ border: `1px solid ${gran === g ? C.teal : C.line}`, background: gran === g ? C.teal : 'transparent', color: gran === g ? '#fff' : C.inkSoft, fontFamily: MONO }}>
                {g}분
              </button>
            ))}
            <span className="flex-1" />
            <div className="relative">
              <button onClick={() => setMenu(v => !v)} aria-expanded={menu}
                className="text-xs px-2.5 py-1 rounded flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
                style={{ border: `1px solid ${C.line}`, color: C.ink }}>
                계획 불러오기 <ChevronDown size={12} />
              </button>
              {menu && (
                <div className="absolute right-0 mt-1 z-20 rounded-md overflow-hidden w-56 shadow-lg"
                  style={{ background: C.paper, border: `1px solid ${C.line}` }}>
                  <button onClick={copyYesterday}
                    className="w-full text-left px-3 py-2.5 text-sm flex items-center gap-2 hover:opacity-80 focus:outline-none">
                    <CopyPlus size={14} style={{ color: C.inkSoft }} /> 어제 계획 가져오기
                  </button>
                  <button onClick={loadTemplate} disabled={!hasTemplate}
                    className="w-full text-left px-3 py-2.5 text-sm flex items-center gap-2 hover:opacity-80 focus:outline-none disabled:opacity-40"
                    style={{ borderTop: `1px solid ${C.line}` }}>
                    <LayoutGrid size={14} style={{ color: C.inkSoft }} />
                    {WEEKDAYS[weekday]}요일 템플릿 불러오기
                  </button>
                  <button onClick={saveTemplate}
                    className="w-full text-left px-3 py-2.5 text-sm flex items-center gap-2 hover:opacity-80 focus:outline-none"
                    style={{ borderTop: `1px solid ${C.line}` }}>
                    <BookmarkPlus size={14} style={{ color: C.inkSoft }} />
                    지금 계획을 {WEEKDAYS[weekday]}요일 템플릿으로 저장
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 시간 범위 */}
          <div className="flex items-center gap-2 px-3 py-1.5" style={{ borderBottom: `1px solid ${C.line}` }}>
            <button onClick={() => setStartH(h => Math.max(0, h - 2))}
              className="text-xs px-2 py-0.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
              style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}>← 이른 시간</button>
            <span className="flex-1" />
            <button onClick={() => setEndH(h => Math.min(24, h + 2))}
              className="text-xs px-2 py-0.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
              style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}>늦은 시간 →</button>
          </div>

          {/* 헤더 */}
          <div className="flex items-center gap-2 px-3 py-1.5 text-xs"
            style={{ borderBottom: `1px solid ${C.line}`, color: C.inkSoft, fontFamily: MONO }}>
            <span className="w-11 shrink-0">시각</span>
            <span className="w-5 shrink-0" />
            <span className="flex-1">계획</span>
            <span className="w-7 shrink-0" />
            <span className="w-16 text-right shrink-0">실제</span>
          </div>

          {/* 슬롯 */}
          <div>
            {slots.map(m => (
              <BlockRow key={m} lbl={label(m)} block={normalizeBlock(blocks[label(m)])}
                onCommit={(text) => setText(label(m), text)}
                onToggleDone={() => toggleDone(label(m))}
                onMic={() => startMic(label(m))}
                listening={micRow === label(m)}
                speechSupported={speechSupported}
                act={actualByMin.get(m)} gran={gran}
                isNow={isToday && nowMin >= m && nowMin < m + gran}
                isHourStart={m % 60 === 0} />
            ))}
          </div>

          <div className="px-3 py-2 text-xs" style={{ borderTop: `1px solid ${C.line}`, color: C.inkSoft }}>
            왼쪽에 계획을 적으면 오른쪽 실제 시간이 타이머 기록에서 자동으로 채워집니다.
            {speechSupported && ' 마이크 버튼으로 말해서 적을 수도 있어요.'}
          </div>

          {toast && (
            <div className="absolute left-3 right-3 bottom-3 rounded px-3 py-2 text-xs text-center"
              style={{ background: C.ink, color: C.paper }}>{toast}</div>
          )}
        </div>
      )}
    </div>
  );
}

function BlockRow({ lbl, block, onCommit, onToggleDone, onMic, listening, speechSupported, act, gran, isNow, isHourStart }) {
  const [draft, setDraft] = useState(block.text);
  useEffect(() => { setDraft(block.text); }, [block.text, lbl]);

  const fill = act ? Math.min(1, act.min / gran) : 0;
  const actColor = act ? (act.types.has('consult') ? C.clay : C.teal) : C.line;

  return (
    <div className="flex items-center gap-2 px-3 py-1"
      style={{ borderTop: isHourStart ? `1px solid ${C.line}` : 'none', background: isNow ? 'rgba(46,125,110,0.07)' : 'transparent' }}>
      <span className="w-11 shrink-0 text-xs"
        style={{ fontFamily: MONO, color: isHourStart ? C.ink : C.inkSoft, fontWeight: isHourStart ? 600 : 400 }}>{lbl}</span>

      {/* 완료 체크박스 */}
      <button onClick={onToggleDone} disabled={!block.text}
        aria-label={block.done ? '완료 취소' : '완료 표시'} aria-pressed={block.done}
        className="w-5 h-5 rounded shrink-0 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800 disabled:opacity-30"
        style={{ border: `1.5px solid ${block.done ? C.teal : C.line}`, background: block.done ? C.teal : 'transparent' }}>
        {block.done && <Check size={12} color="#fff" />}
      </button>

      <input type="text" value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (draft !== block.text) onCommit(draft); }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
        placeholder={isNow ? '지금 무엇을 하시나요?' : ''}
        className="flex-1 min-w-0 bg-transparent text-sm py-1 rounded px-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-gray-400"
        style={{ color: block.done ? C.inkSoft : C.ink, textDecoration: block.done ? 'line-through' : 'none' }} />

      {/* 음성 입력 */}
      {speechSupported && (
        <button onClick={onMic} aria-label={listening ? '음성 입력 중지' : '음성으로 입력'}
          className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
          style={{ background: listening ? C.clay : 'transparent', border: `1px solid ${listening ? C.clay : C.line}`, color: listening ? '#fff' : C.inkSoft }}>
          {listening ? <StopIcon size={11} fill="#fff" /> : <Mic size={13} />}
        </button>
      )}

      <span className="w-16 shrink-0 flex items-center justify-end gap-1.5">
        <span className="w-6 h-1.5 rounded-full overflow-hidden" style={{ background: C.line }}>
          <span className="block h-full rounded-full" style={{ width: `${fill * 100}%`, background: actColor }} />
        </span>
        <span className="text-xs w-8 text-right" style={{ fontFamily: MONO, color: act ? C.ink : C.line }}>
          {act ? `${Math.round(act.min)}분` : '—'}
        </span>
      </span>
    </div>
  );
}

// ---- 세션 목록: 요약 보기 + 접기 ----------------------------
function SessionList({ sessions }) {
  const [expanded, setExpanded] = useState(false);   // 전체 목록 펼치기
  const [openType, setOpenType] = useState(null);    // 유형별 그룹 펼치기

  const totalSec = sessions.reduce((a, s) => a + s.durationSec, 0);
  const COLLAPSE_THRESHOLD = 5;
  const isLong = sessions.length > COLLAPSE_THRESHOLD;

  const groups = useMemo(() => {
    const g = {};
    sessions.forEach(s => {
      const t = s.type in SESSION_TYPES ? s.type : 'stopwatch';
      if (!g[t]) g[t] = { count: 0, sec: 0, items: [] };
      g[t].count += 1; g[t].sec += s.durationSec; g[t].items.push(s);
    });
    return Object.entries(g).sort((a, b) => b[1].sec - a[1].sec);
  }, [sessions]);

  if (sessions.length === 0) {
    return (
      <div>
        <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>기록된 시간</div>
        <div className="rounded-md p-4 text-sm text-center" style={{ border: `1px dashed ${C.line}`, color: C.inkSoft }}>
          이 날 기록된 타이머 세션이 없어요.
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs tracking-widest uppercase" style={{ fontFamily: MONO, color: C.inkSoft }}>기록된 시간</span>
        <span className="text-xs" style={{ fontFamily: MONO, color: C.inkSoft }}>합계 {fmtDuration(totalSec)} · {sessions.length}건</span>
      </div>

      {/* 요약 보기 (기본) */}
      {(!expanded && isLong) ? (
        <div>
          {groups.map(([type, g]) => {
            const t = SESSION_TYPES[type];
            const open = openType === type;
            return (
              <div key={type} className="rounded-md mb-2 overflow-hidden" style={{ background: C.card, border: `1px solid ${C.line}` }}>
                <button onClick={() => setOpenType(open ? null : type)}
                  aria-expanded={open}
                  className="w-full flex items-center gap-3 p-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: t.color }} />
                  <span className="text-sm font-medium flex-1">{t.label}</span>
                  <span className="text-xs" style={{ color: C.inkSoft, fontFamily: MONO }}>{g.count}건 · {fmtDuration(g.sec)}</span>
                  <ChevronDown size={16} style={{ color: C.inkSoft, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .18s' }} />
                </button>
                {open && (
                  <div className="px-3 pb-2">
                    {g.items.map(s => <SessionRow key={s.id} s={s} />)}
                  </div>
                )}
              </div>
            );
          })}
          <button onClick={() => setExpanded(true)}
            className="w-full text-xs py-2 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
            style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}>
            전체 {sessions.length}건 시간순으로 보기
          </button>
        </div>
      ) : (
        <div>
          {sessions.map(s => <SessionRow key={s.id} s={s} />)}
          {isLong && (
            <button onClick={() => setExpanded(false)}
              className="w-full text-xs py-2 mt-2 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
              style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}>요약 보기로 접기</button>
          )}
        </div>
      )}
    </div>
  );
}

function SessionRow({ s }) {
  const t = SESSION_TYPES[s.type] || SESSION_TYPES.stopwatch;
  const time = new Date(s.endedAt);
  return (
    <div className="flex items-center gap-3 py-2" style={{ borderBottom: `1px solid ${C.line}` }}>
      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: t.color }} />
      <span className="w-14 text-xs shrink-0" style={{ fontFamily: MONO, color: C.inkSoft }}>{pad(time.getHours())}:{pad(time.getMinutes())}</span>
      <span className="text-sm flex-1 truncate">{s.label || t.label}</span>
      <span className="text-sm shrink-0" style={{ fontFamily: MONO }}>{fmtClock(s.durationSec)}</span>
    </div>
  );
}

function TagChips({ tags }) {
  if (!tags || tags.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1 mb-1">
      {tags.map(t => (
        <span key={t} className="px-1.5 py-0.5 rounded" style={{ background: 'rgba(46,125,110,0.12)', color: C.teal, fontFamily: MONO, fontSize: 10 }}>#{t}</span>
      ))}
    </div>
  );
}

function WeekDiary({ diary, sessions, selectedDate, setSelectedDate, onOpenDay, notes, onSaveNotes }) {
  const start = startOfWeek(selectedDate);
  const wKey = weekKeyOf(selectedDate);
  const wNote = normalizeNote(notes[wKey]);

  // 지난주 미완료 목표 이월 — 자동으로 옮기지 않고, 선택할 수 있게 제안만 합니다.
  const prevNote = normalizeNote(notes[weekKeyOf(addDays(startOfWeek(selectedDate), -7))]);
  const notPastWeek = startOfWeek(selectedDate).getTime() >= startOfWeek(new Date()).getTime();
  const pending = prevNote.goals.filter(g => !g.done && !wNote.goals.some(x => x.text === g.text));
  const showCarry = notPastWeek && !wNote.carryDismissed && pending.length > 0;

  const saveWeek = (n) => onSaveNotes({ ...notes, [wKey]: n });
  const carryOne = (g) => saveWeek({ ...wNote, goals: [...wNote.goals, { id: uid(), text: g.text, done: false }] });
  const carryAll = () => saveWeek({
    ...wNote,
    goals: [...wNote.goals, ...pending.map(g => ({ id: uid(), text: g.text, done: false }))],
    carryDismissed: true,
  });
  const dismissCarry = () => saveWeek({ ...wNote, carryDismissed: true });
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const weekTotal = days.reduce((a, d) => a + secOfDay(sessions, keyOf(d)), 0);
  const maxSec = Math.max(1, ...days.map(d => secOfDay(sessions, keyOf(d))));

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => setSelectedDate(addDays(start, -7))} aria-label="이전 주" className="p-2 rounded" style={{ color: C.inkSoft }}><ChevronLeft size={18} /></button>
        <div className="text-center text-sm" style={{ fontFamily: MONO }}>
          {pad(start.getMonth() + 1)}.{pad(start.getDate())} – {pad(days[6].getMonth() + 1)}.{pad(days[6].getDate())}
          <div className="text-xs mt-0.5" style={{ color: C.inkSoft }}>주간 합계 {fmtDuration(weekTotal)}</div>
        </div>
        <button onClick={() => setSelectedDate(addDays(start, 7))} aria-label="다음 주" className="p-2 rounded" style={{ color: C.inkSoft }}><ChevronRight size={18} /></button>
      </div>

      {showCarry && (
        <CarryOverCard pending={pending} onCarry={carryOne} onCarryAll={carryAll} onDismiss={dismissCarry} />
      )}

      <PeriodNotes note={wNote} onChange={saveWeek}
        goalTitle="이번 주 목표" goalPlaceholder="주간 목표 추가"
        goalEmpty="이번 주에 이루고 싶은 것을 적어보세요."
        memoTitle="주간 메모" memoPlaceholder="이번 주에 대해 남기고 싶은 내용을 적어보세요." />

      <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>날짜별 기록</div>
      <div className="space-y-2">
        {days.map(d => {
          const k = keyOf(d), sec = secOfDay(sessions, k), e = normalizeEntry(diary[k]);
          const isToday = sameDay(d, new Date());
          return (
            <button key={k} onClick={() => onOpenDay(d)}
              className="w-full text-left rounded-md p-3 flex gap-3 items-start focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800 hover:opacity-90"
              style={{ background: C.card, border: `1px solid ${isToday ? C.teal : C.line}` }}>
              <div className="w-10 shrink-0 text-center">
                <div className="text-xs" style={{ color: C.inkSoft }}>{WEEKDAYS[d.getDay()]}</div>
                <div className="text-lg font-semibold" style={{ fontFamily: MONO }}>{d.getDate()}</div>
              </div>
              <div className="flex-1 min-w-0">
                <div className="h-1.5 rounded-full mb-1.5" style={{ background: C.line }}>
                  <div className="h-full rounded-full" style={{ width: `${(sec / maxSec) * 100}%`, background: C.teal }} />
                </div>
                <TagChips tags={e.tags} />
                <div className="text-xs mb-1 flex gap-2" style={{ color: C.inkSoft, fontFamily: MONO }}>
                  <span>{sec > 0 ? fmtDuration(sec) : '기록 없음'}</span>
                  {e.todos.length > 0 && <span>할 일 {e.todos.filter(t => t.done).length}/{e.todos.length}</span>}
                </div>
                <div className="text-sm truncate" style={{ color: e.text ? C.ink : C.inkSoft }}>{e.text ? e.text.split('\n')[0] : '작성된 일지 없음'}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MonthDiary({ diary, sessions, selectedDate, setSelectedDate, onOpenDay, notes, onSaveNotes }) {
  const y = selectedDate.getFullYear(), m = selectedDate.getMonth();
  const mKey = monthKeyOf(selectedDate);
  const mNote = normalizeNote(notes[mKey]);
  const lead = new Date(y, m, 1).getDay(); // 일요일 시작
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => new Date(y, m, i + 1))];
  const real = cells.filter(Boolean);
  const monthTotal = real.reduce((a, d) => a + secOfDay(sessions, keyOf(d)), 0);
  const maxSec = Math.max(1, ...real.map(d => secOfDay(sessions, keyOf(d))));

  const tagCounts = useMemo(() => {
    const counts = {};
    real.forEach(d => normalizeEntry(diary[keyOf(d)]).tags.forEach(t => { counts[t] = (counts[t] || 0) + 1; }));
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [diary, y, m]);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => setSelectedDate(new Date(y, m - 1, 1))} aria-label="이전 달" className="p-2 rounded" style={{ color: C.inkSoft }}><ChevronLeft size={18} /></button>
        <div className="text-center text-sm" style={{ fontFamily: MONO }}>
          {y}.{pad(m + 1)}<div className="text-xs mt-0.5" style={{ color: C.inkSoft }}>월간 합계 {fmtDuration(monthTotal)}</div>
        </div>
        <button onClick={() => setSelectedDate(new Date(y, m + 1, 1))} aria-label="다음 달" className="p-2 rounded" style={{ color: C.inkSoft }}><ChevronRight size={18} /></button>
      </div>

      <PeriodNotes note={mNote} onChange={(n) => onSaveNotes({ ...notes, [mKey]: n })}
        goalTitle="이번 달 목표" goalPlaceholder="월간 목표 추가"
        goalEmpty="이번 달에 이루고 싶은 것을 적어보세요."
        memoTitle="월간 메모" memoPlaceholder="이번 달에 대해 남기고 싶은 내용을 적어보세요." />

      <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>달력</div>
      <div className="grid grid-cols-7 gap-1 mb-1">
        {['일', '월', '화', '수', '목', '금', '토'].map((w, i) => (
          <div key={w} className="text-center text-xs" style={{ color: i === 0 ? C.clay : C.inkSoft }}>{w}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const k = keyOf(d), sec = secOfDay(sessions, k), e = normalizeEntry(diary[k]);
          const hasDiary = !!e.text || e.tags.length > 0 || e.todos.length > 0 || Object.keys(e.blocks).length > 0;
          const isToday = sameDay(d, new Date());
          const intensity = sec > 0 ? 0.2 + 0.8 * (sec / maxSec) : 0;
          return (
            <button key={k} onClick={() => onOpenDay(d)}
              className="aspect-square rounded-md flex items-center justify-center relative focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800 hover:opacity-90"
              style={{ background: sec > 0 ? `rgba(46,125,110,${intensity})` : C.card, border: `1px solid ${isToday ? C.teal : C.line}` }}>
              <span className="text-sm" style={{ fontFamily: MONO, color: intensity > 0.55 ? C.paper : C.ink }}>{d.getDate()}</span>
              {hasDiary && <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full" style={{ background: intensity > 0.55 ? C.paper : C.clay }} />}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-4 mt-3 text-xs" style={{ color: C.inkSoft }}>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded" style={{ background: 'rgba(46,125,110,0.7)' }} /> 기록 시간</span>
        <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full" style={{ background: C.clay }} /> 일지 작성</span>
      </div>

      {tagCounts.length > 0 && (
        <div className="mt-5">
          <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>이 달의 태그</div>
          <div className="flex flex-wrap gap-1.5">
            {tagCounts.map(([t, n]) => (
              <span key={t} className="text-xs px-2.5 py-1 rounded-full" style={{ background: 'rgba(46,125,110,0.12)', color: C.teal, fontFamily: MONO }}>
                #{t} <span style={{ color: C.inkSoft }}>{n}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
//  타이머
// ============================================================
const PRESETS = {
  consult: [
    { label: '2분 진료', sec: 120 }, { label: '3분 진료', sec: 180 },
    { label: '5분 진료', sec: 300 }, { label: '10분 진료', sec: 600 },
  ],
  focus: [{ label: '15분 집중', sec: 900 }, { label: '25분 집중', sec: 1500 }, { label: '45분 집중', sec: 2700 }],
};

function TimerView({ onRecord, todaySessions, notifPerm }) {
  const [mode, setMode] = useState('countdown');
  const [targetSec, setTargetSec] = useState(180);
  const [presetLabel, setPresetLabel] = useState('3분 진료');
  const [presetType, setPresetType] = useState('consult');
  const [customLabel, setCustomLabel] = useState('');
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [flashing, setFlashing] = useState(false);
  const startRef = useRef(null), baseRef = useRef(0), firedRef = useRef(false);
  const wakeRef = useRef(null);

  // 화면 꺼짐 방지 — 진료 중 화면을 못 볼 때도 타이머가 살아있도록
  useEffect(() => {
    let cancelled = false;
    const acquire = async () => {
      try {
        if (running && 'wakeLock' in navigator && !wakeRef.current) {
          const s = await navigator.wakeLock.request('screen');
          if (cancelled) { s.release(); return; }
          wakeRef.current = s;
          s.addEventListener('release', () => { wakeRef.current = null; });
        }
      } catch (e) { /* 미지원 또는 거부 */ }
    };
    if (running) acquire();
    else if (wakeRef.current) { try { wakeRef.current.release(); } catch (e) {} wakeRef.current = null; }
    return () => { cancelled = true; };
  }, [running]);

  const fireAlert = useCallback(() => {
    beep(3);
    vibrate();
    setFlashing(true);
    notify('시간이 끝났어요', `${presetLabel} 타이머가 종료되었습니다.`);
  }, [presetLabel]);

  // 경과 시간은 실제 시각(Date.now) 기준이라 탭이 백그라운드여도 어긋나지 않습니다.
  const tick = useCallback(() => {
    const e = baseRef.current + (Date.now() - startRef.current) / 1000;
    setElapsed(e);
    if (mode === 'countdown' && !firedRef.current && e >= targetSec) {
      firedRef.current = true;
      fireAlert();
    }
  }, [mode, targetSec, fireAlert]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [running, tick]);

  // 다른 앱에 갔다가 돌아왔을 때 즉시 보정
  useEffect(() => {
    const onVis = () => { if (running && document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [running, tick]);

  const remaining = Math.max(0, targetSec - elapsed);
  const isOvertime = mode === 'countdown' && elapsed > targetSec;

  const start = () => {
    startRef.current = Date.now();
    firedRef.current = mode === 'countdown' ? elapsed >= targetSec : false;
    setRunning(true);
  };
  const pause = () => { baseRef.current = elapsed; setRunning(false); };
  const reset = () => { setRunning(false); baseRef.current = 0; firedRef.current = false; setElapsed(0); setFlashing(false); };
  const stopAndSave = () => {
    const dur = Math.round(elapsed);
    if (dur >= 1) {
      onRecord({
        id: uid(),
        date: keyOf(new Date()),
        type: mode === 'stopwatch' ? 'stopwatch' : presetType,
        label: customLabel.trim() || presetLabel,
        durationSec: dur, endedAt: Date.now(),
      });
    }
    reset();
  };
  const applyPreset = (p, type) => { setMode('countdown'); setTargetSec(p.sec); setPresetLabel(p.label); setPresetType(type); reset(); };
  const applyStopwatch = () => { setMode('stopwatch'); setPresetLabel('스톱워치'); setPresetType('stopwatch'); reset(); };

  const dialColor = mode === 'stopwatch' ? C.inkSoft : (presetType === 'consult' ? C.clay : C.teal);
  const progress = mode === 'countdown' ? Math.min(1, elapsed / targetSec) : (elapsed % 60) / 60;

  return (
    <div>
      {flashing && <div className="ml-flash fixed inset-0 pointer-events-none z-40" style={{ background: C.clay }} aria-hidden="true" />}
      {flashing && (
        <div className="fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-4">
          <button onClick={() => setFlashing(false)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            style={{ background: C.ink, color: C.paper }}>
            시간이 끝났어요 — 알림 끄기 <X size={14} />
          </button>
        </div>
      )}

      <h1 className="text-2xl font-semibold mb-4">타이머</h1>

      <div className="rounded-md p-6 mb-5 flex flex-col items-center" style={{ background: C.card, border: `1px solid ${C.line}` }}>
        <Dial progress={progress} color={isOvertime ? C.clay : dialColor}>
          <div className="text-4xl sm:text-5xl font-semibold tabular-nums" style={{ fontFamily: MONO, color: isOvertime ? C.clay : C.ink }}>
            {mode === 'countdown' ? fmtClock(isOvertime ? elapsed - targetSec : remaining) : fmtClock(elapsed)}
          </div>
          <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
            {mode === 'stopwatch' ? '스톱워치' : (isOvertime ? '초과 시간' : presetLabel)}
          </div>
        </Dial>

        <div className="flex items-center gap-3 mt-6">
          {!running ? (
            <button onClick={start} className="flex items-center gap-1.5 px-5 py-2.5 rounded-full text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ background: C.teal, color: '#fff' }}>
              <Play size={16} /> {elapsed > 0 ? '재개' : '시작'}
            </button>
          ) : (
            <button onClick={pause} className="flex items-center gap-1.5 px-5 py-2.5 rounded-full text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ background: C.amber, color: '#fff' }}>
              <Pause size={16} /> 일시정지
            </button>
          )}
          <button onClick={stopAndSave} disabled={elapsed < 1}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800 disabled:opacity-40"
            style={{ background: C.ink, color: C.paper }}><Square size={14} /> 종료·기록</button>
          <button onClick={reset} aria-label="초기화" className="p-2.5 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}>
            <RotateCcw size={16} />
          </button>
        </div>
        <p className="text-xs mt-4 text-center" style={{ color: C.inkSoft }}>
          종료 시 소리 · 화면 깜빡임 · 진동{notifPerm === 'granted' ? ' · 알림' : ''}으로 알려드려요.
          {running && ' 실행 중에는 화면이 꺼지지 않습니다.'}
        </p>
      </div>

      <input type="text" value={customLabel} onChange={(e) => setCustomLabel(e.target.value)}
        placeholder="이 세션 이름 (선택) — 비우면 프리셋 이름으로 저장"
        className="w-full rounded px-3 py-2 text-sm mb-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
        style={{ background: C.card, border: `1px solid ${C.line}`, color: C.ink }} />

      <PresetRow title="진료 타이머" color={C.clay} presets={PRESETS.consult} onPick={(p) => applyPreset(p, 'consult')} activeLabel={presetLabel} />
      <PresetRow title="집중 타이머" color={C.teal} presets={PRESETS.focus} onPick={(p) => applyPreset(p, 'focus')} activeLabel={presetLabel} />

      <div className="mb-5">
        <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>스톱워치</div>
        <button onClick={applyStopwatch} className="px-4 py-2 rounded text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
          style={{ border: `1px solid ${mode === 'stopwatch' ? C.ink : C.line}`, background: mode === 'stopwatch' ? C.ink : 'transparent', color: mode === 'stopwatch' ? C.paper : C.inkSoft }}>
          시간 제한 없이 측정
        </button>
      </div>

      <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>오늘 기록</div>
      <div className="text-sm" style={{ color: C.inkSoft }}>
        {todaySessions.length === 0 ? '아직 기록이 없어요.' :
          `${todaySessions.length}건 · 합계 ${fmtDuration(todaySessions.reduce((a, s) => a + s.durationSec, 0))} (다이어리에서 자세히 볼 수 있어요)`}
      </div>
    </div>
  );
}

function PresetRow({ title, color, presets, onPick, activeLabel }) {
  return (
    <div className="mb-5">
      <div className="text-xs tracking-widest uppercase mb-2 flex items-center gap-1.5" style={{ fontFamily: MONO, color: C.inkSoft }}>
        <span className="w-2 h-2 rounded-full" style={{ background: color }} /> {title}
      </div>
      <div className="flex flex-wrap gap-2">
        {presets.map(p => {
          const active = activeLabel === p.label;
          return (
            <button key={p.label} onClick={() => onPick(p)}
              className="px-4 py-2 rounded text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
              style={{ border: `1px solid ${active ? color : C.line}`, background: active ? color : 'transparent', color: active ? '#fff' : C.ink }}>{p.label}</button>
          );
        })}
      </div>
    </div>
  );
}

function Dial({ progress, color, children }) {
  const size = 220, stroke = 10, r = (size - stroke) / 2, cx = size / 2, cy = size / 2, circ = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={C.line} strokeWidth={stroke} />
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - progress)} style={{ transition: 'stroke-dashoffset 0.25s linear' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

// ============================================================
//  통계
// ============================================================
function StatsView({ sessions, diary }) {
  const [range, setRange] = useState('week');
  const data = useMemo(() => {
    const today = new Date(), n = range === 'week' ? 7 : 30, days = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = addDays(today, -i), k = keyOf(d), e = normalizeEntry(diary[k]);
      days.push({ key: k, date: d, sec: secOfDay(sessions, k), hasDiary: !!e.text, todos: e.todos });
    }
    const inRange = sessions.filter(s => days.some(d => d.key === s.date));
    const totalSec = inRange.reduce((a, s) => a + s.durationSec, 0);
    const byType = {};
    inRange.forEach(s => { byType[s.type] = (byType[s.type] || 0) + s.durationSec; });
    const allTodos = days.flatMap(d => d.todos);
    return {
      days, totalSec, byType,
      consultCount: inRange.filter(s => s.type === 'consult').length,
      sessionCount: inRange.length,
      diaryDays: days.filter(d => d.hasDiary).length,
      todoDone: allTodos.filter(t => t.done).length,
      todoTotal: allTodos.length,
      n,
    };
  }, [sessions, diary, range]);
  const maxSec = Math.max(1, ...data.days.map(d => d.sec));

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold">통계</h1>
        <div className="flex rounded-md overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
          {[['week', '주간'], ['month', '월간']].map(([v, lbl]) => (
            <button key={v} onClick={() => setRange(v)} className="px-3 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
              style={{ background: range === v ? C.ink : 'transparent', color: range === v ? C.paper : C.inkSoft, fontFamily: MONO }}>{lbl}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 mb-6" style={{ borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
        <Stat label="총 기록시간" value={fmtDuration(data.totalSec)} />
        <Stat label="진료 세션" value={`${data.consultCount}`} />
        <Stat label="일지 작성일" value={`${data.diaryDays}일`} />
        <Stat label="할 일 완료" value={data.todoTotal ? `${data.todoDone}/${data.todoTotal}` : '-'} />
      </div>

      <div className="text-xs tracking-widest uppercase mb-3" style={{ fontFamily: MONO, color: C.inkSoft }}>일별 기록시간 (최근 {data.n}일)</div>
      <div className="flex items-end gap-1 h-32 mb-6">
        {data.days.map(d => (
          <div key={d.key} className="flex-1 flex flex-col items-center gap-1">
            <div className="w-full flex-1 flex items-end">
              <div className="w-full rounded-t" style={{ height: `${Math.max(2, (d.sec / maxSec) * 100)}%`, background: d.sec > 0 ? C.teal : C.line, minHeight: 2 }} />
            </div>
            {(range === 'week' || d.date.getDate() % 5 === 0) && (
              <div style={{ fontFamily: MONO, color: C.inkSoft, fontSize: 9 }}>{range === 'week' ? WEEKDAYS[d.date.getDay()] : d.date.getDate()}</div>
            )}
          </div>
        ))}
      </div>

      <div className="text-xs tracking-widest uppercase mb-3" style={{ fontFamily: MONO, color: C.inkSoft }}>유형별 비중</div>
      {Object.keys(data.byType).length === 0 ? (
        <div className="text-sm" style={{ color: C.inkSoft }}>기록이 쌓이면 진료·집중·스톱워치 비중이 표시돼요.</div>
      ) : (
        <div className="space-y-2">
          {Object.entries(data.byType).sort((a, b) => b[1] - a[1]).map(([type, sec]) => {
            const t = SESSION_TYPES[type] || SESSION_TYPES.stopwatch;
            return (
              <div key={type} className="flex items-center gap-3">
                <span className="w-16 text-xs" style={{ color: C.inkSoft }}>{t.label}</span>
                <div className="flex-1 h-3 rounded-full overflow-hidden" style={{ background: C.line }}>
                  <div className="h-full rounded-full" style={{ width: `${(sec / data.totalSec) * 100}%`, background: t.color }} />
                </div>
                <span className="w-20 text-right text-xs" style={{ fontFamily: MONO, color: C.inkSoft }}>{fmtDuration(sec)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div>
      <div className="text-xs mb-1" style={{ color: C.inkSoft }}>{label}</div>
      <div className="text-xl sm:text-2xl font-semibold" style={{ fontFamily: MONO }}>{value}</div>
    </div>
  );
}

// ============================================================
//  백업 · 내보내기 · 복원
// ============================================================
function BackupPanel({ diary, sessions, notes, templates, meta, reminder, onSaveMeta, onMarkBackedUp, onClose, onRestore }) {
  const [pasteText, setPasteText] = useState('');
  const [msg, setMsg] = useState(null);
  const [showJson, setShowJson] = useState(false);
  // 같은 날짜가 양쪽에 있을 때 어느 쪽을 남길지. 되돌릴 수 없으므로 기본은 안전한 '병합'입니다.
  const [mode, setMode] = useState('merge');

  // 호출부에서 빠뜨려도 화면이 깨지지 않도록 기본값을 둡니다.
  const safeNotes = notes || {};
  const safeTemplates = templates || {};
  const safeMeta = meta || DEFAULT_BACKUP_META;

  const payload = useMemo(() => JSON.stringify({
    app: 'hyperdoctor-medilog', version: 3, exportedAt: new Date().toISOString(),
    diary, sessions, notes: safeNotes, templates: safeTemplates,
  }, null, 2), [diary, sessions, safeNotes, safeTemplates]);
  const stamp = keyOf(new Date());

  // iOS 사파리에서는 공유 시트로 '파일'에 저장하는 편이 확실합니다.
  const canShareFiles = useMemo(() => {
    try {
      if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) return false;
      return navigator.canShare({ files: [new File(['{}'], 'probe.json', { type: 'application/json' })] });
    } catch (e) { return false; }
  }, []);

  const downloadFile = (content, filename, mime) => {
    try {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg({ ok: true, text: `${filename} 저장을 시작했어요.` });
      return true;
    } catch (e) {
      setMsg({ ok: false, text: '파일 저장이 차단됐어요. 아래에서 내용을 복사해 사용하세요.' });
      setShowJson(true);
      return false;
    }
  };

  // 복원 가능한 백업(JSON)만 '백업했음'으로 칩니다. CSV는 보기용입니다.
  const exportJson = () => {
    if (downloadFile(payload, `medilog-${stamp}.json`, 'application/json')) onMarkBackedUp();
  };

  const shareJson = async () => {
    try {
      const file = new File([payload], `medilog-${stamp}.json`, { type: 'application/json' });
      await navigator.share({ files: [file], title: 'MediLog 백업' });
      onMarkBackedUp();
      setMsg({ ok: true, text: '공유 시트로 백업을 보냈어요. "파일에 저장"을 고르면 기기에 남습니다.' });
    } catch (e) {
      if (e && e.name === 'AbortError') return;   // 사용자가 그냥 닫음
      setMsg({ ok: false, text: '공유에 실패했어요. JSON 백업 버튼으로 저장해보세요.' });
    }
  };

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(payload);
      onMarkBackedUp();
      setMsg({ ok: true, text: '백업 내용을 복사했어요. 메모앱이나 메일에 붙여넣어 보관하세요.' });
    } catch (e) {
      setShowJson(true);
      setMsg({ ok: false, text: '복사가 차단됐어요. 아래 내용을 직접 선택해 복사하세요.' });
    }
  };

  const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const exportCsv = () => {
    const rows = [['날짜', '구분', '내용', '시각', '소요(분)', '상태/태그']];
    sessions.slice().sort((a, b) => a.endedAt - b.endedAt).forEach(s => {
      const t = new Date(s.endedAt);
      rows.push([s.date, SESSION_TYPES[s.type]?.label || s.type, s.label, `${pad(t.getHours())}:${pad(t.getMinutes())}`, (s.durationSec / 60).toFixed(1), '']);
    });
    Object.keys(diary).sort().forEach(k => {
      const e = normalizeEntry(diary[k]);
      Object.entries(e.blocks).sort().forEach(([time, v]) => {
        const b = normalizeBlock(v);
        if (b.text) rows.push([k, '시간블록', b.text, time, '', b.done ? '완료' : '']);
      });
      e.todos.forEach(t => rows.push([k, '할 일', t.text, '', '', t.done ? '완료' : '미완료']));
      if (e.text || e.tags.length) rows.push([k, '일지', e.text.replace(/\n/g, ' '), '', '', e.tags.map(t => `#${t}`).join(' ')]);
    });
    Object.keys(safeNotes).sort().forEach(nk => {
      const n = normalizeNote(safeNotes[nk]);
      const isWeek = nk.startsWith('W:');
      const when = nk.slice(2);
      const label = isWeek ? '주간' : '월간';
      n.goals.forEach(g => rows.push([when, `${label} 목표`, g.text, '', '', g.done ? '완료' : '미완료']));
      if (n.text) rows.push([when, `${label} 메모`, n.text.replace(/\n/g, ' '), '', '', '']);
    });
    downloadFile('\uFEFF' + rows.map(r => r.map(csvEscape).join(',')).join('\n'), `medilog-${stamp}.csv`, 'text/csv;charset=utf-8');
  };

  const restore = (raw) => {
    try {
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || (!data.diary && !data.sessions)) throw new Error('형식 불일치');

      const d = {};
      Object.keys(data.diary || {}).forEach(k => { d[k] = normalizeEntry(data.diary[k]); });
      const clash = Object.keys(d).filter(k => k in diary).length;
      const newDays = Object.keys(d).length - clash;

      const overwrite = mode === 'overwrite';
      // 덮어쓰기는 지금 기기의 일지를 지웁니다. 되돌릴 수 없으니 한 번 묻습니다.
      if (overwrite && clash > 0) {
        const ok = window.confirm(
          `같은 날짜의 일지 ${clash}일이 백업 내용으로 바뀝니다.\n지금 기기에 있던 그 날짜 기록은 사라지고 되돌릴 수 없어요.\n\n계속할까요?`
        );
        if (!ok) { setMsg({ ok: true, text: '복원을 취소했어요. 아무것도 바뀌지 않았습니다.' }); return; }
      }

      const incomingNotes = {};
      Object.keys(data.notes || {}).forEach(k => { incomingNotes[k] = normalizeNote(data.notes[k]); });

      // 나중에 펼친 쪽이 이깁니다.
      const nextDiary = overwrite ? { ...diary, ...d } : { ...d, ...diary };
      const nextNotes = overwrite ? { ...safeNotes, ...incomingNotes } : { ...incomingNotes, ...safeNotes };
      const nextTemplates = data.templates
        ? (overwrite ? { ...safeTemplates, ...data.templates } : { ...data.templates, ...safeTemplates })
        : null;

      // 타이머 세션은 고유 id를 가진 개별 기록이라 충돌 개념이 없습니다. 두 방식 모두 합칩니다.
      const ids = new Set(sessions.map(s => s.id));
      const newSessions = (data.sessions || []).filter(s => s && s.id && !ids.has(s.id));

      onRestore(nextDiary, [...sessions, ...newSessions], nextNotes, nextTemplates);

      setPasteText('');
      const parts = [];
      if (newDays) parts.push(`일지 ${newDays}일 추가`);
      if (clash) parts.push(overwrite ? `${clash}일 덮어씀` : `${clash}일은 기존 내용 유지`);
      if (newSessions.length) parts.push(`세션 ${newSessions.length}건 추가`);
      setMsg({
        ok: true,
        text: parts.length
          ? `복원 완료 — ${parts.join(' · ')}.`
          : '복원 완료 — 이미 모두 가지고 있던 기록이라 바뀐 내용은 없어요.',
      });
    } catch (e) {
      setMsg({ ok: false, text: '백업 파일을 읽을 수 없어요. MediLog에서 내보낸 JSON인지 확인해주세요.' });
    }
  };

  const onFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => restore(String(r.result));
    r.onerror = () => setMsg({ ok: false, text: '파일을 읽지 못했어요.' });
    r.readAsText(f);
    e.target.value = '';   // 같은 파일을 다시 고를 수 있게
  };

  const lastBackupLabel = safeMeta.lastBackupAt == null
    ? '아직 없음'
    : `${new Date(safeMeta.lastBackupAt).toLocaleDateString('ko-KR')}${
        reminder && reminder.daysSince != null
          ? ` · ${reminder.daysSince === 0 ? '오늘' : `${reminder.daysSince}일 전`}` : ''}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" style={{ background: 'rgba(34,48,58,0.45)' }}>
      <div className="w-full max-w-lg rounded-t-xl sm:rounded-xl p-5 max-h-[90vh] overflow-y-auto" style={{ background: C.paper }}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">백업 · 내보내기</h2>
          <button onClick={onClose} aria-label="닫기" className="p-1.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ color: C.inkSoft }}><X size={18} /></button>
        </div>

        <div className="text-xs mb-1" style={{ color: C.inkSoft }}>
          일지 {Object.keys(diary).length}일 · 세션 {sessions.length}건 · 주/월 메모 {Object.keys(safeNotes).length}건
        </div>
        <div className="text-xs mb-4 flex items-center gap-1.5" style={{ color: C.inkSoft }}>
          <Clock size={12} className="shrink-0" /> 마지막 백업: {lastBackupLabel}
        </div>

        <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>내보내기</div>
        <div className="flex flex-wrap gap-2 mb-2">
          <button onClick={exportJson}
            className="flex items-center gap-1.5 px-4 py-2 rounded text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ background: C.ink, color: C.paper }}>
            <Download size={14} /> JSON 백업
          </button>
          {canShareFiles && (
            <button onClick={shareJson}
              className="flex items-center gap-1.5 px-4 py-2 rounded text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ border: `1px solid ${C.line}`, color: C.ink }}>
              <Share2 size={14} /> 공유로 저장
            </button>
          )}
          <button onClick={copyJson}
            className="flex items-center gap-1.5 px-4 py-2 rounded text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ border: `1px solid ${C.line}`, color: C.ink }}>
            <Copy size={14} /> 복사
          </button>
          <button onClick={exportCsv}
            className="flex items-center gap-1.5 px-4 py-2 rounded text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}>
            <Download size={14} /> CSV (엑셀용)
          </button>
          <button onClick={() => setShowJson(v => !v)}
            className="px-4 py-2 rounded text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800" style={{ border: `1px solid ${C.line}`, color: C.inkSoft }}>
            {showJson ? '내용 숨기기' : '내용 보기'}
          </button>
        </div>
        <p className="text-xs mb-5" style={{ color: C.inkSoft }}>
          되돌릴 수 있는 백업은 <b>JSON</b>입니다. CSV는 엑셀로 열어보는 용도라 복원에는 쓸 수 없어요.
        </p>

        {showJson && (
          <textarea readOnly value={payload} rows={7} onFocus={(e) => e.target.select()}
            className="w-full rounded p-2 text-xs mb-5 focus:outline-none"
            style={{ background: C.card, border: `1px solid ${C.line}`, color: C.ink, fontFamily: MONO }} />
        )}

        <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>가져오기 · 복원</div>
        <p className="text-xs mb-3" style={{ color: C.inkSoft }}>
          기기를 바꿨거나 기록이 사라졌다면, 내보내 둔 JSON 파일을 여기서 그대로 되돌릴 수 있어요.
        </p>

        <div className="rounded-md p-3 mb-3" style={{ background: C.card, border: `1px solid ${C.line}` }}>
          <div className="text-xs mb-2" style={{ color: C.inkSoft }}>같은 날짜가 양쪽에 있을 때</div>
          <div className="grid grid-cols-2 gap-2">
            {[
              ['merge', '병합', '지금 기기 내용을 그대로 두고, 백업에만 있는 날짜를 더합니다.'],
              ['overwrite', '덮어쓰기', '같은 날짜를 백업 내용으로 바꿉니다. 지금 기록은 사라져요.'],
            ].map(([v, label, desc]) => {
              const on = mode === v;
              return (
                <button key={v} onClick={() => setMode(v)}
                  className="text-left p-2.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
                  style={{
                    border: `1px solid ${on ? (v === 'overwrite' ? C.clay : C.teal) : C.line}`,
                    background: on ? C.paper : 'transparent',
                  }}>
                  <div className="flex items-center gap-1.5 text-xs font-semibold mb-1"
                    style={{ color: on ? (v === 'overwrite' ? C.clay : C.teal) : C.ink }}>
                    {on && <Check size={12} className="shrink-0" />}{label}
                  </div>
                  <div className="text-xs leading-snug" style={{ color: C.inkSoft }}>{desc}</div>
                </button>
              );
            })}
          </div>
          <p className="text-xs mt-2" style={{ color: C.inkSoft }}>
            타이머 세션은 어느 쪽이든 합쳐지고, 같은 기록이 두 번 들어가지 않습니다.
          </p>
        </div>

        <label className="flex items-center gap-1.5 px-4 py-2 rounded text-sm mb-3 cursor-pointer w-fit" style={{ border: `1px solid ${C.line}`, color: C.ink }}>
          <Upload size={14} /> JSON 파일 불러오기
          <input type="file" accept="application/json,.json" onChange={onFile} className="hidden" />
        </label>
        <textarea value={pasteText} onChange={(e) => setPasteText(e.target.value)} rows={4}
          placeholder="또는 백업 내용을 여기에 붙여넣으세요"
          className="w-full rounded p-2 text-xs mb-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
          style={{ background: C.card, border: `1px solid ${C.line}`, color: C.ink, fontFamily: MONO }} />
        <button onClick={() => restore(pasteText)} disabled={!pasteText.trim()}
          className="px-4 py-2 rounded text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800 disabled:opacity-40"
          style={{ background: C.teal, color: '#fff' }}>붙여넣은 내용으로 복원</button>

        <p className="text-xs mt-3 mb-5" style={{ color: C.inkSoft }}>
          {mode === 'overwrite'
            ? '겹치는 날짜는 백업 내용으로 바뀝니다. 지금 기기의 그 날짜 기록은 사라지고 되돌릴 수 없어요.'
            : '겹치는 날짜는 지금 기기 내용을 유지합니다. 기존 기록이 지워지지 않습니다.'}
        </p>

        <div className="text-xs tracking-widest uppercase mb-2" style={{ fontFamily: MONO, color: C.inkSoft }}>백업 알림</div>
        <p className="text-xs mb-2.5" style={{ color: C.inkSoft }}>
          정해둔 기간 동안 백업하지 않으면 앱을 열 때 알려드립니다.
        </p>
        <div className="flex flex-wrap gap-2 mb-2">
          {BACKUP_INTERVALS.map(({ days, label }) => {
            const on = safeMeta.intervalDays === days;
            return (
              <button key={days} onClick={() => onSaveMeta({ ...safeMeta, intervalDays: days, snoozedUntil: null })}
                className="px-3 py-1.5 rounded text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-800"
                style={{
                  background: on ? C.ink : 'transparent',
                  color: on ? C.paper : C.inkSoft,
                  border: `1px solid ${on ? C.ink : C.line}`,
                  fontFamily: MONO,
                }}>{label}</button>
            );
          })}
        </div>
        <p className="text-xs" style={{ color: C.inkSoft }}>
          홈 화면에 추가해 두면 사파리가 저장소를 정리할 때 기록이 지워질 위험도 줄어듭니다.
        </p>

        {msg && <div className="text-xs mt-4 p-2 rounded" style={{ background: C.card, color: msg.ok ? C.teal : C.clay, border: `1px solid ${C.line}` }}>{msg.text}</div>}
      </div>
    </div>
  );
}

function AdSlot() {
  return (
    <div className="mt-8 rounded-md flex flex-col items-center justify-center text-center py-6" style={{ border: `1px dashed ${C.line}`, background: C.card }}>
      <div className="text-xs tracking-widest uppercase" style={{ fontFamily: MONO, color: C.inkSoft }}>광고 영역</div>
      <div className="text-xs mt-1" style={{ color: C.inkSoft }}>배포 시 이 자리에 Google AdSense가 게재됩니다</div>
    </div>
  );
}
