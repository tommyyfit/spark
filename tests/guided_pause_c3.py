"""Browser regression for Guided Pause. Build first; CHROMIUM_EXECUTABLE is optional."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check(browser, url, width, height):
    ctx = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    try:
        page = ctx.new_page()
        page.goto(url)
        opener = page.locator('#pauseRoomStart')
        opener.click()
        dlg = page.locator('#mindfulDialog')
        primary, stop = dlg.locator('#mindfulStart'), dlg.locator('#mindfulReset')
        picker = dlg.locator('.practice-picker')
        summary = picker.locator('summary')
        expect(dlg).to_have_attribute('data-session','running')
        expect(picker).not_to_be_visible()
        for button in (primary, stop):
            b = button.bounding_box()
            assert 0 < b['y'] and b['y']+b['height'] <= height and b['height'] >= 44, (width, b)
        assert stop.evaluate("""e=>!!(e.compareDocumentPosition(document.getElementById('pauseSound')) & Node.DOCUMENT_POSITION_FOLLOWING)""")
        primary.click()
        expect(primary).to_have_text('Resume')
        expect(dlg).to_have_attribute('data-session','paused')
        primary.click()
        expect(dlg).to_have_attribute('data-session','running')
        stop.click()
        expect(primary).to_be_focused()
        expect(dlg).to_have_attribute('data-session','ready')
        expect(summary).to_contain_text('Senses')
        expect(dlg.locator('.spark-tool-intro')).to_contain_text('Skip this while driving')
        dlg.evaluate('e=>e.scrollTop=0')
        b=primary.bounding_box()
        assert b['y']+b['height'] <= height, (width, b)
        assert not picker.evaluate('e=>e.open')
        assert dlg.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        summary.focus()
        page.keyboard.press('Enter')
        assert picker.evaluate('e=>e.open')
        modes = dlg.locator('#mindfulModes label')
        assert modes.count() == 7
        for label in modes.all():
            label.click()
            assert label.locator('input').is_checked()
            expect(summary.locator('strong')).to_have_text(label.inner_text().strip())
        summary.click()
        assert not picker.evaluate('e=>e.open')
        durations = dlg.locator('#mindfulDurations label')
        assert durations.count()==5
        for label in durations.all():
            label.click()
            seconds=int(label.locator('input').get_attribute('value'))
            expect(dlg.locator('#mindfulTime')).to_have_text(f'{seconds // 60:02d}:00')
            assert label.bounding_box()['height'] >= 44
        primary.click()
        expect(dlg.locator('#mindfulPromptTitle')).to_have_text('A quiet moment')
        expect(dlg.locator('#pauseSound')).to_be_visible()
        page.keyboard.press('Escape')
        expect(dlg).not_to_be_visible()
        expect(opener).to_be_focused()
        print(f'{width}×{height}: running controls + setup start on first screen; 7 practices, 5 times, pause/resume, close/focus OK')
    finally:
        ctx.close()


if __name__ == '__main__':
    out = Path(__file__).resolve().parents[1] / 'out'
    assert (out/'index.html').is_file(), 'Run build.py first'
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet,directory=out)) as srv:
        Thread(target=srv.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'), args=['--no-sandbox'])
                for size in [(320,640),(390,844),(1360,820)]:
                    check(browser,f'http://127.0.0.1:{srv.server_port}',*size)
                browser.close()
        finally:
            srv.shutdown()
