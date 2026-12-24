import { addDays, keyOf, normalizeEntry, normalizeBlock, uid } from './diary.js';

export function dateFromKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return keyOf(date) === value ? date : null;
}

export function shiftMonth(date, by) {
  const y = date.getFullYear(), m = date.getMonth() + by;
  return new Date(y, m, Math.min(date.getDate(), new Date(y, m + 1, 0).getDate()));
}

export function monthGrid(year, month, diary, sessions) {
  const first = new Date(year, month, 1);
  const length = new Date(year, month + 1, 0).getDate();
  const totals = new Map();
  for (const s of sessions) totals.set(s.date, (totals.get(s.date) || 0) + s.durationSec);
  const cells = Array.from({length: 7 * Math.ceil((length + first.getDay()) / 7)}, (_, i) => {
    const date = addDays(first, i - first.getDay());
    const key = keyOf(date);
    const entry = normalizeEntry(diary[key]);
    const written = !!(entry.text.trim() || entry.tags.length || Object.values(entry.blocks).some(b => normalizeBlock(b).text));
    return { key, date, entry, written, seconds: totals.get(key) || 0, outside: date.getMonth() !== month };
  });
  const days = cells.filter(day => !day.outside);
  const tags = new Map();
  for (const day of days) for (const t of day.entry.tags) tags.set(t, (tags.get(t) || 0) + 1);
  return {
    cells, tags: [...tags].sort((a,b) => b[1]-a[1]),
    seconds: days.reduce((n,d) => n + d.seconds, 0),
    max: Math.max(1,...days.map(day => day.seconds)),
    written: days.filter(d => d.written).length,
    tasks: days.flatMap(d => d.entry.todos),
  };
}

// 복원된 과거 백업에 같은 id가 있어도 옮긴 항목이 다른 할 일과 같이 체크되지 않도록 한다.
export function moveTask(diary, from, to, id) {
  if (from === to || !dateFromKey(to)) return diary;
  const src = normalizeEntry(diary[from]), dest = normalizeEntry(diary[to]);
  const at = src.todos.findIndex(t => t.id === id);
  if (at < 0) return diary;
  const task = src.todos[at];
  const item = dest.todos.some(t => t.id === id) ? { ...task, id: uid() } : task;
  return { ...diary,
    [from]: { ...src, todos: src.todos.filter((_, i) => i !== at) },
    [to]: { ...dest, todos: [...dest.todos, item] },
  };
}

export function searchRecords(diary, sessions, query) {
  const q = query.trim().toLowerCase();
  const labels = new Map();
  for (const s of sessions) {
    if (!labels.has(s.date)) labels.set(s.date, []);
    labels.get(s.date).push(s.label);
  }
  const keys = new Set([...Object.keys(diary), ...labels.keys()]);
  const hits = [];
  for (const key of [...keys].sort().reverse()) {
    if (!dateFromKey(key)) continue;
    const e = normalizeEntry(diary[key]);
    const fields = [e.text, ...e.tags.map(t => '#' + t), ...e.todos.map(t => t.text),
      ...Object.values(e.blocks).map(b => normalizeBlock(b).text), ...(labels.get(key) || [])];
    const match = fields.find(f => f && f.toLowerCase().includes(q));
    if (match) hits.push({key, match});
  }
  return hits;
}
