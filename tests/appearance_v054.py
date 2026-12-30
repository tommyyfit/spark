"""E2E: saved theme must change the pixels of the shell, not just its selected chip.
Run python3 build.py && python3 tests/appearance_v054.py; optionally set CHROMIUM_PATH.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

THEMES = ['aurora','sunset','forest','ocean','iris','graphite']
ENVS = ['midnight-glass','arctic','sunset','deep-space','pure-black']

def check(browser, url, width):
    context = browser.new_context(viewport={'width':width,'height':910},reduced_motion='reduce')
    page = context.new_page()
    page.goto(url)
    def open_settings():
        page.locator('#topbar [data-view=settings],.mobile-nav [data-view=settings]').filter(visible=True).first.click()
        if not page.locator('button[data-theme=ocean]').is_visible():
            page.locator('#view-settings summary').filter(has_text='Appearance').first.click()
    def rgb_info():
        # Canvas normalizes color-mix output to sRGB bytes in engines that return color(srgb ...).
        return page.evaluate("""() => {
          const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
          const rgb=c=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=c;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3)};
          const color=(s,p)=>rgb(getComputedStyle(document.querySelector(s))[p]);
          const resolve=v=>{const el=document.createElement('span');el.style.color='var('+v+')';document.body.append(el);const c=rgb(getComputedStyle(el).color);el.remove();return c};
          return {frame:color('.app-frame','backgroundColor'),header:color('#topbar','backgroundColor'),
            surface:color('#view-progress .panel','backgroundColor'),text:resolve('--space-text'),muted:resolve('--space-muted'),accent:resolve('--space-accent'),elevated:resolve('--space-elevated'),
            meta:rgb(document.querySelector('meta[name=theme-color]').content)}
        }""")
    def lum(rgb):
        sr=[v/255 for v in rgb]; a=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in sr]
        return .2126*a[0]+.7152*a[1]+.0722*a[2]
    def contrast(x,y):
        a,b=sorted([lum(x),lum(y)]);return (b+.05)/(a+.05)
    open_settings()
    for env in ENVS:
        choice = page.locator('#v26EnvironmentChooser button[data-v26-environment="'+env+'"]')
        choice.click()
        samples = []
        for theme in THEMES:
            btn=page.locator('button.theme-swatch[data-theme='+theme+']')
            btn.click()
            expect(btn).to_have_attribute('aria-pressed','true')
            expect(page.locator('button.theme-swatch[aria-pressed=true]')).to_have_count(1)
            expect(page.locator('body')).to_have_attribute('data-effective-theme',theme)
            expect(page.locator('body')).to_have_attribute('data-environment',env)
            v=rgb_info();samples.append(v)
            assert v['meta']==v['frame'],(theme,env,'browser chrome',v)
            for ink in ['text','muted','accent']:
                for bg in ['frame','surface','elevated','header']:
                    assert contrast(v[ink],v[bg])>=4.5,(theme,env,ink,bg,contrast(v[ink],v[bg]))
        for prop in ['accent','surface','header'] + ([] if env=='pure-black' else ['frame']):
            assert len({tuple(v[prop]) for v in samples})==len(THEMES),(env,prop,samples)
        if env=='pure-black': assert all(v['frame']==[0,0,0] for v in samples)
    # Graphite persisted after a real reload, not merely on the selection button.
    page.reload()
    expect(page.locator('body')).to_have_attribute('data-theme','graphite')
    expect(page.locator('body')).to_have_attribute('data-environment','pure-black')
    open_settings()
    expect(page.locator('button[data-theme=graphite]')).to_have_attribute('aria-pressed','true')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    ctx = page.locator('#v26EnvironmentChooser [data-v26-environment=arctic]')
    ctx.click()
    checked=rgb_info()
    assert checked['frame']!=[0,0,0]
    for view in ['dashboard','explore','progress']:
        page.locator(f'#topbar .desktop-nav [data-view={view}],.mobile-nav [data-view={view}]').filter(visible=True).first.click()
        expect(page.locator('#view-'+view)).to_be_visible()
        assert rgb_info()['frame']==checked['frame']
    context.close()

if __name__=='__main__':
    out=Path(__file__).resolve().parents[1]/'out'
    assert (out/'index.html').is_file(), 'Run python3 build.py first'
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(out))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        br=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or shutil.which('chromium'))
        for width in [1360,390]:
            check(br,'http://127.0.0.1:'+str(server.server_port),width)
        br.close();server.shutdown()
    print('PASS 6 themes × 5 environments on desktop/mobile, rendered shell and panel colors, contrast, persisted selection, browser chrome and cross-view navigation.')
