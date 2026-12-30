"""Today/navigation checks on disposable browsers against an isolated build.
Run after build.py; optional CHROMIUM_EXECUTABLE selects a local browser."""
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import threading
from playwright.sync_api import expect, sync_playwright

OUT=Path(__file__).resolve().parents[1]/'out'

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def check(browser,url,width):
    small=width<=820
    context=browser.new_context(viewport={'width':width,'height':845},has_touch=small,
                                is_mobile=small,reduced_motion='reduce')
    try:
        page=context.new_page()
        page.goto(url)
        expect(page.get_by_role('group',name='Your tools')).to_be_visible()
        expect(page.locator('#topbar .brand svg.brand-mark')).to_be_visible()
        assert page.locator('#view-dashboard .daily-tools button').count()==3
        assert page.locator('#view-dashboard .today-tool-mark svg:visible').count()==3
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        for s in ['.daily-tools [data-view=reset]', '.daily-tools [data-view=focus]', '.today-journal', '#pauseRoomStart', '#topbar .brand']:
            box=page.locator(s).bounding_box()
            assert box and min(box['width'],box['height'])>=44,(width,s,box)
        for dest in ['reset','focus']:
            page.locator('.daily-tools [data-view='+dest+']').click()
            expect(page.locator('#view-'+dest)).to_be_visible()
            page.locator('#topbar .brand').focus()
            page.keyboard.press('Enter')
            expect(page.locator('#view-dashboard')).to_be_visible()
        page.locator('.today-journal').click()
        expect(page.locator('#journalText')).to_be_visible()
        page.keyboard.press('Escape')
        page.locator('#pauseRoomStart').click()
        expect(page.locator('#mindfulDialog')).to_be_visible()
        page.locator('#mindfulClose').click()
        for sel in ['.pause-room-more','#sparkV43More']:
            d=page.locator(sel)
            assert not d.evaluate('el=>el.open')
            s=d.locator(':scope > summary')
            s.focus();page.keyboard.press('Enter')
            assert d.evaluate('el=>el.open')
            s.focus();page.keyboard.press('Space')
            assert not d.evaluate('el=>el.open')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        print(f'PASS Today width {width}: symbols, brand, CTA, quick routes, native disclosures and hit areas')
    finally:
        context.close()

if __name__=='__main__':
    handler=functools.partial(QuietHandler,directory=str(OUT))
    with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'))
                for width in [320,390,768,1024,1440]:check(browser,'http://127.0.0.1:'+str(server.server_port),width)
                browser.close()
        finally:server.shutdown()
