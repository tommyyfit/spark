"""UI regression for the existing notebook. Run build.py first."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
from threading import Thread
from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass


def check(browser, url, width, height, theme, exercise_history=False):
    ctx = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    try:
        page = ctx.new_page()
        page.set_default_timeout(5000)
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url + '#/settings')
        selector = page.locator(f'button.theme-swatch[data-theme={theme}]')
        selector.click()
        expect(selector).to_have_attribute('aria-pressed','true')
        page.goto(url+'#/explore')
        page.locator('#view-explore [data-journal-open]').click()
        dialog = page.locator('#sparkJournal')
        field = dialog.locator('#journalText')
        mood = dialog.locator('#journalMood')
        save = dialog.locator('#journalSave')
        close = dialog.locator('#journalClose')
        archive = dialog.locator('.journal-archive')
        expect(dialog).to_be_visible()
        expect(dialog.locator('#sparkJournalTitle')).to_be_focused()
        expect(dialog.locator('#journalEmpty')).to_contain_text('No saved notes')
        expect(dialog.locator('#journalPrivacy')).to_contain_text('unencrypted')
        expect(dialog.locator('#journalPrivacy')).to_contain_text('browser profile')
        expect(dialog.locator('#journalExport')).to_have_text('Export all saved notes')
        expect(dialog.locator('#journalExportNote')).to_contain_text('every date')
        assert field.get_attribute('aria-describedby')=='journalPrivacy'
        assert dialog.locator('#journalPrivacy').bounding_box()['y'] < field.bounding_box()['y']
        dbox, sbox = dialog.bounding_box(), save.bounding_box()
        assert dbox['y'] <= sbox['y'] and sbox['y']+sbox['height'] <= dbox['y']+dbox['height'], (width,dbox,sbox)
        assert sbox['height'] >= 44 and close.bounding_box()['height'] >= 44
        assert dialog.evaluate('d => d.scrollWidth <= d.clientWidth + 1')
        if width >= 1000:
            assert dbox['width']>900
            assert archive.bounding_box()['x']>field.bounding_box()['x']+field.bounding_box()['width']
            assert abs(archive.bounding_box()['y']-dialog.locator('.journal-heading').bounding_box()['y']) < 5
        else:
            assert archive.bounding_box()['y']>save.bounding_box()['y']+sbox['height']
        # The main route remains the same while opening and closing the notebook.
        assert page.url.endswith('#/explore')
        field.focus()
        page.keyboard.press('Tab')
        expect(mood).to_be_focused()
        page.keyboard.press('Tab')
        expect(save).to_be_focused()

        # Draft is the same editor's draft, not an extra history entry.
        note = 'I took a walk after lunch.\n\nTomorrow I want to read.'
        field.fill(note)
        mood.select_option('calm')
        close.click()
        expect(dialog).not_to_be_visible()
        page.reload()
        page.locator('#view-explore [data-journal-open]').click()
        expect(field).to_have_value(note)
        expect(mood).to_have_value('calm')
        expect(dialog.locator('#journalEmpty')).to_be_visible()
        save.click()
        expect(dialog.locator('#journalStatus')).to_have_text('Entry saved in this browser.')
        expect(dialog.locator('#journalList p')).to_have_text(note)
        assert dialog.locator('#journalList p').inner_text()==note

        # No regression in nested help, the close control, or draft retention.
        dialog.locator('[data-support]').click()
        expect(page.locator('#supportDialog')).to_be_visible()
        page.keyboard.press('Escape')
        expect(dialog).to_be_visible()
        expect(dialog.locator('#journalList p')).to_have_text(note)
        dialog.locator('#journalList button:text-is("Edit")').click()
        expect(field).to_have_value(note)
        expect(save).to_have_text('Save changes')
        expect(field).to_be_focused()
        field.fill(note+'\nA short edit.')
        save.click()
        expect(dialog.locator('#journalList p')).to_contain_text('A short edit.')
        expect(dialog.locator('#journalCount')).to_have_text('1 note')

        if exercise_history:
            for i in range(6):
                field.fill(f'Synthetic note {i+1}.'+' Longer review text.'*10)
                save.click()
            expect(dialog.locator('#journalCount')).to_have_text('Showing 6 of 7 notes')
            more = dialog.locator('#journalMore')
            more.click()
            expect(dialog.locator('#journalList li')).to_have_count(7)
            expect(dialog.locator('#journalList li').last).to_be_focused()
            expect(dialog.locator('#journalCount')).to_have_text('7 notes')
            # Sticky header keeps Close reachable while reading older entries.
            dialog.evaluate('d => { d.scrollTop = d.scrollHeight }')
            assert dialog.evaluate('d=>d.scrollTop') > 0
            cbox=close.bounding_box()
            dbox=dialog.bounding_box()
            assert dbox['y'] <= cbox['y'] < dbox['y']+dbox['height'], (width, dbox, cbox,dialog.locator('.spark-dialog-top').evaluate('e=>getComputedStyle(e).position'))
            assert close.evaluate('''b=>{const r=b.getBoundingClientRect();const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return b.contains(e)}''')
            dialog.locator('#journalRange').select_option('week')
            expect(dialog.locator('#journalCount')).to_have_text('Showing 6 of 7 notes')
            with page.expect_download() as downloaded:
                page.once('dialog',lambda p: p.accept())
                dialog.locator('#journalExport').click()
            data=json.loads(downloaded.value.path().read_text())
            assert data['format']=='SPARK_JOURNAL' and len(data['entries'])==7
            # A cancelled destructive action keeps all seven notes.
            page.once('dialog',lambda p: p.dismiss())
            dialog.locator('#journalList button:text-is("Delete")').first.click()
            expect(dialog.locator('#journalCount')).to_have_text('Showing 6 of 7 notes')

        close.click()
        expect(dialog).not_to_be_visible()
        assert not errors, errors
    finally:
        ctx.close()


if __name__ == '__main__':
    root=Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'out'))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or shutil.which('chromium'))
        try:
            for width,height,theme,history in ((320,640,'ocean',False),(390,844,'aurora',True),(768,800,'forest',False),(1360,844,'sunset',True),(1360,844,'iris',False),(1360,844,'graphite',False)):
                check(browser,f'http://127.0.0.1:{server.server_port}/',width,height,theme,history)
                print(f'PASS: journal {width} x {height}, {theme}',flush=True)
        finally:
            browser.close()
            server.shutdown()
