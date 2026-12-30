"""Rendered Progress regression on disposable profiles. Build first with build.py.
Set SPARK_CHROMIUM to a Chromium executable or install Playwright Chromium.
SPARK_SHOTS optionally captures synthetic screenshots outside the repository.
"""
import os
import shutil
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass

def go(p,view):
    p.locator(f'#topbar [data-view="{view}"], .mobile-nav [data-view="{view}"]').filter(visible=True).first.click()
    expect(p.locator('#view-'+view)).to_be_visible()

def capture(p,name):
    if (path:=os.getenv('SPARK_SHOTS')):
        root=Path(path);root.mkdir(exist_ok=True,parents=True)
        p.screenshot(path=str(root/(name+'.png')))
def test(b,url,w,h):
    p=b.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(url)
    go(p,'progress')
    week=p.locator('#view-progress>.spark-week')
    cal=p.locator('#view-progress>.v24-calendar-panel')
    nav=p.locator('#view-progress .progress-top-actions')
    check=p.locator('#view-progress .week-checkin')
    for full in [False,True]:
        if full:
            go(p,'settings')
            p.locator('#settingGentleMode').evaluate('e=>e.click()')
            go(p,'progress')
        expect(p.locator('#sparkWeekMetrics')).to_be_hidden()
        expect(p.locator('#sparkWeekMoods')).to_be_hidden()
        expect(p.locator('#view-progress .chart-panel')).to_be_hidden()
        expect(p.locator('#view-progress .progress-lower-grid')).to_be_hidden()
        expect(check.get_by_role('button',name='Check in')).to_be_visible()
        expect(nav.get_by_role('button',name='Weekly Review')).to_be_visible()
        n=nav.bounding_box();a=week.bounding_box();c=cal.bounding_box()
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),(w,full)
        # A check-in remains reachable without introducing a second row of utility links.
        assert n['height']<=48 and all(x.bounding_box()['height']>=44 for x in nav.locator('button').filter(visible=True).all()),(w,full,n)
        if w>=1024:
            assert abs(a['y']-c['y'])<2 and c['x']>=a['x']+a['width'],(w,full,a,c)
        if w==320:
            h4=check.get_by_role('heading').bounding_box();btn=check.get_by_role('button').bounding_box()
            assert h4['y']<btn['y']+btn['height'] and btn['y']<h4['y']+h4['height'],(h4,btn)
        for act in nav.locator('button').filter(visible=True).all():
            act.focus(); assert act.evaluate('e=>e===document.activeElement')
        capture(p,f'{w}-{"full" if full else "gentle"}-empty')
    # Legacy active-day-only evidence should still show the genuine streak strip.
    p.evaluate("state.activeDays=[localDateKey(new Date())];render()")
    expect(p.locator('#view-progress .streak-panel')).to_be_visible()
    expect(p.locator('#view-progress .chart-panel')).to_be_hidden()
    # Deliberately synthetic in-memory entries; check-in and calendar still reflect data.
    p.evaluate("""() => {
      const k=localDateKey(new Date());
      state.dailyStats[k]={wins:2,focusSessions:1,resetSeconds:90,moodCheckins:1};
      state.moodEntries[k]={mood:4};render();
    }""")
    expect(p.locator('#sparkWeekMetrics>div')).to_have_count(4)
    expect(p.locator('#sparkWeekMoods>div')).to_have_count(1)
    expect(p.locator('#view-progress .chart-panel')).to_be_visible()
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    capture(p,f'{w}-full-synthetic')
    if w==390:
        themed=set()
        for theme in ['aurora','sunset','forest','ocean','iris','graphite']:
            go(p,'settings')
            btn=p.locator('.theme-swatch[data-theme='+theme+']');btn.click();expect(btn).to_have_attribute('aria-pressed','true')
            go(p,'progress')
            themed.add(week.evaluate('e=>getComputedStyle(e).backgroundColor'))
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),theme
        assert len(themed)==6,themed
    assert not errors,errors
    p.close()

if __name__=='__main__':
    exe=os.getenv('SPARK_CHROMIUM') or os.getenv('CHROMIUM') or shutil.which('chromium')
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT/'out'))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        b=pw.chromium.launch(executable_path=exe)
        for width,height in [(320,640),(390,844),(1360,844)]:test(b,f'http://127.0.0.1:{server.server_port}/',width,height)
        b.close();server.shutdown()
    print('PASS Progress layout: three widths, both modes, empty and synthetic entries, focus targets, six palettes.')
