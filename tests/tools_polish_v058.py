"""Visual regressions: readable Today selector; coherent themed chooser; compact Explore tablet cards.
Run python3 build.py && CHROMIUM_EXECUTABLE=/path/to/chromium python3 tests/tools_polish_v058.py
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def palette(page):
    return page.evaluate("""() => {
        const ctx = document.createElement('canvas').getContext('2d', {willReadFrequently:true});
        const rgb = color => {
            ctx.clearRect(0,0,1,1); ctx.fillStyle = color; ctx.fillRect(0,0,1,1);
            return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3);
        };
        const v = name => {
            const node = document.createElement('span');
            node.style.color = 'var(' + name + ')'; document.body.append(node);
            const c = rgb(getComputedStyle(node).color); node.remove(); return c;
        };
        const prop = (selector, property) => rgb(getComputedStyle(document.querySelector(selector))[property]);
        const selected = '#view-dashboard .spark-v40-choices button[aria-pressed=true]';
        return {
            accent:v('--space-accent'),base:v('--space-bg'),text:v('--space-text'),muted:v('--space-muted'),surface:v('--space-surface'),
            selected:prop(selected,'backgroundColor'),selectedInk:prop(selected,'color'),
            control:prop('#sparkNeedEnergy','backgroundColor'),controlInk:prop('#sparkNeedEnergy','color'),
            action:prop('#sparkPauseGo','backgroundColor'),actionInk:prop('#sparkPauseGo','color'),
            result:prop('#sparkPauseResult','backgroundColor'),resultInk:prop('#sparkPauseResultText','color')
        };
    }""")


def contrast(a, b):
    def luminance(rgb):
        sr = [x/255 for x in rgb]
        linear = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in sr]
        return .2126*linear[0]+.7152*linear[1]+.0722*linear[2]
    x,y = sorted([luminance(a),luminance(b)])
    return (y+.05)/(x+.05)


def check(browser, url, width):
    context = browser.new_context(viewport={'width':width,'height':920}, reduced_motion='no-preference')
    page = context.new_page()
    page.goto(url)
    dashboard = page.locator('#view-dashboard')
    explore = page.locator('#view-explore')
    more = dashboard.locator('.pause-room-more')
    def nav(view):
        page.locator(f'#topbar [data-view={view}],.mobile-nav [data-view={view}]').filter(visible=True).first.click()
        expect(page.locator('#view-'+view)).to_be_visible()
    def choose():
        if not more.evaluate('el=>el.open'):
            more.locator(':scope > summary').click()
        more.locator('[data-pause-choice=calm]').click()
        expect(more.locator('#sparkPauseResult')).to_be_visible()
    try:
        choose()
        header = more.locator('.spark-pause-heading h3')
        expect(header).to_have_count(1)
        time = more.locator('#sparkNeedTime')
        energy = more.locator('#sparkNeedEnergy')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        for field in [time,energy]:
            assert field.bounding_box()['height'] >= 44
        if width <= 420:
            # At 390 px the old native select clipped "Not specified", even though
            # the parent still fit the viewport. The stacked controls have full width.
            t,e = time.bounding_box(),energy.bounding_box()
            assert abs(t['x']-e['x']) < 2 and e['y'] > t['y']+t['height'], (width,t,e)
            assert e['width'] >= 220, (width,e)
        if width == 700:
            nav('explore')
            cards=explore.locator('.spark-toolkit-grid button')
            expect(cards).to_have_count(6)
            a,b,c = [cards.nth(i).bounding_box() for i in [0,1,2]]
            assert b['x']-a['x']-a['width'] >= 8, (a,b)
            assert c['y']-a['y']-a['height'] >= 8, (a,c)
            assert a['height'] < 130, a
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            cards.nth(1).scroll_into_view_if_needed()
            before = cards.nth(1).bounding_box()
            cards.nth(1).hover()
            page.wait_for_timeout(300)
            after = cards.nth(1).bounding_box()
            assert all(abs(before[k]-after[k]) < 1 for k in ('x','y','width','height')), (before,after)
            return
        if width not in (390,1280):
            return
        colors=set()
        for theme in ['aurora','sunset','forest','ocean','iris','graphite']:
            nav('settings')
            chip=page.locator('button[data-theme="'+theme+'"]')
            if not chip.is_visible():
                page.locator('#view-settings summary').filter(has_text='Appearance').first.click()
            chip.click()
            expect(page.locator('body')).to_have_attribute('data-effective-theme',theme)
            nav('dashboard')
            choose()
            page.locator('#sparkNeedEnergy').scroll_into_view_if_needed()
            page.wait_for_timeout(320)  # allow shared color transitions to settle
            v=palette(page)
            assert v['selected']==v['accent']==v['action'], (theme,v)
            assert v['control']==v['result']==v['base'], (theme,v)
            for foreground,background in [('selectedInk','selected'),('controlInk','control'),('actionInk','action'),('resultInk','result')]:
                assert contrast(v[foreground],v[background]) >= 4.5, (theme,v,foreground,background)
            colors.add(tuple(v['selected']))
            if width==1280:
                selected=more.locator('[data-pause-choice=calm]')
                selected.scroll_into_view_if_needed()
                before=selected.bounding_box()
                selected.hover()
                page.wait_for_timeout(300)
                assert palette(page)['selected']==v['selected']
                after=selected.bounding_box()
                assert all(abs(before[k]-after[k])<1 for k in ('x','y','width','height'))
        assert len(colors)==6
    finally:
        context.close()


if __name__=='__main__':
    out=Path(__file__).resolve().parents[1]/'out'
    assert (out/'index.html').is_file(), 'Run build.py first'
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(out))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'))
        for width in [320,390,700,1280]:
            check(browser, 'http://127.0.0.1:'+str(server.server_port), width)
            print(f'PASS Today + Explore tools polish at {width}px')
        browser.close()
        server.shutdown()
