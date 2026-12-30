import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const version=readFileSync('VERSION','utf8').trim();
const html=readFileSync('out/index.html','utf8');
test('release history renders canonical public notes offline, current first',()=>{
  const versions=[...readFileSync('CHANGELOG.md','utf8').matchAll(/^## (\d+\.\d+\.\d+) — /gm)].map(m=>m[1]);
  const rendered=[...html.matchAll(/class="spark-release-version">v(\d+\.\d+\.\d+)<\/span>/g)].map(m=>m[1]);
  assert.deepEqual(rendered,versions);
  assert.equal(versions[0],version);
  assert.equal((html.match(/data-release-history aria-haspopup="dialog"/g)||[]).length,2);
  assert.match(html,/id="sparkReleaseDialog".*aria-labelledby="sparkReleaseTitle"/);
  assert.doesNotMatch(html,/<!-- spark-release-history -->/);
  assert.equal((html.match(/class="spark-release-badge">Current version/g)||[]).length,1);
});
test('release history escapes notes and rejects stale or duplicate versions',()=>{
  const r=spawnSync('python3',['-c',`import build
a=build.render_release_history("## 1.2.3 — 2026-01-01\\n- <script>bad</script> & note","1.2.3")
assert "&lt;script&gt;" in a and "<script>" not in a and "&amp;" in a
for text,ver in [("## 1.2.3 — 2026-01-01\\n- note","1.2.4"),("## 1.2.3 — 2026-01-01\\n- note\\n## 1.2.3 — 2026-01-01\\n- duplicate","1.2.3")]:
 try: build.render_release_history(text,ver)
 except ValueError: pass
 else: raise AssertionError("invalid accepted")
`],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);
});
