"""Today recommendations, Explore practice launch, and return-focus regressions.
Run against the isolated build: python3 build.py && python3 tests/everyday_tools_sprint1.py
An installed Chromium may be selected using CHROMIUM_EXECUTABLE.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check(browser, url, width):
    context = browser.new_context(viewport={"width": width, "height": 850},
                                  has_touch=width < 700, reduced_motion="reduce")
    try:
        page = context.new_page()
        page.goto(url)
        dashboard = page.locator('#view-dashboard')
        expect(dashboard).to_be_visible()
        # Save a real Focus preference. Merely asking for a suggestion must not overwrite it.
        dashboard.locator('.daily-tools [data-view=focus]').click()
        page.locator('#view-focus [data-minutes="45"]').click()
        page.locator('#topbar .brand').click()
        chooser = dashboard.locator('.pause-room-more')
        chooser.locator(':scope > summary').click()
        go = chooser.locator('#sparkPauseGo')
        chooser.locator('[data-pause-choice=focus]').click()
        chooser.locator('#sparkNeedTime').select_option('5')
        expect(chooser.locator('#sparkPauseResultText')).to_contain_text('5 min')
        go.click()
        expect(page.locator('#view-focus [data-minutes="45"]')).to_have_attribute('aria-pressed', 'true')
        assert page.evaluate('!focusTimerId')
        page.locator('#topbar .brand').click()
        if not chooser.evaluate('el => el.open'):
            chooser.locator(':scope > summary').click()
        # Some browsers do not move focus on pointer activation. The dialog must
        # remember the actual launcher rather than whichever control was last focused.
        go.evaluate("""el => el.addEventListener('mousedown', e => e.preventDefault())""")
        for choice, dialog, name in [('unload', '#sparkToolDialog', 'Put a worry'),
                                     ('energy', '#sparkToolDialog', 'Choose one small'),
                                     ('calm', '#mindfulDialog', 'Senses')]:
            source = chooser.locator('[data-pause-choice=' + choice + ']')
            source.click()
            source.focus()
            go.click()
            panel = page.locator(dialog)
            expect(panel).to_be_visible()
            expect(panel).to_contain_text(name)
            if choice == 'calm':
                expect(panel).to_have_attribute('data-session','ready')
                expect(panel.locator('#mindfulTime')).to_have_text('05:00')
            else:
                field = panel.locator('textarea')
                field.fill('Temporary practice note')
            page.keyboard.press('Escape')
            expect(panel).not_to_be_visible()
            expect(go).to_be_focused()
        chooser.locator('[data-pause-choice=unload]').click()
        go.click()
        expect(page.locator('#sparkToolDialog textarea')).to_have_value('')
        page.locator('#sparkToolClose').click()
        expect(go).to_be_focused()
        dashboard.locator('.pause-room-foot [data-view=explore]').click()
        card = page.locator('#view-explore [data-spark-tool=worry]')
        card.click()
        expect(page.locator('#sparkToolDialog')).to_be_visible()
        page.keyboard.press('Escape')
        expect(card).to_be_focused()
        card.focus()
        mindful = page.locator('#mindfulOpen')
        mindful.evaluate("el => el.addEventListener('mousedown', e => e.preventDefault())")
        mindful.click()
        expect(page.locator('#mindfulDialog')).to_be_visible()
        page.keyboard.press('Escape')
        expect(mindful).to_be_focused()
        assert page.evaluate('!focusTimerId')
    finally:
        context.close()


if __name__ == '__main__':
    out = Path(__file__).resolve().parents[1] / 'out'
    assert (out / 'index.html').is_file(), 'Run build.py first'
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=out)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'))
                for width in [390, 1280]:
                    check(browser, f'http://127.0.0.1:{server.server_port}', width)
                    print(f'PASS Today + Explore tool flows at {width}px')
                browser.close()
        finally:
            server.shutdown()
