"""Rendered global-polish regression. Run python3 build.py first. No remote service,
production data, screenshots of user records, or timing assumptions."""
import os, shutil
from functools import partial
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def go(p,view):
    p.locator(f'#topbar [data-view={view}],.mobile-nav [data-view={view}]').filter(visible=True).first.click()
    expect(p.locator('#view-'+view)).to_be_visible()

def color(e,prop):
    # Custom properties can resolve to color-mix() or a color in a non-sRGB color space.
    return e.evaluate("""(node,prop)=>{const cs=getComputedStyle(node);const ctx=document.createElement('canvas').getContext('2d');ctx.fillStyle=cs.getPropertyValue(prop);ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3)}""",prop)

def lum(c):
    s=[v/255 for v in c]
    return sum(k*(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for k,v in zip((.2126,.7152,.0722),s))

def check(browser,url,width):
    pg=browser.new_page(viewport={'width':width,'height':844},reduced_motion='reduce')
    pg.goto(url)
    heads=[];cap=[]
    for view,title,caption in [('dashboard','#greeting','.daily-tools small'),('explore','#view-explore>.page-top h2','.spark-v43-path small'),('progress','#view-progress>.page-top h2',None),('settings','#view-settings>.page-top h2',None)]:
        go(pg,view)
        heads.append(pg.locator(title).evaluate('e=>[getComputedStyle(e).fontSize,getComputedStyle(e).lineHeight,getComputedStyle(e).letterSpacing]'))
        if caption:
            first=pg.locator(caption).first
            cap.append(first.evaluate('e=>[getComputedStyle(e).fontSize,getComputedStyle(e).lineHeight,getComputedStyle(e).fontFamily]'))
        assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth'),(view,width)
    assert all(x==heads[0] for x in heads),(width,heads)
    assert cap[0]==cap[1] and float(cap[0][0][:-2])>=13,(width,cap)
    # Choose through the real interface, then leave Settings, so a theme preview
    # or a swatch-only change cannot masquerade as an applied palette.
    gradients=set()
    for theme in ['aurora','sunset','forest','ocean','iris','graphite']:
        go(pg,'settings');btn=pg.locator(f'.theme-swatch[data-theme={theme}]');btn.click()
        expect(btn).to_have_attribute('aria-pressed','true')
        go(pg,'explore');hero=pg.locator('#mindfulOpen');hero.scroll_into_view_if_needed()
        gradients.add(hero.evaluate('e=>getComputedStyle(e).backgroundImage'))
        desc=hero.locator('small')
        assert color(desc,'color')==color(desc,'--space-muted'),theme
        for stop in ['--space-bg','--space-surface','--space-elevated']:
            l=sorted([lum(color(desc,'color')),lum(color(hero,stop))])
            assert (l[1]+.05)/(l[0]+.05)>=4.5,(theme,stop)
        pg.keyboard.press('Tab');hero.focus()
        assert hero.evaluate('e=>getComputedStyle(e).outlineStyle')=='solid'
        go(pg,'progress');date=pg.locator('#sparkWeekDates')
        assert color(date,'color')==color(date,'--space-accent'),theme
    assert len(gradients)==6,(width,gradients)
    pg.emulate_media(forced_colors='active')
    go(pg,'explore');hero=pg.locator('#mindfulOpen');pg.keyboard.press('Tab');hero.focus()
    assert hero.evaluate("e=>getComputedStyle(e,'::after').display")=='none'
    assert hero.evaluate('e=>getComputedStyle(e).outlineStyle')=='solid'
    pg.close()

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT/'out'))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
        for width in [320,390,1280]:check(b,f'http://127.0.0.1:{server.server_port}/',width)
        b.close();server.shutdown()
    print('PASS global polish: four destinations, three widths, six real palette selections per width; readable shared captions, heading rhythm, gradient contrast and forced-colors focus.')
