import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  ArrowRight, Check, ChevronLeft, ChevronRight, ChevronDown,
  Clock, GripVertical, ListChecks, NotebookPen, PenLine, Plus, Search, Target,
} from 'lucide-react';
import { keyOf, WEEKDAYS, fmtDuration, monthKeyOf, normalizeNote, normalizeEntry, uid } from './diary';
import { monthGrid, shiftMonth, dateFromKey, moveTask, searchRecords } from './calendar';
import { Sheet, usePulse } from './Touch';
import { createDrag } from './anti/feedback';

export function RecordSearch({ diary, sessions, onClose, onPick }) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(20);
  const hits = useMemo(() => searchRecords(diary, sessions, query), [diary, sessions, query]);
  return <Sheet title="기록 검색" onClose={onClose}>
    <label className="quick-input"><Search size={18}/>
      <input type="search" autoFocus placeholder="일지, 태그, 할 일, 시간 블록, 타이머" aria-label="검색어"
        value={query} onChange={e => { setQuery(e.target.value); setLimit(20); }}/>
    </label>
    <p role="status">{query ? `검색 결과 ${hits.length}일` : hits.length ? '최근 기록' : '아직 검색할 기록이 없습니다.'}</p>
    {hits.slice(0, limit).map(({key, match}) => <button className="hit" key={key} onClick={() => onPick(dateFromKey(key))}>
      <time>{key}</time><span>{match}</span><ChevronRight size={16}/>
    </button>)}
    {hits.length > limit && <button className="more" onClick={() => setLimit(limit+20)}>더 보기</button>}
  </Sheet>;
}

function MoveHandle({ task, from, move, setGhost }) {
  const pulse = usePulse();
  const [picker, setPicker] = useState(false);
  const [to, setTo] = useState(from);
  const drag = useMemo(() => createDrag(pulse), [pulse]);
  const pointer = useRef(null);
  const moved = useRef(false);
  const target = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-date]')?.dataset.date;
  function cancel() {
    pointer.current = null;
    drag.cancel();
    setGhost(null);
  }
  useEffect(() => {
    window.addEventListener('blur', cancel);
    return () => { window.removeEventListener('blur', cancel); drag.cancel(); };
  }, [drag]);
  return <>
    <button className="handle" aria-label={task.text + ' 날짜 변경'} title="눌러서 날짜 변경 또는 달력으로 드래그"
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0 || !drag.begin(from, e.clientX, e.clientY)) return;
        pointer.current = e.pointerId;
        moved.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        if (pointer.current !== e.pointerId) return;
        const over = target(e);
        if (drag.move(e.clientX, e.clientY, over)) {
          moved.current = true;
          setGhost({ ...task, x:e.clientX, y:e.clientY, over });
        }
      }}
      onPointerUp={e => {
        if (pointer.current !== e.pointerId) return;
        const result = drag.end(target(e));
        cancel();
        if (result) move(task.id, result.to);
      }}
      onPointerCancel={cancel} onLostPointerCapture={cancel}
      onClick={e => { if (!e.detail || !moved.current) { setTo(from); setPicker(true); } }}>
      <GripVertical size={18}/>
    </button>
    {picker && <Sheet title="할 일 날짜 변경" onClose={() => setPicker(false)}>
      <p>{task.text}</p>
      <input type="date" aria-label="옮길 날짜" min="1000-01-01" max="9999-12-31"
        value={to} onChange={e => setTo(e.target.value)}/>
      <button className="aa-button aa-primary" disabled={to === from || !dateFromKey(to)}
        onClick={() => { setPicker(false); move(task.id, to); }}>이 날짜로 이동</button>
    </Sheet>}
  </>;
}

