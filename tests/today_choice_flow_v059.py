"""Isolated browser check for the Today chooser; run after build.py."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(browser, url, width, contrast):
    context = browser.new_context(viewport={'width': width, 'height': 820}, reduced_motion='reduce',
                                  forced_colors='active' if contrast else 'none')
    try:
        page = context.new_page()
        page.goto(url)
        room = page.locator('#view-dashboard .pause-room-more')
        summary = room.locator(':scope > summary')
        summary.focus()
        page.keyboard.press('Enter')
        direct = room.locator('.pause-room-choices')
        match = room.locator('.spark-pause')
        title = room.locator('#sparkPauseTitle')
        quick = room.locator('#todayPickToggle')
        shortcut = room.get_by_role('button', name='Choose by time', include_hidden=True)
        expect(quick).to_be_visible()
        expect(match).to_be_visible()
        assert direct.locator('.pause-room-grid button').count() == 6
        if width >= 1024:
            left, right = direct.bounding_box(), match.bounding_box()
            assert right['x'] >= left['x'] + left['width'] and abs(left['y']-right['y']) < 5
            expect(room.locator('.today-time-shortcut')).to_be_hidden()
        else:
            expect(shortcut).to_be_visible()
            assert shortcut.bounding_box()['height'] >= 44
            # Verify the icon references a real sprite entry.
            assert shortcut.locator('use').evaluate("(u) => !!document.querySelector(u.getAttribute('href'))")
            state = page.evaluate("() => [location.href, JSON.stringify(localStorage),JSON.stringify(sessionStorage)]")
            shortcut.focus()
            page.keyboard.press('Enter')
            expect(title).to_be_focused()
            pos = title.bounding_box()
            assert 0 < pos['y'] < 310 and pos['y']+pos['height'] < 820, pos
            expect(room.locator('#sparkPauseResult')).to_be_hidden()
            assert room.locator('[data-pause-choice][aria-pressed=true]').count() == 0
            assert state == page.evaluate("() => [location.href, JSON.stringify(localStorage),JSON.stringify(sessionStorage)]")
            page.keyboard.press('Tab')
            expect(room.locator('[data-pause-choice=calm]')).to_be_focused()
        # Explicit selection still uses the original recommendation flow.
        room.locator('#sparkNeedTime').select_option('5')
        room.locator('[data-pause-choice=focus]').click()
        expect(room.locator('#sparkPauseResult')).to_be_visible()
        expect(room.locator('[data-pause-choice=focus]')).to_have_attribute('aria-pressed','true')
        quick.click()
        expect(room.locator('#todayPickPanel')).to_be_visible()
        quick.click()
        expect(room.locator('#todayPickPanel')).to_be_hidden()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        print(f'PASS Today choice flow {width}px, forced colors {contrast}')
    finally:
        context.close()


if __name__ == '__main__':
    out = Path(__file__).resolve().parents[1] / 'out'
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(out))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'))
        try:
            for width in (320,390,700,1024,1440):
                check(browser, f'http://127.0.0.1:{server.server_port}', width, width == 320)
        finally:
            browser.close()
            server.shutdown()
