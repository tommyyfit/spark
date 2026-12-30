import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {join} from 'node:path';

const version = readFileSync('VERSION','utf8').trim();
const app = `dist/app.v${version}.js`;
const read = path => readFileSync(join('out',path),'utf8');

test('Pages build includes only public assets and has local resource references', () => {
  assert.deepEqual(readdirSync('out').sort(), [
    '404.html','_headers','_redirects','assets','dist','index.html','manifest.webmanifest','sw.js'
  ]);
  const html = read('index.html');
  for(const [,path] of html.matchAll(/(?:src|href)="((?:assets|dist)\/[^"]+)"/g)) {
    assert.ok(existsSync(join('out',path)),path);
  }
  assert.ok(existsSync('out/assets/share.jpg'));
  assert.doesNotMatch(html,/<script[^>]*src="https?:|signin-with-chatgpt/);
  assert.doesNotMatch(read(app),/\/api\/cloud|sendBeacon\(/);
  assert.doesNotMatch(read('sw.js'),/__REVISION__/);
  assert.match(read('_headers'),/script-src 'self';/);
  assert.match(read('_headers'),/frame-ancestors 'none'/);
  assert.equal(JSON.parse(read('manifest.webmanifest')).start_url,'./');
});

test('No locked backup reminder and no automatic feedback in gentle mode', () => {
  const script = read(app);
  assert.doesNotMatch(script,/BACKUP REQUIRED|showBackupReminder\('required'\)/);
  assert.match(script,/function v25OpenFeedback\(.*?\) \{\s*if \(state.gentleMode\) return;/);
  assert.match(script,/if \(state.gentleMode \|\| !state.notifications\) return;/);
});


test('Semantic version matches UI, bundles, offline cache and backup metadata', () => {
  assert.match(version,/^\d+\.\d+\.\d+$/);
  const html=read('index.html'), script=read(app), worker=read('sw.js');
  assert.ok(html.includes('content="'+version+'"'));
  assert.ok(html.includes('dist/app.v'+version+'.js'));
  assert.ok(html.includes('dist/styles.v'+version+'.css'));
  assert.ok(script.includes("const version = '"+version+"'"));
  assert.ok(script.includes('backup.appVersion = version'));
  assert.ok(worker.includes('v'+version+'-'));
  assert.ok(worker.includes('dist/app.v'+version+'.js'));
  for(const s of [html,script,worker]) assert.doesNotMatch(s,/__SPARK_VERSION__/);
});
