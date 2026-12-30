"""Real browser regression for readable reset setup and unmoving, usable session controls."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def hit_test(loc, height):
    b = loc.bounding_box()
    assert b and b['height'] >= 44 and b['y'] >= 0 and b['y']+b['height'] <= height, b
    assert loc.evaluate("""el=> {
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }"""), b
    return b


def check(browser, url, width, height, motion):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              has_touch=width<=420, is_mobile=width<=420,
                              reduced_motion=motion)
    try:
        page=ctx.new_page()
        page.clock.install()
        page.goto(url)
        page.locator('#view-dashboard .today-tool-mark.tool-breathe').click()
        view=page.locator('#view-reset')
        start, stop, dial = [view.locator(sel) for sel in ('#startBreathing','#endBreathing','#breathOrb')]
        duration=view.locator('.duration')
        safety=view.locator('.spark-breath-safety')
        phase=view.locator('#breathPhase')
        timer=view.locator('#breathCount')
        saved=page.evaluate('state.resetSeconds')
        assert timer.evaluate("e=>!!e.closest('#breathOrb')")
        assert safety.evaluate("""e=>!!(e.compareDocumentPosition(document.getElementById('startBreathing'))&Node.DOCUMENT_POSITION_FOLLOWING)""")
        expect(safety).to_contain_text('If you feel dizzy or uncomfortable, stop and breathe normally.')
        expect(safety).to_contain_text('never while driving')
        for d in duration.all():
            d.click()
            expect(d).to_have_attribute('aria-pressed','true')
            n=int(d.get_attribute('data-seconds'))
            expect(timer).to_have_text(f'{n} seconds' if n<60 else f'{n//60} minute'+('s' if n>60 else ''))
        duration.first.click()
        page.evaluate('window.scrollTo(0,0)')
        page.mouse.move(2,2)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        before=hit_test(start,height)
        assert stop.is_hidden()
        start.click()
        expect(dial).to_have_attribute('data-state','running')
        expect(phase).to_have_text('Breathe in')
        expect(start).to_have_text('Pause reset')
        for d in duration.all(): assert d.is_disabled()
        active=hit_test(start,height)
        stopped=hit_test(stop,height)
        assert all(abs(active[k]-before[k])<=1 for k in ('x','y','width','height')), (width,before,active)
        if motion=='reduce':
            assert dial.evaluate("el=>getComputedStyle(el,'::before').animationName") == 'none'
        assert timer.evaluate("el=>parseFloat(getComputedStyle(el).fontSize)")>=13
        page.clock.fast_forward(5500)
        expect(phase).to_have_text('Breathe out')
        after=hit_test(stop,height)
        assert all(abs(after[k]-stopped[k])<=1 for k in ('x','y','width','height')), (width,stopped,after)
        start.click()
        expect(dial).to_have_attribute('data-state','paused')
        expect(start).to_have_text('Resume reset')
        paused=hit_test(stop,height)
        assert all(abs(paused[k]-stopped[k])<=1 for k in ('x','y','width','height')), (width,stopped,paused)
        start.click()
        expect(dial).to_have_attribute('data-state','running')
        stop.click()
        expect(phase).to_have_text('Stopped')
        expect(start).to_be_focused()
        assert page.evaluate('state.resetSeconds')==saved
        assert stop.is_hidden()
        # A completed short reset still increments the original counter exactly once.
        start.click()
        page.clock.fast_forward(31_000)
        expect(dial).to_have_attribute('data-state','complete')
        expect(timer).to_have_text('Complete')
        assert page.evaluate('state.resetSeconds')==saved+30
        page.clock.fast_forward(31_000)
        assert page.evaluate('state.resetSeconds')==saved+30
        # Navigating away while active still cancels without recording.
        start.click()
        view.locator('.back').click()
        assert page.evaluate('!breathInProgress()')
        assert page.evaluate('state.resetSeconds')==saved+30
        print(f'{width}×{height} {motion}: unobstructed Start/Stop, stable controls, timer, pause/resume, safe cancel, one completion')
    finally:
        ctx.close()


if __name__ == '__main__':
    out=Path(__file__).resolve().parents[1]/'out'
    assert (out/'index.html').is_file(), 'Run build.py first'
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=out)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'),args=['--no-sandbox'])
                for size in [(320,568,'no-preference'), (320,640,'reduce'), (390,844,'no-preference'), (700,820,'reduce'), (1360,820,'reduce')]:
                    check(browser,f'http://127.0.0.1:{server.server_port}',*size)
                browser.close()
        finally:
            server.shutdown()
