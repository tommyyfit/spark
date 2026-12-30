import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=name=>fs.readFileSync(new URL('../src/js/'+name,import.meta.url),'utf8');
const env=vm.createContext({document:{getElementById:()=>null},Date,localDateKey:d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')});
vm.runInContext(source('10zz-v46-journal.js')+source('10q-v38-weekly-reflection.js'),env);
const notes=vm.runInContext('sparkJournalModel.visibleNotes',env), week=env.sparkWeekSnapshot;
test('notebook uses inclusive local dates through today, sorts without modifying original rows',()=>{
 const today=new Date(2026,0,2,12), entries=[-7,-6,1,0].map(offset=>({at:+new Date(2026,0,2+offset,0),id:offset}));
 const original=JSON.stringify(entries);
 assert.deepEqual([...notes(entries,'week',today)].map(e=>e.id),[0,-6]);
 assert.deepEqual([...notes(entries,'all',today)].map(e=>e.id),[1,0,-6,-7]);
 assert.equal(JSON.stringify(entries),original);
});
test('weekly review never reads journal entries or mood-note text, and excludes out-of-range data',()=>{
 const mood={mood:3,get note(){throw Error('private text was read')}};
 const state={get journalEntries(){throw Error('private journal was read')},dailyStats:{'2026-03-29':{focusSessions:1,resetSeconds:30},'2026-03-22':{wins:100},'2026-03-30':{wins:100}},moodEntries:{'2026-03-24':mood,'2026-03-25':{mood:8}}};
 const result=week(state,new Date(2026,2,29,23));
 assert.deepEqual(JSON.parse(JSON.stringify(result.rows)),[[1,'focus session'],[30,'seconds of reset'],[1,'mood check-in']]);
 assert.equal(result.days.length,7);assert.equal(result.days[0].date.getDate(),23);assert.equal(result.checkins,1);
});
test('empty record leaves an open prompt and does not invent an activity or a feeling',()=>{
 const result=week({dailyStats:{'2026-12-30':{wins:0}},moodEntries:{}},new Date(2026,11,30,9));
 assert.equal(result.rows.length,0); assert.equal(result.checkins,0); assert.match(result.prompt,/make room/);
});
