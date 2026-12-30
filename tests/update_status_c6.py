"""Real localhost /spark/ update checks. HTTP 503 at first registration, then real worker and offline recovery."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
import tempfile
from threading import Event, Thread
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


def run(root, shots=None, baseline=False):
    with tempfile.TemporaryDirectory() as working:
        base = Path(working)
        (base / 'spark').symlink_to(root, target_is_directory=True)
        reject = Event()
        attempted = Event()
        reject.set()

        class Handler(SimpleHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                if urlparse(self.path).path == '/spark/sw.js':
                    attempted.set()
                    if reject.is_set():
                        self.send_error(503, 'Synthetic service outage')
                        return
                super().do_GET()

            def end_headers(self):
                self.send_header('Cache-Control', 'no-store')
                super().end_headers()

        if shots:
            shots.mkdir(parents=True, exist_ok=True)
        with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=working)) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            url = f'http://127.0.0.1:{server.server_port}/spark/#/settings'
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
                for width, height in [(390, 844), (1360, 900)]:
                    reject.set()
                    attempted.clear()
                    ctx = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
                    p = ctx.new_page()
                    p.set_default_timeout(10000)
                    p.goto(url, wait_until='load')
                    assert attempted.wait(8), 'The browser never attempted to install /spark/sw.js'
                    panel = p.locator('.settings-app')
                    check = panel.locator('#sparkCheckUpdate')
                    status = panel.locator('#sparkCheckUpdateStatus')
                    if baseline:
                        expect(check).to_be_hidden()
                        expect(status).to_be_hidden()
                    else:
                        expect(check).to_be_visible()
                        expect(status).to_contain_text('try again')
                        expect(check).to_have_attribute('aria-describedby', 'sparkCheckUpdateStatus')
                    panel.scroll_into_view_if_needed()
                    if shots:
                        p.screenshot(path=str(shots / f'{"before" if baseline else "after"}-updates-{width}.png'))
                        panel.screenshot(path=str(shots / f'{"before" if baseline else "after"}-panel-{width}.png'))
                    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    if not baseline:
                        # Keep a marker in this particular document, proving no tab reload happened on retry.
                        p.evaluate("window.c6UpdateDocument = 'synthetic-only'")
                        check.click()
                        expect(status).to_contain_text('try again')
                        expect(check).to_be_enabled()
                        reject.clear()
                        attempted.clear()
                        check.click()
                        p.wait_for_function('navigator.serviceWorker.controller !== null')
                        check.click()
                        expect(status).to_have_text('No new update found.')
                        ctx.set_offline(True)
                        expect(status).to_contain_text('You are offline')
                        check.click()
                        expect(status).to_contain_text('Reconnect')
                        ctx.set_offline(False)
                        expect(status).not_to_contain_text('offline')
                        check.click()
                        expect(status).to_have_text('No new update found.')
                        expect(check).to_be_enabled()
                        assert p.evaluate('window.c6UpdateDocument') == 'synthetic-only'
                        assert p.evaluate('navigator.serviceWorker.controller.scriptURL.endsWith("/spark/sw.js")')
                    ctx.close()
                if not baseline:
                    # Browser capability branch; this is intentionally a synthetic unsupported capability.
                    ctx = browser.new_context()
                    ctx.add_init_script('delete Navigator.prototype.serviceWorker')
                    p = ctx.new_page()
                    p.goto(url)
                    assert not p.evaluate("'serviceWorker' in navigator")
                    expect(p.locator('#sparkCheckUpdate')).to_be_hidden()
                    expect(p.locator('#sparkCheckUpdateStatus')).to_contain_text('unavailable in this browser')
                    ctx.close()
                browser.close()
            server.shutdown()
    print('BASELINE: 503 hides the update control and leaves Settings silent (390/1360).' if baseline else
          'PASS: real 503 registration failure; same-tab retry/failure and recovery without reload; online/offline/manual states; unsupported capability fallback; 390/1360px no overflow.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, default=ROOT / 'out')
    parser.add_argument('--shots', type=Path)
    parser.add_argument('--baseline', action='store_true')
    args = parser.parse_args()
    run(args.out.resolve(), args.shots, args.baseline)
