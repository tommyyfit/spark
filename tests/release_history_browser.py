"""Real UI test against the built release, with synthetic browser data only."""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import os
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT/'out')))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or os.getenv('CHROMIUM'))
    for width in (320,390,1360):
        c=browser.new_context(viewport={'width':width,'height':844},reduced_motion='reduce')
        p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(url+'#/settings')
        button=p.locator('#view-settings [data-release-history]')
        button.click()
        d=p.locator('#sparkReleaseDialog')
        expect(d).to_be_visible()
        expect(d.locator('.spark-release-current .spark-release-version')).to_have_text('v'+(ROOT/'VERSION').read_text().strip())
        past=d.locator('details').first;past.locator('summary').click();expect(past.locator('ul')).to_be_visible()
        assert d.evaluate('el=>el.scrollWidth <= el.clientWidth+1')
        p.keyboard.press('Escape');expect(d).not_to_be_visible();expect(button).to_be_focused()
        foot=p.locator('footer [data-release-history]');foot.click();expect(d).to_be_visible()
        p.screenshot(path=f'/tmp/spark-release-history-{width}.png')
        box=d.bounding_box();x=1;y=1
        if box['x']>1 or box['y']>1:
          p.mouse.click(x,y);expect(d).not_to_be_visible();expect(foot).to_be_focused()
        else:
          d.get_by_role('button',name='Done').click();expect(d).not_to_be_visible()
        assert not errors,errors
        c.close()
        print('PASS',width)
    browser.close()
server.shutdown()
