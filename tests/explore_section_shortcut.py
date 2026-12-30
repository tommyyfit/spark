"""Build first. Verify Explore's adaptive section shortcut with Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread
from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass


def check(browser, url, width, reduced, images):
    page = browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion=reduced)
    try:
        page.goto(url + '#/explore')
        view = page.locator('#view-explore')
        expect(view).to_be_visible()
        heading = view.locator('#sparkOtherToolsTitle')
        jump = view.locator('.explore-tools-jump')
        expect(jump).to_have_count(1)
        expect(view.locator('.spark-toolkit-grid button')).to_have_count(6)
        expect(view.locator('#mindfulOpen')).to_be_visible()
        expect(view.locator('.spark-other-tools button')).to_have_count(5)
        expect(view.locator('[data-spark-tool="sources"]')).to_be_visible()
        if width >= 1180:
            expect(jump).to_be_hidden()
            assert abs(heading.bounding_box()['y'] - view.locator('#sparkToolkitTitle').bounding_box()['y']) < 60
        else:
            expect(jump).to_be_visible()
            bb = jump.bounding_box()
            assert bb['height'] >= 44 and bb['width'] >= 44 and bb['y'] < 200
            assert 0 <= bb['x'] and bb['x'] + bb['width'] <= width
            original_url = page.url
            jump.focus()
            page.keyboard.press('Enter')
            expect(heading).to_be_focused()
            geometry = heading.bounding_box()
            assert 0 <= geometry['y'] < 650, geometry
            assert heading.evaluate('''h => {
              const b = h.getBoundingClientRect();
              const t = document.elementFromPoint(b.left + 5, b.top + b.height / 2);
              return t === h || h.contains(t);
            }'''), 'A fixed element covers the destination'
            assert page.url == original_url
            if images and width in (320,390,700):
                page.screenshot(path=str(images / f'explore-tools-{width}.png'))
            page.keyboard.press('Tab')
            expect(view.locator('.spark-other-tools button').first).to_be_focused()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    finally:
        page.close()


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1]
    images = Path(os.environ['SPARK_QA_IMAGES']) if 'SPARK_QA_IMAGES' in os.environ else None
    if images: images.mkdir(exist_ok=True, parents=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root / 'out'))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or shutil.which('chromium'))
        try:
            for width in (320,390,700,1179,1180,1360):
                check(browser,f'http://127.0.0.1:{server.server_port}/',width,'reduce' if width%2==0 else 'no-preference',images)
                print(f'PASS: Explore at {width}px', flush=True)
        finally:
            browser.close()
            server.shutdown()
