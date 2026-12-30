import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const source = fs.readFileSync(new URL('../src/js/10a-private-backup.js', import.meta.url), 'utf8');
const max = 5 * 1024 * 1024;
const context = {MAX_EXTERNAL_BACKUP_BYTES:max, isSecureContext:true, crypto:webcrypto, Uint8Array, TextEncoder, TextDecoder, btoa, atob};
const lock = vm.runInNewContext(source + '\nsparkFileLock', context);
const sample = {format:'SPARK_BACKUP',formatVersion:1,state:{journalEntries:[{id:'one',text:'Fictional test entry: žluťoučký 🦊'}]}};
const pass = 'A synthetic test password';
test('protected file uses independent randomness and restores the entire legacy payload', async () => {
  const box = await lock.seal(sample,pass), other = await lock.seal(sample,pass);
  assert.notEqual(box.salt,other.salt); assert.notEqual(box.iv,other.iv); assert.notEqual(box.data,other.data);
  assert.ok(!JSON.stringify(box).includes('Fictional')); assert.ok(!JSON.stringify(box).includes(pass));
  assert.equal(JSON.stringify(await lock.unseal(lock.fields(box),pass)), JSON.stringify(sample));
  await assert.rejects(lock.unseal(lock.fields(box),'an incorrect password'));
  const forged = {...box,data:(box.data[0] === 'A' ? 'B':'A') + box.data.slice(1)};
  await assert.rejects(lock.unseal(lock.fields(forged),pass));
  for (const change of [{format:'other'},{version:2},{iterations:100000000},{cipher:'none'},
    {iv:'AA=='},{salt:'AA=='},{data:'^'},{extra:'metadata'}]) assert.throws(()=>lock.fields({...box,...change}));
});
test('refuses oversized payloads, short or unbounded passwords and insecure contexts',async()=>{
  await assert.rejects(lock.seal({data:' '.repeat(max)},pass));
  await assert.rejects(lock.seal(sample,'short'));
  await assert.rejects(lock.seal(sample,'x'.repeat(257)));
  assert.ok(lock.maxFile > 4*Math.ceil((max+16)/3));
  assert.equal(vm.runInNewContext(source+'\nsparkFileLock.available()', {...context,isSecureContext:false}),false);
});
