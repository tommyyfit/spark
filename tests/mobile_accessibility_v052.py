"""Browser regression for optional practice headings, short touch landscape and motion."""
from functools import partial
from http.server import ThreadingHTTPServer
import shutil
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from browser import Handler, OUT


def check_landscape(browser, url, width, height):
    context = browser.new_context(
        viewport={'width': width, 'height': height},
        has_touch=True, is_mobile=True, reduced_motion='no-preference')
    page = context.new_page()
    page.goto(url)
    assert page.evaluate("matchMedia('(pointer:coarse) and (orientation:landscape)').matches")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    expect(page.locator('#topbar [data-support]')).to_be_visible()
    if width > 820:
        nav = page.locator('#topbar .desktop-nav.app-nav')
        expect(nav).to_be_visible()
        assert page.locator('#topbar').bounding_box()['height'] <= 60
        expect(page.locator('.mobile-nav')).not_to_be_visible()
        expect(page.locator('#topbar .app-actions [data-view=settings]')).to_be_visible()
    else:
        nav = page.locator('.mobile-nav')
        expect(nav).to_be_visible()
        box = nav.bounding_box()
        assert box['y'] + box['height'] <= height + 1 and box['y'] > 0
    for button in nav.locator('button').all():
        assert button.bounding_box()['height'] >= 44
    for screen in ['explore', 'progress', 'dashboard', 'explore']:
        nav.locator(f'[data-view={screen}]').click()
        expect(page.locator(f'#view-{screen}')).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    opener = page.locator('#view-explore [data-spark-tool=ground]')
    opener.click()
    dialog = page.locator('#sparkToolDialog')
    expect(dialog).to_be_visible()
    expect(dialog.get_by_role('heading', name='Come back to the present', exact=True)).to_be_focused()
    box = dialog.bounding_box()
    assert box['y'] >= 0 and box['y'] + box['height'] <= height + 1
    expect(dialog.get_by_role('heading', name='Step 1 of 3: Notice where you are')).to_be_visible()
    dialog.get_by_role('button', name='Next step').click()
    h = dialog.get_by_role('heading', name='Step 2 of 3: Feel your support')
    expect(h).to_be_focused()
    hb, db = h.bounding_box(), dialog.bounding_box()
    assert hb['y'] >= db['y'] and hb['y'] + hb['height'] <= db['y'] + db['height']
    dialog.get_by_role('button', name='Back', exact=True).click()
    expect(dialog.get_by_role('heading', name='Step 1 of 3: Notice where you are')).to_be_focused()
    for _ in range(2):
        dialog.get_by_role('button', name='Next step').click()
    dialog.get_by_role('button', name='Finish practice').click()
    expect(dialog.get_by_role('heading', name='Practice complete: Take what is useful')).to_be_focused()
    page.keyboard.press('Escape')
    expect(dialog).not_to_be_visible()
    expect(opener).to_be_focused()
    context.close()


def check_reduced_motion(browser, url):
    context = browser.new_context(viewport={'width':390,'height':844}, has_touch=True,
                                  is_mobile=True, reduced_motion='reduce')
    page = context.new_page()
    page.goto(url)

    def motion_disabled(locator):
        return locator.evaluate("""el => {
            const style=getComputedStyle(el);
            return style.animationName==='none' && style.transitionDuration.split(',').every(t=>parseFloat(t)===0);
        }""")
    assert page.evaluate("matchMedia('(prefers-reduced-motion:reduce)').matches")
    assert motion_disabled(page.locator('.mobile-nav button').first)
    assert page.locator('#view-dashboard .pause-room-hero>img').evaluate("el=>getComputedStyle(el).animationName") == 'none'
    page.locator('.mobile-nav [data-view=explore]').click()
    page.locator('#view-explore [data-spark-tool=ground]').click()
    dialog = page.locator('#sparkToolDialog')
    assert motion_disabled(dialog)
    dialog.get_by_role('button',name='Next step').click()
    expect(dialog.get_by_role('heading',name='Step 2 of 3: Feel your support')).to_be_focused()
    page.keyboard.press('Escape')
    page.locator('#view-explore [data-view=reset]').click()
    page.locator('#startBreathing').click()
    assert page.locator('#breathOrb').evaluate("el=>getComputedStyle(el,'::before').animationName") == 'none'
    for _ in range(30):
        if page.evaluate('!!breathTimerId'): break
        page.wait_for_timeout(50)
    assert page.evaluate('!!breathTimerId'), 'Reduced motion must not prevent the practice timer'
    page.locator('#endBreathing').click()
    context.close()



def check_sources_backdrop(browser, url):
    context = browser.new_context(viewport={'width':1280,'height':900},
                                  reduced_motion='reduce')
    page = context.new_page()
    page.goto(url)
    opener = page.locator('.spark-signature [data-spark-tool=sources]')
    dialog = page.locator('#sparkToolDialog')

    def outside(modal):
        box=modal.bounding_box()
        assert box['x']>6, box
        return (3, min(895, box['y']+box['height']/2))

    opener.click()
    expect(dialog).to_be_visible()
    box=dialog.bounding_box()
    out=outside(dialog)
    # A click on a dialog's padding may have event.target === dialog.
    interior=(box['x']+8, box['y']+18)
    page.mouse.click(*interior)
    expect(dialog).to_be_visible()
    page.mouse.move(*interior)
    page.mouse.down()
    page.mouse.move(*out, steps=4)
    page.mouse.up()
    expect(dialog).to_be_visible()

    # Deliberate dismissal is retained for the separate support surface.
    dialog.locator('[data-support]').click()
    support=page.locator('#supportDialog')
    expect(support).to_be_visible()
    page.mouse.click(*outside(support))
    expect(support).to_be_visible()
    page.keyboard.press('Escape')
    expect(support).not_to_be_visible()
    expect(dialog).to_be_visible()

    page.mouse.click(*outside(dialog))
    expect(dialog).not_to_be_visible()
    expect(opener).to_be_focused()
    opener.click()
    page.keyboard.press('Escape')
    expect(dialog).not_to_be_visible()
    expect(opener).to_be_focused()

    page.locator('#topbar .desktop-nav.app-nav [data-view=explore]').click()
    practice=page.locator('#view-explore [data-spark-tool=thought]')
    practice.click()
    field=dialog.locator('textarea')
    field.fill('Temporary browser regression note')
    page.mouse.click(*outside(dialog))
    expect(dialog).to_be_visible()
    expect(field).to_have_value('Temporary browser regression note')
    page.keyboard.press('Escape')
    expect(dialog).not_to_be_visible()
    expect(practice).to_be_focused()
    context.close()

if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(OUT))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
            url = f'http://127.0.0.1:{server.server_port}/'
            for size in [(780,390),(844,390),(932,430)]:
                check_landscape(browser,url,*size)
            check_reduced_motion(browser,url)
            check_sources_backdrop(browser,url)
            browser.close()
        server.shutdown()
    print('PASS short touch landscape, modal heading sequence, Escape focus return, reduced motion, active breathing timer, and Sources-only backdrop dismissal')
