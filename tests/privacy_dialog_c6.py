"""Read-only privacy room: actual keyboard, touch-sized viewport and focus checks.
Build first; then CHROMIUM_EXECUTABLE=/path/to/chrome python tests/privacy_dialog_c6.py.
Runs against a fresh synthetic browser profile. No external link is opened.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread
from playwright.sync_api import sync_playwright, expect


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check(browser, url, width, height):
    ctx = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    try:
        page = ctx.new_page()
        page.set_default_timeout(6000)
        page_errors = []
        page.on('pageerror', lambda error: page_errors.append(str(error)))
        page.goto(url + '#/settings')
        opener = page.locator('#view-settings [data-spark-tool="sources"]')
        opener.click()
        room = page.get_by_role('dialog', name='Privacy & sources', exact=True)
        expect(room).to_be_visible()
        expect(room.get_by_role('heading', name='Privacy & sources', exact=True)).to_be_focused()
        expect(room.locator('.spark-tool-intro')).to_contain_text('not encrypted')
        expect(room.locator('dl dt')).to_have_text(['In a practice', 'In this tab', 'In this browser', 'In a download'])
        assert room.evaluate('d => d.scrollWidth <= d.clientWidth + 1')
        # Preserve evidence links and their isolation without contacting external services.
        research = room.locator('.spark-privacy-block').filter(has=page.get_by_role('heading',name='What the research says'))
        urls = research.locator('a').evaluate_all("aa => aa.map(a => [a.href,a.target,a.rel])")
        assert len(urls)==6 and len({u for u, _, _ in urls})==6
        assert all(u.startswith('https://') and target=='_blank' and 'noopener' in rel for u,target,rel in urls)
        # Native scrolling at 320px must not hide the sticky close button.
        room.evaluate('d => {d.scrollTop=d.scrollHeight}')
        assert room.evaluate('d => d.scrollTop>0')
        close=room.locator('#sparkToolClose')
        assert close.evaluate("""b=>{const r=b.getBoundingClientRect();
            return r.width>=44 && r.height>=44 && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}""")
        page.keyboard.press('Escape')
        expect(room).not_to_be_visible()
        expect(opener).to_be_focused()
        opener.click()
        expect(room).to_be_visible()
        page.mouse.click(2,2)
        expect(room).not_to_be_visible()
        expect(opener).to_be_focused()
        assert not page_errors, page_errors
    finally:
        ctx.close()


if __name__ == '__main__':
    root=Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'out'))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or shutil.which('chromium'))
        try:
            for w,h in ((320,640),(390,844),(1360,844)):
                check(browser,f'http://127.0.0.1:{server.server_port}/',w,h)
                print(f'PASS: privacy room {w}x{h}',flush=True)
        finally:
            browser.close()
            server.shutdown()
