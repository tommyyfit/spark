"""Prove the five existing preferences work on large and small screens.

Build first. Run with CHROMIUM=/path/to/chromium python3 tests/personalisation_c5.py.
All data is synthetic and each case runs in an isolated browser context.
"""
import os
import shutil
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from browser import Handler, OUT


KEYS = ('GentleMode', 'Quotes', 'Notifications', 'Celebrations', 'Adaptive')
INITIAL = [True, True, False, False, True]
CHANGED = [False, False, True, True, False]


def check(browser, url, width, height):
    ctx = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.set_default_timeout(5000)
    try:
        p.goto(url)
        p.locator('.today-journal').click()
        text = f'Synthetic cycle-5 note at {width}px'
        p.locator('#journalText').fill(text)
        p.locator('#journalSave').click()
        expect(p.locator('#journalStatus')).to_contain_text('Entry saved')
        p.keyboard.press('Escape')
        note = p.evaluate('state.journalEntries')
        assert len(note) == 1 and note[0]['text'] == text
        p.evaluate("showView('settings')")
        p.locator('button[data-theme=ocean]').click()

        def select_section():
            if width >= 1000:
                p.locator('[data-settings-jump=daily]').click()
            else:
                p.locator('#sparkSettingsJump').select_option('daily')

        def values():
            return p.evaluate('[state.gentleMode, state.quotes, state.notifications, state.celebrate, state.adaptiveEnabled]')

        def inputs(vals):
            for key, value in zip(KEYS, vals):
                control = p.locator('#setting' + key)
                expect(control).to_be_checked(checked=value)
                label = p.locator('label.spark-pref-copy[for=setting' + key + ']')
                expect(label).to_be_visible()
                expect(control).to_have_accessible_name(label.locator('b').inner_text())
                expect(control).to_have_accessible_description(label.locator('small').inner_text())
                area = control.locator('..').bounding_box()
                assert min(area['width'], area['height']) >= 44,(key,area)
                assert control.locator('..').locator('.spark-pref-state').evaluate(
                    "e => getComputedStyle(e, '::before').content"
                ).strip('"') == ('On' if value else 'Off')

        select_section()
        inputs(INITIAL)
        assert values() == INITIAL
        expect(p.locator('.spark-if-gentle')).to_be_visible()
        for key in ('Quotes','Notifications','Celebrations','Adaptive'):
            p.locator('label.spark-pref-copy[for=setting' + key + '] b').click()
        assert values() == [True,False,True,True,False]
        expect(p.locator('.spark-if-gentle')).to_be_visible()
        expect(p.locator('body')).to_have_attribute('data-adaptive-mode','off')
        # Native Space, not an injected state update.
        p.locator('#settingGentleMode').focus()
        p.keyboard.press('Space')
        expect(p.locator('.spark-if-full')).to_be_visible()
        expect(p.locator('.spark-if-gentle')).not_to_be_visible()
        inputs(CHANGED)
        assert values() == CHANGED
        p.reload()
        expect(p.locator('body')).to_have_attribute('data-theme','ocean')
        select_section()
        inputs(CHANGED)
        assert values() == CHANGED and p.evaluate('state.journalEntries') == note
        # Turning Gentle mode back on suppresses feedback, not stored consent.
        p.locator('label.spark-pref-copy[for=settingGentleMode] b').click()
        inputs([True,False,True,True,False])
        expect(p.locator('.spark-if-gentle')).to_be_visible()
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth') and not errors, errors
    finally:
        ctx.close()
    print(f'PASS {width}×{height}: labels, 44px+ targets, all five states, native keyboard toggle, persistence, saved note and theme.')


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(OUT))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
        try:
            for width,height in [(320,640),(390,844),(1360,844)]:
                check(b,'http://127.0.0.1:'+str(server.server_port)+'/',width,height)
        finally:
            b.close()
            server.shutdown()
