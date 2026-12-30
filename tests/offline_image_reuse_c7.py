"""Measure actual server requests during a SPARK update, not an estimated speedup.

Run after python3 build.py. An optional --previous <older out/> exercises the
real previous worker. All data is synthetic, origins are localhost-only.
"""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from threading import Thread
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CACHED_IMAGE = 'assets/spark-app-icon-192.png'
MISSING = 'assets/spark-mark-64.png'


def test_reuse(previous, directory):
    # This fixture is a fresh, distinct revision of the exact candidate code.
    repo = directory / 'candidate'
    shutil.copytree(ROOT, repo, ignore=shutil.ignore_patterns('.git', 'out', '__pycache__'))
    subprocess.run(['python3', 'build.py'], cwd=repo, check=True)
    ready = repo / 'out'
    baseline = Path(previous) if previous else ROOT / 'out'
    assert baseline.is_dir()
    # Make the worker byte-different even in the current->current exercise.
    src = repo / 'sw.js'
    src.write_text('// Offline image reuse integration fixture\n' + src.read_text())
    subprocess.run(['python3', 'build.py'], cwd=repo, check=True)
    images = {p.relative_to(ready).as_posix():p.stat().st_size for p in (ready/'assets').iterdir()}
    # A share card is not part of the actual worker's public offline shell.
    images.pop('assets/share.jpg', None)

    state = {'path': baseline, 'change':False, 'log':[]}

    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, *_): pass

        def do_GET(self):
            path = urlparse(self.path).path.removeprefix('/spark/')
            state['log'].append(path)
            if path not in ('','index.html') and ('..' in Path(path).parts or path.startswith('/')):
                self.send_error(404); return
            file = state['path'] / (path or 'index.html')
            if not file.is_file():
                self.send_error(404); return
            content = file.read_bytes()
            # Same-origin, same URL, real successful but wrong response bytes.
            if path == CACHED_IMAGE and state['change']:
                content = (state['path'] / MISSING).read_bytes()
            self.send_response(200)
            mime = 'application/javascript' if path.endswith('.js') else self.guess_type(str(file))
            self.send_header('Content-Type', mime)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(content)))
            self.end_headers(); self.wfile.write(content)

    with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        url=f'http://127.0.0.1:{server.server_port}/spark/'
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
            # Existing release, intact cached images.
            for scenario in ('intact','missing','bad-network','changed-image'):
                if scenario == 'changed-image':
                    # The next release deliberately changes a public image. Its
                    # digest differs, so it must be downloaded, not copied.
                    shutil.copyfile(repo/'assets'/Path(MISSING).name, repo/'assets'/Path(CACHED_IMAGE).name)
                    subprocess.run(['python3','build.py'],cwd=repo,check=True)
                state.update(path=baseline, change=False)
                ctx=browser.new_context()
                pg=ctx.new_page();pg.goto(url)
                pg.wait_for_function('!!navigator.serviceWorker.controller')
                old = pg.evaluate("caches.keys().then(keys=>keys.find(k=>k.startsWith('spark-shell:%2Fspark%2F:')))")
                assert old
                if scenario in ('missing','bad-network'):
                    name = MISSING if scenario=='missing' else CACHED_IMAGE
                    assert pg.evaluate('async ([key,path])=>(await caches.open(key)).delete(new URL(path,location.href))',
                                       [old,name])
                state.update(path=ready,change=scenario=='bad-network')
                state['log'].clear()
                status = pg.evaluate("""async () => {
                  const reg=await navigator.serviceWorker.getRegistration();
                  return await new Promise((resolve,reject)=>{
                    const timer=setTimeout(()=>reject(new Error('worker install timeout')),15000);
                    reg.addEventListener('updatefound',()=>{
                      const worker=reg.installing;
                      worker.addEventListener('statechange',()=>{
                        if (['installed','redundant'].includes(worker.state)) {
                          clearTimeout(timer);resolve(worker.state);
                        }
                      });
                    },{once:true});
                    reg.update().catch(reject);
                  });
                }""")
                from_net = [n for n in list(state['log']) if n in images]
                if scenario=='bad-network':
                    assert status == 'redundant', status
                    assert pg.evaluate('k=>caches.has(k)',old)
                    assert not pg.evaluate('navigator.serviceWorker.getRegistration().then(r=>Boolean(r.waiting))')
                    print('Failed integrity fallback refused; original worker and cache preserved.', flush=True)
                else:
                    assert status == 'installed', status
                    expected = {'intact':[], 'missing':[MISSING], 'changed-image':[CACHED_IMAGE]}[scenario]
                    assert sorted(from_net) == sorted(expected),(scenario,from_net)
                    live = pg.evaluate('async(key)=>(await caches.keys()).find(k=>k!==key&&k.startsWith("spark-shell:%2Fspark%2F:"))',old)
                    assert live and live!=old
                    # Check all ten image bodies, not just entry names.
                    found=pg.evaluate("""async ([key,images]) => {
                      const cache=await caches.open(key), out={};
                      for (const name of images) {
                        const res=await cache.match(new URL(name,location.href));
                        const sum=await crypto.subtle.digest('SHA-256',await res.arrayBuffer());
                        out[name]=[...new Uint8Array(sum)].map(x=>x.toString(16).padStart(2,'0')).join('');
                      }
                      return out;
                    }""",[live,list(images)])
                    from hashlib import sha256
                    assert found == {k:sha256((ready/k).read_bytes()).hexdigest() for k in images}
                    print(f'{scenario}: {len(from_net)}/{len(images)} image requests; '
                          f'{sum((ready/p).stat().st_size for p in from_net)} image bytes fetched; offline bodies verified.',flush=True)
                ctx.close()
            browser.close()


if __name__ == '__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--previous',type=Path,help='Optional independently built previous out directory')
    ns=args.parse_args()
    with tempfile.TemporaryDirectory() as d:
        test_reuse(ns.previous,Path(d))
