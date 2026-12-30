import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBackupStateTree } from '../lib/backup-validator.mjs';

test('V39 state is accepted without migration',()=>{
 const state={xp:125,wins:5,moodEntries:{'2026-11-03':{mood:'okay',note:'hello'}},activityHistory:[],tinyActions:[],onboardingDone:true,theme:'aurora'};
 assert.equal(validateBackupStateTree(state).ok,true);
});
test('null, arrays and scalar are not application states',()=>{
 for (const input of [null, [], 42, 'hi', true]) assert.equal(validateBackupStateTree(input).ok,false);
});
test('malicious prototype keys are rejected even if nested',()=>{
 const input=JSON.parse('{"a":{"constructor":{"prototype":{"polluted":true}}}}');
 assert.equal(validateBackupStateTree(input).ok,false);
 assert.equal({}.polluted,undefined);
});
test('huge text, huge lists and deep nesting fail closed',()=>{
 assert.equal(validateBackupStateTree({txt:'a'.repeat(200001)}).ok,false);
 assert.equal(validateBackupStateTree({activityHistory:new Array(10001).fill(0)}).ok,false);
 let nested={};const root={nested};for(let i=0;i<22;i++){nested.inner={};nested=nested.inner;}
 assert.equal(validateBackupStateTree(root).ok,false);
});
test('semantic field types and suspicious numeric values are rejected',()=>{
 for(const bad of [{xp:'700'},{coins:-2},{xp:Infinity},{activityHistory:{}},{moodEntries:[]},{dailyXp:null}])assert.equal(validateBackupStateTree(bad).ok,false);
});
test('HTML text is treated as inert data, not executed or thrown away',()=>{
 assert.equal(validateBackupStateTree({tinyActions:[{cue:'<img src=x onerror=alert(1)>',action:'example'}]}).ok,true);
});
