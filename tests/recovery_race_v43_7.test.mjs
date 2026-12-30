import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/js/10t-v40-guardrails.js',import.meta.url),'utf8');
const start=source.indexOf('(() => {');
const end=source.indexOf('// Active guided sessions',start);
assert.ok(start>=0 && end>start);
const recovery=source.slice(start,end);
function scenario(mode){
 let primary='broken-original'; const writes=[], listeners={}; let warning=''; let saveCalls=0;
 const explanation={set textContent(v){warning=v},get textContent(){return warning}};
 const nodes={sparkStorageWarning:{hidden:true,querySelector:()=>explanation},sparkExportCorrupt:{addEventListener:(k,f)=>listeners.download=f},sparkResetCorrupt:{addEventListener:(k,f)=>listeners.recover=f,textContent:''}};
 const health={currentKeyCorrupt:true,sourceKey:'old',concurrentChange:false};
 const store={getItem(k){if(k==='primary')return primary;return writes.find(([key])=>key===k)?.[1]??null},setItem(k,v){writes.push([k,v]);if(k==='primary')primary=v},removeItem(k){if(k==='primary')primary=null}};
 const context=vm.createContext({document:{getElementById:k=>nodes[k]},primaryStorageHealth:health,STORAGE_KEY:'primary',expectedPrimaryRaw:'broken-original',localStorage:store,localDateKey:()=> '2026-11-05',Date,Error,String,confirm:()=>true,toast:()=>{},save:()=>{saveCalls++;if(mode==='failed-save'){primary='newer-other-tab';return false;}primary='recovered';return true;}});
 vm.runInContext(recovery,context);
 if(mode==='changed-before-recovery')primary='newer-other-tab';
 listeners.recover();
 return {primary,writes,health,warning,saveCalls};
}
test('recovery refuses to delete a primary changed by another tab',()=>{
 const r=scenario('changed-before-recovery');
 assert.equal(r.primary,'newer-other-tab');
 assert.equal(r.saveCalls,0);
 assert.equal(r.health.concurrentChange,true);
 assert.equal(r.writes.filter(([k])=>k==='primary').length,0);
});
test('failed recovery does not roll back over a newer tab write',()=>{
 const r=scenario('failed-save');
 assert.equal(r.primary,'newer-other-tab');
 assert.equal(r.health.currentKeyCorrupt,true);
 assert.equal(r.health.concurrentChange,true);
 assert.equal(r.writes.filter(([k])=>k==='primary').length,0);
 assert.ok(r.writes.some(([k,v])=>k.startsWith('spark-v41-unreadable-original-')&&v==='broken-original'));
});
test('verified recovery can complete when no concurrent change exists',()=>{
 const r=scenario('success');
 assert.equal(r.primary,'recovered');
 assert.equal(r.health.currentKeyCorrupt,false);
 assert.equal(r.saveCalls,1);
});
