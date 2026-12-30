import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('offline image digests bind this release to the shipped public bytes', () => {
  const worker = readFileSync('out/sw.js','utf8');
  const hashes = JSON.parse(/const IMAGE_HASHES = (\{[^\n]*\});/.exec(worker)[1]);
  const allowlisted = [.../const FILES = \[([\s\S]+?)\]\.map/.exec(worker)[1].matchAll(/'(assets\/[^']+)'/g)].map(m=>m[1]);
  assert.ok(allowlisted.length>0);
  for (const [image,digest] of Object.entries(hashes)) {
    assert.match(image,/^assets\/[a-z\d-]+\.(?:png|webp|gif|jpg)$/);
    assert.equal(digest,'sha256-'+createHash('sha256').update(readFileSync('out/'+image)).digest('base64'),image);
  }
  for(const image of allowlisted) assert.ok(hashes[image],image);
  assert.ok(!Object.keys(hashes).some(key=>key.endsWith('.html')||key.startsWith('dist/')));
});
