export const pad = (n) => String(n).padStart(2, '0');
export const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
}
export function fmtDuration(sec) {
  if (sec > 0 && sec < 60) return Math.round(sec) + '초';
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60), mm = m % 60;
  return mm === 0 ? `${h}시간` : `${h}시간 ${mm}분`;
}
export function startOfWeek(d) {
  const x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  x.setHours(0, 0, 0, 0);
  return x;
}
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const sameDay = (a, b) => keyOf(a) === keyOf(b);
export const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export function getLinkedDiaryState() {
  const fallback = { date: new Date(), view: 'month' };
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
    view: ['day', 'week', 'month'].includes(rawView) ? rawView : date !== fallback.date ? 'day' : fallback.view,
  };
}

// 예전 저장 형식(문자열, 태그만 있던 형식)과의 호환을 유지합니다.
export function normalizeEntry(v) {
  if (!v) return { text: '', tags: [], todos: [], blocks: {} };
  if (typeof v === 'string') return { text: v, tags: [], todos: [], blocks: {} };
  return {
    text: v.text || '',
    tags: Array.isArray(v.tags) ? v.tags : [],
    todos: Array.isArray(v.todos) ? v.todos : [],
    blocks: v.blocks && typeof v.blocks === 'object' ? v.blocks : {},
  };
}

export const SUGGESTED_TAGS = ['외래', '병동', '당직', '응급', '수술', '회의', '연구', '학회'];

// 주/월 메모는 일별 기록과 분리된 별도 저장소에 보관합니다.
export const weekKeyOf = (d) => `W:${keyOf(startOfWeek(d))}`;
export const monthKeyOf = (d) => `M:${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

export function normalizeNote(v) {
  if (!v) return { text: '', goals: [], carryDismissed: false };
  if (typeof v === 'string') return { text: v, goals: [], carryDismissed: false };
  return {
    text: v.text || '',
    goals: Array.isArray(v.goals) ? v.goals : [],
    carryDismissed: !!v.carryDismissed,
  };
}

// 시간 블록 한 칸: 예전엔 문자열이었고 지금은 { text, done } 입니다.
export function normalizeBlock(v) {
  if (!v) return { text: '', done: false };
  if (typeof v === 'string') return { text: v, done: false };
  return { text: v.text || '', done: !!v.done };
}
