import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../src/js/10z-v43-2-data-protection.js', import.meta.url), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
function fixture(storage) {
  const status = {textContent: ''};
  const button = {hidden: false,disabled:false,handlers:{},addEventListener(event, fn){this.handlers[event]=fn;}};
  const document = {getElementById(id){return id==='sparkV432StorageStatus'?status:id==='sparkV432StorageRequest'?button:null;}};
  vm.runInNewContext(source,{document,navigator:storage?{storage}:{}}, {filename:'10z-v43-2-data-protection.js'});
  return {status, button};
}
test('Never asks for persistence without explicit user interaction', async ()=>{
  let requests=0;
  const f=fixture({persisted:async()=>false,persist:async()=>{requests++;return true;}});
  await flush();
  assert.equal(requests,0);
  assert.equal(f.button.hidden,false);
  await f.button.handlers.click();
  assert.equal(requests,1);
  assert.equal(f.button.hidden,true);
  assert.match(f.status.textContent,/granted/);
});
test('Already protected storage does not show a redundant permission request', async ()=>{
  const f=fixture({persisted:async()=>true,persist:async()=>{throw Error('not expected');}});
  await flush();
  assert.equal(f.button.hidden,true);
  assert.match(f.status.textContent,/enabled/);
});
test('Unsupported storage shows honest backup advice', ()=>{
  const f=fixture(null);
  assert.equal(f.button.hidden,true);
  assert.match(f.status.textContent,/does not offer/);
});
test('Denial and errors never pretend persistence was granted', async ()=>{
  const denied=fixture({persisted:async()=>false,persist:async()=>false});
  await flush();
  await denied.button.handlers.click();
  assert.equal(denied.button.hidden,false);
  assert.equal(denied.button.disabled,false);
  assert.match(denied.status.textContent,/did not grant/);
  const failed=fixture({persisted:async()=>false,persist:async()=>{throw Error('permission denied');}});
  await flush();
  await failed.button.handlers.click();
  assert.equal(failed.button.disabled,false);
  assert.match(failed.status.textContent,/could not be completed/);
});
