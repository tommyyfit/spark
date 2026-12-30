"""Public footer and creator dialog smoke checks. Build first, then run with Chromium on PATH."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
import threading
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

def check(browser, url, width, height, snapshots=None):
    ctx = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    page = ctx.new_page()
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url + '#/explore')
    journal_opener = page.locator('#view-explore [data-journal-open]').first
    journal_opener.click()
    draft = 'A sample draft, not a saved entry.'
    page.locator('#journalText').fill(draft)
    page.locator('#journalClose').click()
    page.goto(url + '#/today')
    opener = page.get_by_role('button', name='Created by tommyy.fit')
    footer = page.locator('.creator-colophon')
    opener.scroll_into_view_if_needed()
    for control in footer.get_by_role('button').all():
        box = control.bounding_box()
        assert box['x'] >= 0 and box['x'] + box['width'] <= width + 1 and box['height'] >= 44, (width,box)
    if snapshots:
        footer.screenshot(path=str(snapshots / f'footer-{width}.png'))
    # Native keyboard activation, focus, real tab order + safe links.
    opener.focus()
    page.keyboard.press('Enter')
    dialog = page.get_by_role('dialog', name='Meet Tommy.')
    expect(dialog).to_be_visible()
    expect(dialog.get_by_role('button', name='Close creator details')).to_be_focused()
    page.wait_for_function("document.querySelector('.creator-artwork').complete && document.querySelector('.creator-artwork').naturalWidth === 720")
    expect(dialog.get_by_role('heading', name="Let's stay in touch.")).to_be_visible()
    assert dialog.locator('.creator-artwork').evaluate("el=>el.naturalHeight") == 480
    assert dialog.locator('.creator-artwork').evaluate("""el => {
        const a=el.getBoundingClientRect(), b=el.parentElement.getBoundingClientRect();
        return a.top >= b.top-1 && a.bottom <= b.bottom+1 && a.left >= b.left-1 && a.right <= b.right+1 && getComputedStyle(el).objectFit==='contain';
    }""")
    links = dialog.get_by_role('link')
    assert links.count() == 2
    for i, href in enumerate(('https://www.threads.com/@tommyy.fit','https://x.com/tommyyfit')):
        page.keyboard.press('Tab')
        link=links.nth(i)
        expect(link).to_be_focused()
        assert link.get_attribute('href') == href and link.get_attribute('target') == '_blank'
        assert set(link.get_attribute('rel').split()) == {'noopener','noreferrer'}
    assert dialog.locator('.creator-sun').evaluate("e => getComputedStyle(e).animationName") == 'none'
    assert dialog.evaluate('e => e.scrollWidth <= e.clientWidth')
    if snapshots:
        page.screenshot(path=str(snapshots / f'creator-{width}.png'))
    # An interaction inside, even one ending outside, must not accidentally close the panel.
    bb = dialog.bounding_box()
    x, y = bb['x']+8, bb['y']+12
    page.mouse.click(x,y)
    expect(dialog).to_be_visible()
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(2,2,steps=6);page.mouse.up()
    expect(dialog).to_be_visible()
    page.mouse.click(2,2)
    expect(dialog).not_to_be_visible()
    expect(opener).to_be_focused()
    for mode in ('Escape','button'):
        opener.click()
        if mode=='Escape': page.keyboard.press('Escape')
        else: dialog.get_by_role('button', name='Close creator details').click()
        expect(dialog).not_to_be_visible()
        expect(opener).to_be_focused()
    # Existing public-entry points stay available after opening a creator card.
    footer.get_by_role('button',name='Get help').click()
    expect(page.locator('#supportDialog')).to_be_visible()
    page.keyboard.press('Escape')
    footer.get_by_role('button',name='Privacy & sources').click()
    expect(page.locator('#sparkToolDialog')).to_be_visible()
    page.keyboard.press('Escape')
    page.goto(url + '#/explore')
    journal_opener.click()
    expect(page.locator('#journalText')).to_have_value(draft)
    assert not errors, errors
    if width == 390:
        page.locator('#journalClose').click()
        # A fresh worker installs the image as part of the complete shell; offline
        # opening must not depend on the creator image having been viewed before.
        page.wait_for_function("""async () => Boolean(await caches.match(new URL('assets/spark-creator-sun.webp', location.href).href))""")
        await_controller = "navigator.serviceWorker.ready.then(() => Boolean(navigator.serviceWorker.controller))"
        if not page.evaluate(await_controller):
            page.reload()
        page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
        ctx.set_offline(True)
        page.reload()
        opener.click()
        expect(dialog).to_be_visible()
        page.wait_for_function("document.querySelector('.creator-artwork').complete && document.querySelector('.creator-artwork').naturalWidth === 720")
        if snapshots:
            page.screenshot(path=str(snapshots / 'creator-offline-390.png'))
    ctx.close()

if __name__ == '__main__':
    screenshots = Path(os.environ['SPARK_QA_IMAGES']) if 'SPARK_QA_IMAGES' in os.environ else None
    if screenshots: screenshots.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler,directory=str(root / 'out'))) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        try:
            for w,h in ((320,700),(390,844),(768,800),(1440,900)):
                check(browser,f'http://127.0.0.1:{server.server_port}/',w,h,screenshots if w in (390,1440) else None)
                print(f'PASS: {w} × {h}')
        finally:
            browser.close()
            server.shutdown()
