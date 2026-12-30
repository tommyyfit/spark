"""Focus duration locks without delay; timer ticks do not mutate unrelated controls.

Build the app first (python3 build.py); set SPARK_CHROMIUM for a local Chromium.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread

from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check(pw, output, report_only=False):
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=output)) as srv:
        Thread(target=srv.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("SPARK_CHROMIUM") or shutil.which("chromium"))
        try:
            page = browser.new_page(reduced_motion="reduce")
            page.goto(f"http://127.0.0.1:{srv.server_port}/")
            page.locator('#view-dashboard .daily-tools [data-view="focus"]').click()
            page.locator('.focus-duration[data-minutes="15"]').click()
            page.clock.install()
            page.clock.pause_at(page.evaluate("new Date(Date.now()+300).toISOString()"))
            initial = page.evaluate("""() => {
              document.querySelector('#startFocus').click();
              const row = document.querySelector('.focus-duration-row');
              const buttons = [...row.querySelectorAll('button')];
              window.durationWrites = [];
              const observer = new MutationObserver(changes => {
                for (const change of changes) durationWrites.push(change.attributeName);
              });
              observer.observe(row, {subtree: true, attributes: true, attributeFilter:['class','aria-pressed','disabled']});
              return buttons.map(b => b.disabled);
            }""")
            page.clock.run_for(3100)
            during = page.locator('#focusTimer').text_content()
            writes = page.evaluate("durationWrites.length")
            after = page.evaluate("""() => {
              document.querySelector('#startFocus').click();
              return [...document.querySelectorAll('.focus-duration')].map(b => b.disabled);
            }""")
            paused = page.locator('#focusTimer').text_content()
            page.clock.run_for(2000)
            assert paused == during == page.locator('#focusTimer').text_content() == '14:57'
            assert after == [False]*4
            assert page.locator('.focus-duration[data-minutes="15"]').get_attribute('aria-pressed') == 'true'
            page.evaluate("document.querySelector('#startFocus').click()")
            page.evaluate("showView('explore')")
            page.clock.run_for(2000)
            assert page.locator('#focusTimer').text_content() == paused
            assert page.evaluate("!focusTimerId"), 'Leaving Focus must pause the sprint'
            print(f'4 duration controls, disabled at start: {sum(initial)}/4; attribute mutations across 3 ticks: {writes}; paused and retained {paused}.')
            if not report_only:
                assert initial == [True]*4, 'Duration must lock during the Start event, not at the next tick'
                assert writes == 0, 'Only the clock/progress, not the duration options, should update while counting down'
        finally:
            browser.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        check(pw, Path(__file__).resolve().parents[1] / 'out')
