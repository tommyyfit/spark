import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync(new URL('../src/js/10z-v43-2-data-protection.js',import.meta.url),'utf8');
const flush=()=>new Promise(r=>setImmediate(r));
function fixture(storage) {
 const nodes=Object.fromEntries(['sparkV432StorageStatus','sparkV432StorageRequest','sparkV433StorageCapacity','sparkV433StorageCheck'].map(id=>[id,{textContent:'',hidden:false,disabled:false,handlers:{},addEventListener(type,fn){this.handlers[type]=fn;}}]));
 vm.runInNewContext(code,{document:{getElementById:id=>nodes[id]},navigator:{storage}}, {filename:'storage-protection.js'});
 return nodes;
}
test('capacity estimate only runs after explicit click',async()=>{
 let calls=0;const f=fixture({persisted:async()=>false,persist:async()=>false,estimate:async()=>{calls++;return {usage:80,quota:100};}});
 await flush();assert.equal(calls,0);await f.sparkV433StorageCheck.handlers.click();assert.equal(calls,1);assert.match(f.sparkV433StorageCapacity.textContent,/80%/);assert.match(f.sparkV433StorageCapacity.textContent,/export a backup/i);
});
test('missing, invalid, or rejected estimates do not claim success',async()=>{
 for(const estimate of [undefined,async()=>({usage:4,quota:0}),async()=>{throw Error('denied')}]){
  const f=fixture({persisted:async()=>false,persist:async()=>false,estimate});await flush();await f.sparkV433StorageCheck.handlers.click();
  assert.match(f.sparkV433StorageCapacity.textContent,/unavailable|reliable|could not/i);assert.equal(f.sparkV433StorageCheck.disabled,false);
 }
});
