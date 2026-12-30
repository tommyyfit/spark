import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { validateBackupStateTree } from '../lib/backup-validator.mjs';
const context=vm.createContext({});
vm.runInContext(readFileSync(new URL('../src/js/00-v41-state-validation.js',import.meta.url),'utf8'),context);
function check(input){
 const inRealm=vm.runInContext('JSON.parse',context)(JSON.stringify(input));
 return vm.runInContext('sparkValidateStateTree',context)(inRealm);
}
test('V39 and V40 sample states remain loadable',()=>{
 const states=[{xp:408,wins:16,gentleMode:true,onboardingDone:true},
  {activityHistory:[],tinyActions:[],moodEntries:{'2026-10-31':{note:'a private thought'}},goals:{wins:7},theme:'aurora',unknownLegacyField:{safe:true}}];
 for(const state of states){assert.equal(check(state).ok,true);assert.equal(validateBackupStateTree(state).ok,true)}
});
test('reject malformed, malicious and oversized values BEFORE normalization',()=>{
 const fixtures=[null,[],{xp:'bad'},{dailyXp:[]},{goals:null},{activityHistory:{}},{xp:-1},{moodEntries:[]},
 JSON.parse('{"__proto__":{"polluted":true}}'),{safe:{constructor:42}},{note:'a'.repeat(200001)},
 {activeDays:new Array(10001).fill('x')}];
 let deep={};const nested={deep};for(let i=0;i<24;i++){deep.link={};deep=deep.link;}fixtures.push(nested);
 for(const fixture of fixtures) assert.equal(check(fixture).ok,false,JSON.stringify(fixture)?.slice(0,50));
 assert.equal({}.polluted,undefined);
});
test('validation keeps untrusted text inert rather than erasing or executing it',()=>{
 const payload={tinyActions:[{action:'<img src=x onerror=alert(1)>',cue:'keep this'}]};
 assert.equal(check(payload).ok,true);
 assert.equal(payload.tinyActions[0].action.includes('onerror'),true);
});
test('import and persisted validator agree on overlapping baseline fixtures',()=>{
 const cases=[{xp:1},{xp:-1},{moodEntries:{}},{moodEntries:[]},{activeDays:[]},{activeDays:{}},JSON.parse('{"constructor":0}')];
 for(const state of cases)assert.equal(check(state).ok,validateBackupStateTree(state).ok);
});

test('V47 rejects corrupt journal entries before changing an existing save',()=>{
 const row={id:'a',text:'Note',at:10,mood:'okay'};
 assert.equal(check({journalEntries:[row]}).ok,true);
 for(const entries of [null, {}, [null], [row,row], [{...row,id:''}], [{...row,text:'x'.repeat(2001)}],
   [{...row,at:1e17}], [{...row,mood:'unknown'}], Array(501).fill(row)]) {
   assert.equal(check({journalEntries:entries}).ok,false);
 }
});
