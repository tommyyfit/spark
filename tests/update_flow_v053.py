"""Real browser two-release PWA update, including data retention and extra-tab safety."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import shutil
import tempfile
import subprocess
import os
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
CURRENT = (ROOT / 'VERSION').read_text().strip()
NEXT = '.'.join(CURRENT.split('.')[:-1] + [str(int(CURRENT.split('.')[-1]) + 1)])

def controller(page):
    # Poll the actual browser state without CSP-prohibited eval-based waitForFunction.
    for _ in range(150):
        if page.evaluate('navigator.serviceWorker.controller !== null'): return
        page.wait_for_timeout(100)
    raise AssertionError('No service worker controller')

def main():
    with tempfile.TemporaryDirectory() as folder:
        folder = Path(folder)
        # Build a synthetic next release from identical production source.
        copy = folder / 'next'
        shutil.copytree(ROOT, copy, ignore=shutil.ignore_patterns('.git', 'out', '__pycache__'))
        (copy / 'VERSION').write_text(NEXT + '\n')
        changelog = copy / 'CHANGELOG.md'
        changelog.write_text(changelog.read_text(encoding='utf-8').replace('# Release history\n',f'# Release history\n\n## {NEXT} — 2026-12-30\n\n- Synthetic upgrade test only.\n',1),encoding='utf-8')
        subprocess.run(['python3', 'build.py'], cwd=copy, check=True)
        selected = [str(ROOT / 'out')]
        class Handler(SimpleHTTPRequestHandler):
            def __init__(self,*args,**kwargs): super().__init__(*args,directory=selected[0],**kwargs)
            def end_headers(self):
                self.send_header('Cache-Control', 'no-store')
                super().end_headers()
            def log_message(self,*args): pass
        with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
            Thread(target=server.serve_forever,daemon=True).start()
            url=f'http://127.0.0.1:{server.server_port}/'
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
                ctx=browser.new_context(viewport={'width':390,'height':820})
                page=ctx.new_page()
                page.goto(url)
                controller(page)
                expect(page.locator('#sparkUpdateNotice')).to_be_hidden()
                page.locator('.today-journal').click()
                page.locator('#journalText').fill('Synthetic update retention test')
                page.locator('#journalSave').click()
                page.locator('#journalClose').click()
                other=ctx.new_page()
                other.goto(url)
                controller(other)
                selected[0]=str(copy/'out')
                page.reload()
                expect(page.locator('#sparkUpdateNotice')).to_be_visible(timeout=20000)
                assert page.locator('meta[name=application-version]').get_attribute('content') == CURRENT
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                page.screenshot(path='/tmp/spark053-update-mobile.png')
                page.locator('#sparkUpdateLater').click()
                expect(page.locator('#sparkUpdateNotice')).to_be_hidden()
                page.locator('.mobile-nav [data-view=settings]').click()
                page.locator('#sparkCheckUpdate').click()
                expect(page.locator('#sparkUpdateNotice')).to_be_visible()
                page.locator('#sparkUpdateNow').click()
                expect(page.locator('#sparkUpdateStatus')).to_contain_text('Close other SPARK tabs',timeout=15000)
                assert page.locator('meta[name=application-version]').get_attribute('content') == CURRENT
                other.close()
                page.locator('#sparkUpdateNow').click()
                try:
                    expect(page.locator('meta[name=application-version]')).to_have_attribute('content',NEXT,timeout=20000)
                except Exception:
                    print('DIAG',page.evaluate('navigator.serviceWorker.getRegistration().then(r=>({waiting:r.waiting?.state,active:r.active?.state,installing:r.installing?.state,controller:navigator.serviceWorker.controller?.state}))'),flush=True)
                    raise
                expect(page.locator('#sparkUpdateNotice')).to_be_hidden()
                page.locator('.mobile-nav [data-view=dashboard]').click()
                page.locator('.today-journal').click()
                expect(page.locator('#journalList')).to_contain_text('Synthetic update retention test')
                page.locator('#journalClose').click()
                ctx.set_offline(True)
                page.reload()
                expect(page.locator('meta[name=application-version]')).to_have_attribute('content',NEXT)
                ctx.close()
                browser.close()
            server.shutdown()
    print('PASS: update prompt after reload, Later, manual check, multi-tab guard, approved activation, saved journal, offline reload')

if __name__ == '__main__': main()
