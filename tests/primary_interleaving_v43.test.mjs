import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
// Exercise exact save() implementation in the bundled source, not a rewritten mock.
const code = readFileSync(new URL("../src/js/01-foundation.js", import.meta.url), "utf8");
const start=code.indexOf('function save(options = {}) {');
const saveSource=code.slice(start,code.indexOf('function commitStateMutation(',start));
assert.ok(saveSource.startsWith('function save('));
function fixture({injectRemote=false,failVerify=false}={}) {
  const data=new Map();let wrote=false;let injected=false;
  const remote=JSON.stringify({format:'SPARK_PRIMARY',formatVersion:1,revision:16,savedAt:1500,checksum:'r',state:{xp:91}});
  const initial=JSON.stringify({format:'SPARK_PRIMARY',formatVersion:1,revision:3,savedAt:1000,checksum:'a',state:{xp:13}});
  data.set('key',initial);
  const storage={
    getItem(k) {
      if(k==='key' && wrote && !injected && injectRemote) {injected=true;data.set('key',remote);}
      return data.get(k)??null;
    },
    setItem(k,v) {data.set(k,String(v));if(k==='key')wrote=true;},
    removeItem(k){data.delete(k);}
  };
  const status={currentKeyCorrupt:false,concurrentChange:false,localStorageAvailable:true,lastError:''};
  let warning=false;
  const ctx=vm.createContext({
    STORAGE_KEY:'key',PREVIOUS_STORAGE_KEY:'previous',localStorage:storage,
    primaryStorageHealth:status,state:{xp:44},stateRevision:3,lastSavedAt:1000,
    expectedPrimaryRaw:initial,
    sparkValidateStateTree:()=>({ok:true}),
    primaryEnvelope:(s,revision,savedAt)=>({format:'SPARK_PRIMARY',revision,savedAt,state:s}),
    validatePrimaryEnvelopeRaw:(v)=>{if(failVerify && wrote) return null;try{return JSON.parse(v);}catch{return null;}},
    sparkShowConcurrentWarning:()=>{warning=true},
    scheduleAutoSnapshot:()=>{},Date,JSON,Number,String
  });
  const save=vm.runInContext(saveSource+'\n save;',ctx);
  return {save,storage,status,ctx,data,initial,remote,warning:()=>warning};
}
test('V43 never rolls back a remote commit that interleaved the verify read',()=>{
 const f=fixture({injectRemote:true});
 assert.equal(f.save({skipSnapshot:true}),false);
 assert.equal(f.data.get('key'),f.remote,'the other writer must not be overwritten');
 assert.equal(f.status.concurrentChange,true);
 assert.equal(f.warning(),true);
 assert.equal(f.ctx.stateRevision,3,'failed save must not claim new revision');
});
test('V43 successful write advances revision and updates verified state',()=>{
 const f=fixture();
 assert.equal(f.save({skipSnapshot:true}),true);
 assert.equal(JSON.parse(f.data.get('key')).revision,4);
 assert.equal(f.data.get('previous'),f.initial);
 assert.equal(f.status.lastError,'');
});
test('V43 rejects an unreadable original and keeps the original unchanged',()=>{
 const f=fixture();f.status.currentKeyCorrupt=true;
 assert.equal(f.save({skipSnapshot:true}),false);
 assert.equal(f.data.get('key'),f.initial);
});
test('V43.5 verification rejects another tab with identical revision and millisecond timestamp',()=>{
  const f=fixture();
  let injected=false;
  const oldGet = f.storage.getItem;
  f.storage.getItem=(k)=>{
    const raw=oldGet(k);
    if(k==='key' && !injected && raw!==f.initial && raw!==null){
      injected=true;
      const rival = JSON.parse(raw);
      rival.state.xp=987;
      const rivalRaw=JSON.stringify(rival);
      f.data.set('key',rivalRaw);
      return rivalRaw;
    }
    return raw;
  };
  assert.equal(f.save({skipSnapshot:true}),false,'the rival write must never be claimed as ours');
  assert.equal(JSON.parse(f.data.get('key')).state.xp,987,'rival data must be left intact');
  assert.equal(f.status.concurrentChange,true);
  assert.equal(f.ctx.stateRevision,3);
});

test('V43.5 fails closed before running repair once another tab is known to have changed data',()=>{
  const f=fixture();
  f.status.concurrentChange=true;
  let repairCalled=false;
  f.ctx.smartRepairState=()=>{repairCalled=true;f.ctx.state.xp=0;};
  assert.equal(f.save({skipSnapshot:true}),false);
  assert.equal(f.ctx.state.xp,44);
  assert.equal(repairCalled,false);
  assert.equal(f.data.get('key'),f.initial);
});
