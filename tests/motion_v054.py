"""Regression for stable Explore tool rows, motion opt-out and touch/tap feedback.
Run python3 build.py and python3 tests/motion_v054.py (requires Chromium + Playwright).
"""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread

from playwright.sync_api import sync_playwright
from browser import Handler, OUT


def css(loc, prop, pseudo=None):
    return loc.evaluate("(e,[p,s])=>getComputedStyle(e,s).getPropertyValue(p)", [prop,pseudo])


def check(browser, url, *, touch=False, reduce=False):
    context = browser.new_context(viewport={'width': 390 if touch else 1440, 'height': 850},
                                  is_mobile=touch, has_touch=touch,
                                  reduced_motion='reduce' if reduce else 'no-preference')
    page = context.new_page()
    page.goto(url)
    nav = page.locator('.mobile-nav' if touch else '#topbar .desktop-nav.app-nav')
    nav.locator('[data-view=explore]').click()
    row = page.locator('#view-explore .spark-v43-path[data-view=focus]')
    row.wait_for()
    label = row.locator('b')
    arrow = row.locator('em > svg')
    # Read layout only after scrolling to the row.
    row.scroll_into_view_if_needed()
    if not touch and not reduce:
        # A reading surface used to do a geometry read + two CSS writes per
        # input frame despite completely hiding its tracking gradient.
        result = page.locator('#view-explore .spark-toolkit.panel').evaluate("""async e=>{
          const rect=e.getBoundingClientRect.bind(e), prop=e.style.setProperty.bind(e.style);
          let reads=0,writes=0;
          e.getBoundingClientRect=(...args)=>{reads++;return rect(...args)};
          e.style.setProperty=(name,...args)=>{if(name==='--gx'||name==='--gy')writes++;return prop(name,...args)};
          try {
            for(let i=0;i<24;i++){
              e.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:100+i,clientY:300,bubbles:true}));
              await new Promise(resolve=>requestAnimationFrame(resolve));
            }
            return [reads,writes];
          } finally {
            delete e.getBoundingClientRect;
            delete e.style.setProperty;
          }
        }""")
        assert result == [0,0], result
    if not touch:
        page.mouse.move(0,0)
        page.wait_for_timeout(270)
        before = label.bounding_box()
        row.hover()
        page.wait_for_timeout(270)
        assert before == label.bounding_box(), (before, label.bounding_box())
        assert css(row,'transform') == 'none' and 'inset' in css(row,'box-shadow')
        assert css(row,'opacity','::before') == '0'
        assert (css(arrow,'transform')=='none') == reduce, css(arrow,'transform')
        if not reduce:
            assert css(arrow,'transform').endswith('3, 0)'), css(arrow,'transform')
            shot = os.getenv('SPARK_MOTION_SCREENSHOT')
            if shot: page.screenshot(path=shot)
        # Native field change applies the user's actual persisted preference.
        page.locator('#topbar .app-actions [data-view=settings]').click()
        toggle=page.locator('#settingMotion')
        toggle.evaluate("e=>{e.checked=false;e.dispatchEvent(new Event('change',{bubbles:true}))}")
        assert not page.locator('body').evaluate("e=>e.classList.contains('motion-pass')")
        nav.locator('[data-view=explore]').click()
        row.hover()
        page.wait_for_timeout(270)
        assert css(arrow,'transform')=='none'
    else:
        row.tap()
        assert page.locator('#view-focus').is_visible()
        nav.locator('[data-view=explore]').tap()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert css(page.locator('#view-explore'),'animation-name') == 'none'
    # Real pointer action must not add transient ripple nodes or scale the row.
    row.evaluate("e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse'}))")
    assert row.locator('.premium-ripple').count()==0
    assert not row.evaluate("e=>e.classList.contains('premium-press')")
    page.keyboard.press('Tab')
    row.focus()
    assert css(row,'outline-style') not in ('none','hidden')
    context.close()


if __name__ == '__main__':
    server = ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(OUT)))
    thread=Thread(target=server.serve_forever,daemon=True);thread.start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'),
                                         headless=True,args=['--no-sandbox'])
            for t,r in [(False,False),(False,True),(True,False),(True,True)]:
                check(browser,f'http://127.0.0.1:{server.server_port}/',touch=t,reduce=r)
            browser.close()
        print('Motion: desktop + touch, regular + reduced, app opt-out, stable layout, focus, real tool navigation verified.')
    finally:
        server.shutdown(); server.server_close()
