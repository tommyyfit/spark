import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {validateBackupStateTree} from '../lib/backup-validator.mjs';
const source=fs.readFileSync(new URL('../src/js/10zz-v46-journal.js',import.meta.url),'utf8');
const context=vm.createContext({document:{getElementById:()=>null}});
vm.runInContext(source,context);
const model=vm.runInContext('sparkJournalModel',context);
test('journal creates, edits and deletes without mutating the existing state',()=>{
 const original=[];
 const created=model.change(original,{type:'create',id:'a',text:'  Hello  ',mood:'calm',at:10});
 assert.equal(original.length,0); assert.equal(created[0].text,'Hello');
 const edited=model.change(created,{type:'edit',id:'a',text:'Updated',mood:''});
 assert.equal(created[0].text,'Hello'); assert.equal(edited[0].text,'Updated'); assert.equal(edited[0].at,10);
 assert.equal(model.change(edited,{type:'delete',id:'a'}).length,0);
});
test('journal refuses invalid data and missing or duplicate entries without replacing them',()=>{
 assert.throws(()=>model.read({unexpected:true}));
 assert.throws(()=>model.change([], {type:'create',id:'a',text:' ',at:10,mood:''}));
 assert.throws(()=>model.change([], {type:'edit',id:'missing',text:'Hello',mood:''}));
 const entries=model.change([],{type:'create',id:'a',text:'Hello',at:10,mood:''});
 assert.throws(()=>model.change(entries,{type:'create',id:'a',text:'Again',at:11,mood:''}));
 assert.equal(entries.length,1);
});
test('journal entries remain in compatible full backup state across JSON round trip',()=>{
 const entries=model.change([],{type:'create',id:'b',text:'<img src=x onerror=alert(1)>',at:10,mood:'other'});
 const state=JSON.parse(JSON.stringify({journalEntries:entries,wins:0}));
 assert.equal(validateBackupStateTree(state).ok,true);
 assert.equal(state.journalEntries[0].text,'<img src=x onerror=alert(1)>');
});
