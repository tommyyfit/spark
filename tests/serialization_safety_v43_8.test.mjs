import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../src/js/01-foundation.js',import.meta.url),'utf8');
const begin=src.indexOf('function save(options = {}) {');
const end=src.indexOf('function commitStateMutation(',begin);
assert.ok(begin>=0 && end>begin);
const saveSource=src.slice(begin,end);
function scenario(mode){
 const writes=[];
 const health={currentKeyCorrupt:false,concurrentChange:false,lastError:'',localStorageAvailable:true};
 const state={note:'draft'};
 const context=vm.createContext({
  primaryStorageHealth:health,state,stateRevision:1,lastSavedAt:1,expectedPrimaryRaw:null,
  STORAGE_KEY:'primary',PREVIOUS_STORAGE_KEY:'previous',
  sparkValidateStateTree:()=>mode==='validation-throws'?(()=>{throw Error('validator failed')})():({ok:true}),
  primaryEnvelope:(s,r,t)=>mode==='envelope-throws'?(()=>{throw Error('envelope failed')})():({state:s,revision:r,savedAt:t}),
  validatePrimaryEnvelopeRaw:()=>null,
  smartRepairState:()=>{if(mode==='repair-throws')throw Error('repair failed');},
  localStorage:{getItem:()=>null,setItem:(k,v)=>writes.push([k,v])},
  Date,JSON,Math,String,Error
 });
 vm.runInContext(saveSource+';globalThis.testSave=save',context);
 if(mode==='cyclic')state.self=state;
 const result=context.testSave({skipPrevious:true,skipSnapshot:true});
 return {result,writes,health};
}
for(const mode of ['cyclic','validation-throws','envelope-throws','repair-throws']){
 test(`malformed save (${mode}) fails safely without touching localStorage`,()=>{
  const {result,writes,health}=scenario(mode);
  assert.equal(result,false);
  assert.equal(writes.length,0);
  assert.match(health.lastError,/Could not prepare a safe save/);
  assert.equal(health.localStorageAvailable,true);
 });
}
