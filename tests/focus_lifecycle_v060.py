"""Focus deadline/pause races and audio shutdown (Chromium).

Run python build.py then SPARK_CHROMIUM=/path/to/chromium python tests/focus_lifecycle_v060.py.
The controlled wall-clock jump models a delayed interval callback in a real browser;
the visibility event is simulated because headless Chromium keeps tabs visible.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass


def app(browser, url):
    page = browser.new_page(reduced_motion="reduce")
    page.goto(url)
    page.locator('#view-dashboard .daily-tools [data-view="focus"]').click()
    page.clock.install()
    page.clock.pause_at(page.evaluate("new Date(Date.now()+300).toISOString()"))
    if not page.evaluate('state.sound'):
        page.evaluate("document.querySelector('#focusAudioToggle').click()")
    return page


def jump_to_deadline(page):
    page.clock.set_system_time(page.evaluate("new Date(focusDeadline+1).toISOString()"))


def details(page):
    return page.evaluate("""() => ({
      sessions: state.focusSessions, timer: !!focusTimerId,
      audio: focusAudioNodes.length, completing: focusCompleting,
      label: $('#startFocus').getAttribute('aria-label'),
      seconds: focusSeconds, time: $('#focusTimer').textContent,
      status: $('#focusStatus').textContent
    })""")


def check(pw, output, report_only=False):
    browser = pw.chromium.launch(executable_path=os.getenv("SPARK_CHROMIUM") or shutil.which("chromium"))
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=output)) as srv:
        Thread(target=srv.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{srv.server_port}/"
        try:
            page = app(browser, url)
            before = details(page)["sessions"]
            page.evaluate("document.querySelector('#startFocus').click()")
            active = details(page)
            assert active['audio'] > 0 and active['timer']
            jump_to_deadline(page)
            page.evaluate("""() => {
              Object.defineProperty(document,'hidden',{value:true, configurable:true});
              Object.defineProperty(document,'visibilityState',{value:'hidden', configurable:true});
              document.dispatchEvent(new Event('visibilitychange'));
            }""")
            hidden = details(page)
            print("Hidden near deadline:", hidden)
            assert hidden['audio'] == 0 and not hidden['timer']
            if not report_only:
                assert hidden['sessions'] == before and not hidden['completing']
                assert hidden['seconds'] >= 1
                page.evaluate("""() => {
                  delete document.hidden; delete document.visibilityState;
                  document.dispatchEvent(new Event('visibilitychange'));
                }""")
                page.evaluate("document.querySelector('#startFocus').click()")
                assert details(page)['timer']
                page.clock.run_for(1250)
                assert details(page)['sessions'] == before+1
                assert not details(page)['timer'] and details(page)['audio'] == 0
            page.close()

            page = app(browser, url)
            before = details(page)["sessions"]
            page.evaluate("document.querySelector('#startFocus').click()")
            jump_to_deadline(page)
            page.evaluate("tickFocus()")
            completed = details(page)
            assert completed['sessions'] == before+1 and completed['completing']
            page.evaluate("""() => {
              document.querySelector('#resetFocus').click();
              document.querySelector('#startFocus').click();
            }""")
            fresh = details(page)
            assert fresh['timer'] and fresh['label'] == 'Pause focus sprint'
            page.clock.run_for(750)
            race = details(page)
            print("New sprint after previous completion callback:", race)
            if not report_only:
                assert race['timer'] and race['audio'] > 0
                assert race['label'] == 'Pause focus sprint'
                assert race['status'].startswith('Stay with one thing')
                assert race['sessions'] == before+1
            page.evaluate("showView('explore')")
            stopped = details(page)
            assert not stopped['timer'] and stopped['audio'] == 0
            assert stopped['sessions'] == before+1
            page.evaluate("showView('reset')")
            breath_before = page.evaluate('state.resetSeconds')
            page.evaluate("document.querySelector('#startBreathing').click()")
            page.clock.run_for(5250)
            assert page.locator('#breathPhase').text_content() == 'Breathe out'
            page.evaluate("document.querySelector('#startBreathing').click()")
            assert page.locator('#breathPhase').text_content() == 'Paused'
            page.clock.run_for(120000)
            assert page.evaluate('state.resetSeconds') == breath_before
            page.evaluate("showView('explore')")
            assert page.evaluate('!breathInProgress()')
            assert page.evaluate('state.resetSeconds') == breath_before
            print("Leaving Focus clears Web Audio and interval; pausing and leaving Breathing saves no unfinished reset.")
            page.close()
        finally:
            browser.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        check(pw, Path(__file__).resolve().parents[1] / 'out')
