import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../src/js/01-foundation.js',import.meta.url),'utf8');
const begin=src.indexOf('function save(options = {}) {');
const end=src.indexOf('function commitStateMutation(',begin);
assert.ok(begin>=0 && end>begin);
const saveSource=src.slice(begin,end);
function run(override){
 let raw='original', writes=[], warnings=0;
 const health={currentKeyCorrupt:false,concurrentChange:false,lastError:'',localStorageAvailable:true};
 const context=vm.createContext({
  primaryStorageHealth:health, state:{note:'draft'},stateRevision:1,lastSavedAt:1,
  expectedPrimaryRaw:'original',STORAGE_KEY:'primary',PREVIOUS_STORAGE_KEY:'previous',
  sparkValidateStateTree:()=>({ok:true}),primaryEnvelope:(s,r,t)=>({state:s,revision:r,savedAt:t}),
  validatePrimaryEnvelopeRaw:r=>{try{const v=JSON.parse(r);return {revision:v.revision,savedAt:v.savedAt};}catch{return null;}},
  localStorage:{getItem:k=>raw,setItem:(k,v)=>{writes.push([k,v]);if(k==='primary'){raw=override??v;}},removeItem:()=>{throw Error('rollback should never happen')}},
  sparkShowConcurrentWarning:()=>warnings++,sparkClearConcurrentWarning:()=>{},
  Date,JSON,Math,String,Error,
 });
 vm.runInContext(saveSource+';globalThis.testSave=save',context);
 return {result:context.testSave({skipRepair:true,skipPrevious:true,skipSnapshot:true}),health,writes,warnings:()=>warnings,raw:()=>raw};
}
test('failed post-write verification does not overwrite a concurrent commit',()=>{
 const f=run('other-tab-newer');
 assert.equal(f.result,false);
 assert.equal(f.raw(),'other-tab-newer');
 assert.equal(f.writes.length,1);
 assert.equal(f.health.concurrentChange,true);
 assert.equal(f.health.localStorageAvailable,true);
 assert.equal(f.warnings(),1);
});
test('successful verified write still succeeds',()=>{
 const f=run(null);
 assert.equal(f.result,true);
 assert.equal(f.writes.length,1);
});
