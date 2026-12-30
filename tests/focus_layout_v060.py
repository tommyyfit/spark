"""Focus controls visible, coherent and functional; no changes to session semantics."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(browser, url, width, height, forced_colors=False):
    context = browser.new_context(viewport={'width': width, 'height': height},
                                  reduced_motion='reduce',
                                  forced_colors='active' if forced_colors else 'none')
    try:
        page = context.new_page()
        page.goto(url)
        page.locator('#view-dashboard .daily-tools [data-view="focus"]').click()
        view = page.locator('#view-focus')
        start = view.locator('#startFocus')
        reset = view.locator('#resetFocus')
        progress = view.locator('#focusProgressTrack')
        duration = view.locator('.focus-duration[data-minutes="15"]')
        audio = view.locator('#focusAudioToggle')
        time = view.locator('#focusTimer')
        def check_action(label):
            expect(start).to_have_attribute('aria-label', label)
            css = start.evaluate("""el => {
                const s=getComputedStyle(el,'::after');
                return {text:s.content,size:parseFloat(s.fontSize),display:s.display};
            }""")
            assert css['size'] >= 13 and css['display'] != 'none', css
            # Browser returns either a resolved string or attr(...) in computed style,
            # depending on CSS implementation. No CSS play-triangle pseudo remains.
            assert css['text'] in (f'"{label}"','attr(aria-label)'), css
            assert start.locator('svg:visible').count() == 1
        check_action('Start focus sprint')
        # Timer progress and Reset must be adjacent to the primary session controls,
        # not below sound settings, and visible above phone navigation.
        a,r,p,s = map(lambda x:x.bounding_box(), (start,reset,progress,audio))
        assert a['width']>=44 and a['height']>=44 and r['width']>=44 and r['height']>=44
        assert abs(a['y']-r['y']) < 2 and a['x']+a['width'] <= r['x']+1
        assert p['y'] > time.bounding_box()['y'] and p['y']+p['height'] < a['y']
        if width < 850:
            assert r['y']+r['height'] < s['y']
            mobile = page.locator('.mobile-nav:visible')
            if mobile.count():
                assert r['y']+r['height'] < mobile.first.bounding_box()['y']
        else:
            assert r['x']+r['width'] < s['x']
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        controls = view.locator('.focus-duration, .soundscape, .v26-ambient-options button')
        for control in controls.all():
            box = control.bounding_box()
            assert box and min(box['width'],box['height']) >= 44, (width,box)
        duration.click()
        expect(time).to_have_text('15:00')
        # Keyboard order follows the visible session action cluster.
        start.focus()
        page.keyboard.press('Tab')
        expect(reset).to_be_focused()
        page.keyboard.press('Tab')
        expect(audio).to_be_focused()
        page.clock.install()
        page.clock.pause_at(page.evaluate("new Date(Date.now()+300).toISOString()"))
        start.focus()
        page.keyboard.press('Enter')
        check_action('Pause focus sprint')
        expect(duration).to_be_disabled()
        page.clock.run_for(3100)
        expect(time).to_have_text('14:57')
        assert page.evaluate("document.getElementById('focusProgressTrack').getAttribute('aria-valuenow')") in ('0','1')
        start.click()
        check_action('Resume focus sprint')
        # Pause retains time and leaves its action ready; reset is accessible.
        expect(time).to_have_text('14:57')
        reset.click()
        check_action('Start focus sprint')
        expect(time).to_have_text('15:00')
        expect(duration).to_be_enabled()
        # The optional sound toggle continues to reflect the actual persisted setting.
        audio.click()
        expect(audio).to_have_attribute('aria-pressed','true')
        audio.click()
        expect(audio).to_have_attribute('aria-pressed','false')
        # Rain has audio priority and prevents selecting overlapping soundscapes.
        view.locator('[data-v26-ambient="rain"]').click()
        for control in view.locator('.soundscape').all():
            expect(control).to_be_disabled()
        view.locator('[data-v26-ambient="minimal"]').click()
        start.click()
        expect(view.locator('.focus-duration-row')).to_be_hidden()
        check_action('Pause focus sprint')
        start.click()
        expect(view.locator('.focus-duration-row')).to_be_visible()
        expect(reset).to_be_visible()
        print(f'PASS focus layout and actions {width}x{height}, high contrast {forced_colors}')
    finally:
        context.close()


if __name__ == '__main__':
    out = Path(__file__).resolve().parents[1] / 'out'
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(out))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or os.environ.get('SPARK_CHROMIUM'))
        try:
            for width,height in [(320,640),(390,844),(700,800),(900,900),(1024,768),(1440,900)]:
                check(browser,f'http://127.0.0.1:{server.server_port}',width,height,width == 320)
        finally:
            browser.close()
            server.shutdown()
