import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthGrid, moveTask, searchRecords, dateFromKey, shiftMonth } from '../src/calendar.js';
import { keyOf, getLinkedDiaryState } from '../src/diary.js';
import { createDrag, createFeedback } from '../src/anti/feedback.js';

const from = '2028-02-29', to = '2028-03-01';
const task = {id:'1', text:'학회 준비', done:true};
const diary = {
  [from]: {text:'주간 회의', tags:['외래'], todos:[task], blocks:{'09:00':'회진'}},
  [to]: '이전 형식',
};
const sessions = [{date:from,label:'스터디',durationSec:150},{date:to,durationSec:300}];

test('month is default, preserve briefing and explicit links', () => {
  for (const [search, view] of [['','month'],['?date=2028-02-29','day'],['?date=2027-02-29','month'],
      ['?view=day','day'],['?view=week','week'],['?view=month&date=2028-02-29','month']]) {
    globalThis.window = {location:{search}};
    assert.equal(getLinkedDiaryState().view, view);
  }
  delete globalThis.window;
});
test('grid boundaries, clamped dates, totals excluding adjacent months', () => {
  assert.equal(dateFromKey('2027-02-29'),null);
  assert.equal(keyOf(shiftMonth(new Date(2028,0,31),1)),from);
  assert.equal(keyOf(shiftMonth(new Date(2027,11,31),1)),'2028-01-31');
  const g = monthGrid(2028,1,diary,sessions);
  assert.equal(g.written,1);
  assert.equal(g.seconds,150);
  assert.deepEqual(g.tasks,[task]);
  assert.deepEqual(g.tags,[['외래',1]]);
  for (let m=0;m<12;m++) {
    const {cells} = monthGrid(2027,m,{},[]);
    assert.equal(cells[0].date.getDay(),0);
    assert.equal(cells.at(-1).date.getDay(),6);
    assert.equal(cells.filter(c=>!c.outside).length,new Date(2027,m+1,0).getDate());
  }
});
test('task move preserves completion, other records and old format', () => {
  const moved = moveTask(diary,from,to,'1');
  assert.deepEqual(moved[to].todos,[task]);
  assert.equal(moved[to].text,diary[to]);
  assert.deepEqual(moved[from],{...diary[from],todos:[]});
  assert.equal(moveTask(diary,from,from,'1'),diary);
  assert.equal(moveTask(diary,from,to,'missing'),diary);
  assert.equal(moveTask(diary,from,'2028-02-30','1'),diary);
  const collision = moveTask({...diary,[to]:{todos:[task]}},from,to,'1');
  assert.notEqual(collision[to].todos[1].id,'1');
});
test('local search includes older blocks, tags, tasks, session titles', () => {
  for (const q of ['#외래','회진','학회','주간','스터디']) assert.equal(searchRecords(diary,sessions,q)[0].key,from);
  assert.equal(searchRecords(diary,sessions,'이전')[0].key,to);
  assert.equal(searchRecords(diary,sessions,'검색 결과 없음').length,0);
});
test('Anti-A drag cancel, same day, throttling and independent channels', () => {
  let ms=0;
  const sent=[], played=[];
  const pulse=createFeedback(e=>sent.push(e),()=>ms);
  const drag=createDrag(pulse);
  drag.begin(from,0,0);
  drag.move(5,0,to);
  assert.equal(drag.end(to),null);
  drag.begin(from,0,0);
  drag.move(20,0,to);
  ms=60;
  drag.move(24,0,from);
  assert.equal(drag.end(from),null);
  drag.begin(from,0,0);
  drag.move(10,7,null);
  drag.cancel();
  assert.equal(drag.end(to),null);
  assert.deepEqual(sent,['pick','tick','pick']);
  pulse('done',{enabled:false,play:e=>played.push(e)});
  pulse('drop',{enabled:false});
  assert.equal(sent.length,3);
  assert.deepEqual(played,['done']);
});
