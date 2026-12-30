import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, cpSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = readFileSync(join(root, 'src/js/10r-v39-offline.js'), 'utf8');
function eventTarget() {
  const handlers = new Map();
  return {
    addEventListener(event, fn) { if (!handlers.has(event)) handlers.set(event, []); handlers.get(event).push(fn); },
    async fire(event) { await Promise.all((handlers.get(event) || []).map(fn => fn({}))); }
  };
}
async function tab() {
  const elements = new Map(), page = eventTarget(), doc = eventTarget();
  doc.getElementById = id => {
    if (!elements.has(id)) elements.set(id, { ...eventTarget(), hidden: true, disabled: false, textContent: '' });
    return elements.get(id);
  };
  let updates = 0, reloads = 0, clock = 2000000000000;
  let onUpdate = () => Promise.resolve();
  const reg = {...eventTarget(), update() {updates++; return onUpdate();}};
  const sw = {...eventTarget(), controller:{}, async register() {return reg;}};
  vm.runInNewContext(source, {
    navigator:{serviceWorker:sw, onLine:true}, location:{protocol:'https:', reload() {reloads++;}},
    document:doc, addEventListener:page.addEventListener, clearTimeout, setTimeout, Date:{now:()=>clock}
  });
  await page.fire('load');
  const idle = () => new Promise(resolve=>setImmediate(resolve));
  return {doc, page, sw, reg, el:doc.getElementById, idle, updates:()=>updates,
    reloads:()=>reloads, wait:ms=>{clock+=ms;}, onUpdate:fn=>{onUpdate=fn;}};
}

test('a postponed active upgrade is offered again from Settings; reloading is always explicit', async()=>{
  const t = await tab(), el = t.el;
  t.sw.controller = {};
  await t.sw.fire('controllerchange');
  assert.equal(el('sparkUpdateNow').textContent, 'Reload');
  await el('sparkUpdateLater').fire('click');
  assert.equal(el('sparkUpdateNotice').hidden, true);
  await t.doc.fire('visibilitychange');
  assert.equal(el('sparkUpdateNotice').hidden, true);
  await el('sparkCheckUpdate').fire('click'); await t.idle();
  assert.equal(el('sparkUpdateNotice').hidden, false);
  assert.match(el('sparkUpdateStatus').textContent,/newer version is active/i);
  assert.equal(t.reloads(),0);
  await el('sparkUpdateNow').fire('click'); await el('sparkUpdateNow').fire('click');
  assert.equal(t.reloads(),1);
});

test('returning repeatedly to an open tab does not poll the network for each focus; manual check remains immediate', async()=>{
  const t = await tab(), atLoad=t.updates();
  await t.doc.fire('visibilitychange'); await t.doc.fire('visibilitychange'); await t.idle();
  assert.equal(t.updates(),atLoad);
  await t.el('sparkCheckUpdate').fire('click'); await t.idle();
  assert.equal(t.updates(),atLoad+1);
  t.wait(10*60*1000);
  let release; t.onUpdate(()=>new Promise(resolve=>{release=resolve;}));
  await t.doc.fire('visibilitychange'); await t.doc.fire('visibilitychange'); await t.page.fire('online');
  assert.equal(t.updates(),atLoad+2);
  release(); await t.idle();
});

test('identical build artifacts under the default locale and an ASCII environment',()=>{
  const dest=mkdtempSync(join(tmpdir(),'spark-locale-build-'));
  try {
    for(const entry of ['VERSION','CHANGELOG.md','build.py','manifest.webmanifest','404.html','_headers','_redirects','index.html','sw.js','src','assets']) {
      cpSync(join(root,entry),join(dest,entry),{recursive:true});
    }
    const build=env=>{const r=spawnSync('python3',['build.py'],{cwd:dest,encoding:'utf8',env:{...process.env,...env}}); assert.equal(r.status,0,r.stderr);};
    const files=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(d,e.name)):[join(d,e.name)]);
    const snapshot=()=>files(join(dest,'out')).sort().map(p=>readFileSync(p));
    build({PYTHONUTF8:'1'}); const expected=snapshot();
    build({LC_ALL:'C',PYTHONUTF8:'0',PYTHONCOERCECLOCALE:'0'});
    assert.deepEqual(snapshot(),expected);
  } finally { rmSync(dest,{recursive:true,force:true}); }
});
