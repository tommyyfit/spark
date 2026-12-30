"""Actual Chromium desktop/mobile/tablet settings navigation.

Checks that the original groups and their controls stay present, ordered and
reachable while the current section index is correctly tracked by scroll/focus.
"""
import argparse
import os
import shutil
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from browser import Handler, OUT

SECTIONS = ('appearance', 'feedback', 'daily', 'data', 'app')


def check(browser, url, width, height, output=None):
    ctx = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    p = ctx.new_page()
    p.set_default_timeout(4000)
    p.goto(url + '#/settings')
    view = p.locator('#view-settings')
    expect(view).to_be_visible()
    nav = view.locator('.settings-jumps')
    picker = nav.locator('select')
    desktop = width >= 1000

    def heading(section):
        return view.locator('#setting-title-' + section)

    def verify_active(section):
        expect(nav.locator('button[aria-current=location]')).to_have_count(1)
        expect(nav.locator('button[data-settings-jump=' + section + ']')).to_have_attribute('aria-current', 'location')
        expect(picker).to_have_value(section)
        assert p.evaluate('location.hash') == '#/settings'

    def verify_sticky():
        box = nav.bounding_box()
        assert box['y'] >= -1 and box['y'] + box['height'] <= height + 1,(width, box)
        if desktop:
            assert box['y'] >= p.locator('#topbar').bounding_box()['height']
        else:
            assert box['height'] <= 75

    verify_active('appearance')
    assert picker.is_visible() != desktop
    assert nav.locator('button[data-settings-jump=appearance]').is_visible() == desktop
    if desktop:
        assert nav.locator('button[data-settings-jump] svg[aria-hidden=true]').count() == 5
    initial_control_ids = view.evaluate("""s=>Array.from(s.querySelectorAll('button[id],input[id],select[id]')).map(e=>e.id)""")

    offsets = [heading(name).bounding_box()['y'] for name in SECTIONS]
    assert all(a < b for a,b in zip(offsets,offsets[1:])), (width,offsets)

    for section in ('daily','feedback','data','appearance','app'):
        if desktop:
            nav.locator('button[data-settings-jump=' + section + ']').click()
        else:
            picker.select_option(section)
        expect(heading(section)).to_be_focused()
        verify_active(section)
        verify_sticky()
        y = heading(section).bounding_box()['y']
        top = p.locator('#topbar').bounding_box()
        blocking_bottom = top['y']+top['height'] if desktop else nav.bounding_box()['y']+nav.bounding_box()['height']
        assert y>=blocking_bottom-1,(width,section,y,blocking_bottom)

    # Real scroll without using index must track the visible section as well.
    heading('feedback').evaluate("e => e.scrollIntoView({block:'start',behavior:'instant'})")
    verify_active('feedback')
    verify_sticky()
    heading('data').evaluate("e => e.scrollIntoView({block:'start',behavior:'instant'})")
    verify_active('data')
    verify_sticky()
    if output and width in (1440,390,900):
        p.screenshot(path=str(output/f'settings-{width}-scrolled.png'),animations='disabled')

    # Switching preferences does not change location or hide original settings.
    if desktop:
        nav.locator('button[data-settings-jump=feedback]').click()
    else:
        picker.select_option('feedback')
    sound = view.locator('#settingSound')
    before=sound.is_checked()
    sound.locator('..').click()
    expect(sound).to_be_checked(checked=not before)
    verify_active('feedback')
    assert view.evaluate("""s=>Array.from(s.querySelectorAll('button[id],input[id],select[id]')).map(e=>e.id)""") == initial_control_ids
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')

    # Deep links and Back remain the original router's responsibility.
    p.evaluate("window.scrollTo(0,0)")
    verify_active('appearance')
    p.evaluate("showView('dashboard')")
    expect(view).not_to_be_visible()
    expect(nav).not_to_be_visible()
    p.go_back()
    expect(view).to_be_visible()
    verify_active('appearance')
    context=ctx
    context.close()
    print(f'PASS Settings section index {width}x{height}: sticky nav, active scroll, full controls, keyboard focus, bounds, history.')


if __name__ == '__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--screens',type=Path)
    output=args.parse_args().screens
    if output:
        output.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(OUT))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
        for width,height in [(1440,900),(1024,520),(900,844),(820,900),(768,844),(390,844),(320,680),(667,375)]:
            check(b, 'http://127.0.0.1:'+str(server.server_port)+'/',width,height,output)
        b.close()
        server.shutdown()
