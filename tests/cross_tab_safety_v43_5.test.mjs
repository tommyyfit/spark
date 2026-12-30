import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Evaluate the actual production observer, never a rewritten copy.
const source = readFileSync(new URL('../src/js/09-smart-engine.js', import.meta.url),'utf8');
const start = source.indexOf('function validateIncomingPrimary(raw) {');
const end = source.indexOf("$('#smartNextAction')", start);
assert.ok(start >= 0 && end > start);
const funcs = source.slice(start,end);
const listenerStart = source.indexOf("window.addEventListener('storage', event => {");
const listenerEnd = source.indexOf("document.addEventListener('visibilitychange'", listenerStart);
assert.ok(listenerStart >= 0 && listenerEnd > listenerStart);
const listener = source.slice(listenerStart,listenerEnd);

function fixture(){
  const state = {moodEntries:{'2026-11-05':{note:'unsaved note'}},xp:42};
  const health = {concurrentChange:false,lastError:''};
  const handlers = new Map();let warnings=0;let renders=0;let saves=0;
  const context = vm.createContext({
    STORAGE_KEY:'key',expectedPrimaryRaw:'original-primary',
    state, stateRevision:3,lastSavedAt:1000,
    primaryStorageHealth:health,
    validatePrimaryEnvelopeRaw:raw=> { try { const x=JSON.parse(raw);return x.format==='SPARK_PRIMARY'?x:null; }catch{return null;} },
    sparkShowConcurrentWarning:()=>warnings++,
    render:()=>renders++,save:()=>{saves++;},
    window:{addEventListener:(name,handler)=>handlers.set(name,handler)},
    Math,Number,JSON,
  });
  vm.runInContext(funcs+'\n'+listener,context);
  return {handlers,health,state,warnings:()=>warnings,renders:()=>renders,saves:()=>saves};
}
test('V43.5 cross-tab storage event does not discard unsaved in-memory notes',()=>{
  const f=fixture();
  const newer=JSON.stringify({format:'SPARK_PRIMARY',revision:4,savedAt:2000,state:{xp:99,moodEntries:{}}});
  f.handlers.get('storage')({key:'key',newValue:newer});
  assert.equal(f.state.xp,42);
  assert.equal(f.state.moodEntries['2026-11-05'].note,'unsaved note');
  assert.equal(f.health.concurrentChange,true);
  assert.equal(f.warnings(),1);
  assert.equal(f.renders(),0);
  assert.equal(f.saves(),0);
});
test('V43.5 cross-tab removal or corruption warns without changing local state',()=>{
  const f=fixture();
  f.handlers.get('storage')({key:'key',newValue:null});
  assert.equal(f.health.concurrentChange,true);
  assert.match(f.health.lastError,/deleted|unreadable/);
  assert.equal(f.state.xp,42);
  f.handlers.get('storage')({key:'key',newValue:'invalid json'});
  assert.equal(f.state.xp,42);
  assert.equal(f.warnings(),2);
});
test('V43.5 identical primary storage event does not raise a false conflict',()=>{
  const f=fixture();
  f.handlers.get('storage')({key:'key',newValue:'original-primary'});
  f.handlers.get('storage')({key:'other-key',newValue:'new'});
  assert.equal(f.health.concurrentChange,false);
  assert.equal(f.warnings(),0);
});