function DayCard({ date, diary, onSaveDiary, onOpenDay, setGhost, move, ghost, seconds }) {
  const k = keyOf(date), entry = normalizeEntry(diary[k]);
  const pulse = usePulse();
  const [drafts, setDrafts] = useState({});
  const text = drafts[k] || '';
  const edit = value => setDrafts(prev => ({ ...prev, [k]:value }));
  const save = todos => onSaveDiary({ ...diary, [k]: { ...entry, todos } });
  function add(e) {
    e.preventDefault();
    if (!text.trim()) return;
    save([...entry.todos, { text:text.trim(), id:uid(), done:false }]);
    edit('');
    pulse('drop');
  }
  return <section className="day-card plate">
    <button className="day-top" aria-label="선택한 날짜 일간 보기" onClick={() => onOpenDay(date)}>
      <div aria-live="polite" key={k} className="pop">
        <span className="day-mark">{k === keyOf(new Date()) ? '오늘' : '선택한 날'}</span>
        <h2>{date.getMonth()+1}월 {date.getDate()}일 <span>{WEEKDAYS[date.getDay()]}요일</span> <ChevronRight className="inline" size={16}/></h2>
      </div>
      <img src="/diary-3d.webp" alt=""/>
    </button>
    <div className="day-body">
      {(entry.text || entry.tags.length > 0 || seconds > 0) && <div className="snippet">
        {entry.text && <p>{entry.text}</p>}
        {entry.tags.map(t => <span key={t}>#{t} </span>)}
        {seconds > 0 && <span> · {fmtDuration(seconds)} 기록</span>}
      </div>}
      <div className="task-heading">
        <h3><ListChecks size={19}/>할 일 <small>{entry.todos.filter(t => t.done).length}/{entry.todos.length}</small></h3>
        <button className="open-short aa-primary" aria-label="일간 다이어리 열기" onClick={() => onOpenDay(date)}>
          일간 열기 <ArrowRight size={15}/>
        </button>
      </div>
      <div className="day-tasks">
      {entry.todos.map(t => <div key={t.id} className={`task ${ghost?.id === t.id ? 'aa-moving' : ''}`}>
        <button aria-pressed={t.done} onClick={() => {
          save(entry.todos.map(x => x.id === t.id ? { ...x, done:!x.done } : x));
          pulse(t.done ? 'tick' : 'done');
        }}><i>{t.done && <Check size={14}/>}</i><span>{t.text}</span></button>
        <MoveHandle task={t} from={k} setGhost={setGhost} move={move}/>
      </div>)}
      </div>
      <form className="quick-input" onSubmit={add}>
        <input aria-label="할 일 추가" placeholder="할 일 추가" value={text} onChange={e => edit(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault(); }}/>
        <button type="submit" aria-label="추가" disabled={!text.trim()}><Plus size={19}/></button>
      </form>
      <button className="aa-button aa-primary" onClick={() => onOpenDay(date)}>
        <PenLine size={17}/> 일간 다이어리 열기 <ArrowRight size={17}/>
      </button>
    </div>
  </section>;
}

export function MonthDiary({ diary, sessions, selectedDate, setSelectedDate, onOpenDay, notes, onSaveNotes, onSaveDiary, PeriodNotes }) {
  const y = selectedDate.getFullYear(), m = selectedDate.getMonth();
  const mKey = monthKeyOf(selectedDate), selected = keyOf(selectedDate);
  const mNote = normalizeNote(notes[mKey]);
  const grid = useMemo(() => monthGrid(y, m, diary, sessions), [diary, sessions, y, m]);
  const pulse = usePulse();
  const [ghost, setGhost] = useState(null);
  const [message, setMessage] = useState('');
  const start = useRef(null);
  const suppress = useRef(false);
  const [direction, setDirection] = useState(1);
  const today = keyOf(new Date());
  const selectedDay = grid.cells.find(day => day.key === selected);
  useEffect(() => {
    if (!message) return;
    const timeout = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(timeout);
  }, [message]);

  function select(date) {
    if (keyOf(date) === selected) return;
    setDirection(date < selectedDate ? -1 : 1);
    const changed = monthKeyOf(date) !== mKey;
    setSelectedDate(date);
    pulse(changed ? 'drop' : 'tick');
  }
  function move(id, dest) {
    const next = moveTask(diary, selected, dest, id);
    if (diary === next) return;
    onSaveDiary(next);
    setMessage(`${dest}로 할 일을 옮겼어요.`);
    pulse('drop');
  }
  const month = delta => select(shiftMonth(selectedDate, delta));

  return <div className="month-layout">
    <div className="calendar plate"
        onClickCapture={e => {
          if (suppress.current && e.detail) {
            suppress.current = false;
            e.stopPropagation();
          }
        }}
        onTouchStart={e => {
          suppress.current = false;
          const finger = e.touches[0];
          start.current = e.touches.length === 1 && !ghost ? { x:finger.clientX, y:finger.clientY } : null;
        }}
        onTouchCancel={() => { start.current = null; }}
        onPointerDown={() => { suppress.current = false; }}
        onTouchEnd={e => {
          const initial = start.current;
          start.current = null;
          if (!initial) return;
          const dx = e.changedTouches[0].clientX - initial.x;
          const dy = e.changedTouches[0].clientY - initial.y;
          if (Math.abs(dx) > 52 && Math.abs(dx) > 1.6 * Math.abs(dy)) {
            suppress.current = true;
            month(dx > 0 ? -1 : 1);
          }
        }}>
      <div className="binding">
        <div className="loops" aria-hidden="true">{[0,1,2,3].map(n => <i key={n}/>)}</div>
        <h2 aria-live="polite">{y}년 {m+1}월</h2>
        <button className="today-key" onClick={() => select(new Date())}>오늘</button>
        <div className="page-keys">
          <button aria-label="이전 달" onClick={() => month(-1)}><ChevronLeft/></button>
          <button aria-label="다음 달" onClick={() => month(1)}><ChevronRight/></button>
        </div>
      </div>
      <div className="pages">
        <div className="weekdays">{WEEKDAYS.map(w => <div key={w}>{w}</div>)}</div>
        <div key={mKey} className="dates" style={{'--shift':direction*18+'px'}}>
          {grid.cells.map(({date, key, entry, written, outside, seconds}) => {
            const flags = [written && '일지', entry.todos.length > 0 && '할 일', seconds > 0 && '타이머'].filter(Boolean);
            return <button key={key} data-date={key} className={`${outside ? 'outside' : ''} ${ghost?.over === key ? 'aa-target' : ''}`}
              aria-label={`${key} ${flags.join(' ')}`.trim()} aria-pressed={selected === key}
              aria-current={key === today ? 'date' : undefined}
              onClick={e => {
                if (key === selected) onOpenDay(date);
                else select(date);
              }}>
              <span>{date.getDate()}
                <small>{written && <i/>}{entry.todos.length > 0 && <i className="todo-dot"/>}
                  {seconds > 0 && <i className="time-dot" style={{width: 5 + Math.min(1, seconds/grid.max)*7}}/>}
                </small>
              </span>
            </button>;
          })}
        </div>
        <div className="legend"><span><i/>일지</span><span><i className="todo-dot"/>할 일</span><span><i className="time-dot"/>타이머</span></div>
      </div>
    </div>
    <DayCard date={selectedDate} diary={diary} onSaveDiary={onSaveDiary} onOpenDay={onOpenDay}
      move={move} ghost={ghost} setGhost={setGhost} seconds={selectedDay?.seconds}/>
    <section className="summary plate">
      <h3><i className="bars"><i/><i/><i/></i>{m+1}월 기록</h3>
      <div className="totals">
        <div><NotebookPen/>일지<strong>{grid.written}일</strong></div>
        <div><Clock/>기록 시간<strong>{fmtDuration(grid.seconds)}</strong></div>
        <div><ListChecks/>할 일 완료<strong>{grid.tasks.filter(t => t.done).length}/{grid.tasks.length}</strong></div>
      </div>
      {grid.tags.length > 0 && <p>{grid.tags.map(([tag,count]) => <span key={tag}>#{tag} {count}</span>)}</p>}
    </section>
    <details className="month-notes plate">
      <summary><Target size={20}/>월간 목표와 메모
        {mNote.goals.length > 0 && <small>{mNote.goals.filter(g => g.done).length}/{mNote.goals.length}</small>}
        <ChevronDown size={18}/></summary>
      <PeriodNotes key={mKey} note={mNote} onChange={n => onSaveNotes({ ...notes, [mKey]:n })}
        goalTitle="이번 달 목표" goalPlaceholder="월간 목표 추가" goalEmpty="이번 달에 이루고 싶은 것을 적어보세요."
        memoTitle="월간 메모" memoPlaceholder="이번 달에 대해 남기고 싶은 내용을 적어보세요."/>
    </details>
    {ghost && <div aria-hidden="true" className="aa-ghost" style={{left:ghost.x, top:ghost.y}}>{ghost.text}</div>}
    {message && <div role="status" className="notice">{message}</div>}
  </div>;
}
