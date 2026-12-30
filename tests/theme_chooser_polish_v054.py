"""Focused regression for the minimalist animated palette switch."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os,shutil
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'out'
ART=Path(os.getenv('SCREENSHOT_DIR','/tmp/spark054-chooser-wave'))
THEMES=['aurora','sunset','forest','ocean','iris','graphite']
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass

def open_settings(pg):
    pg.locator('#topbar [data-view=settings],.mobile-nav [data-view=settings]').filter(visible=True).first.click()

def rail_info(chooser):
    return chooser.evaluate("""el=>{
      const s=getComputedStyle(el,'::before'),r=el.getBoundingClientRect();
      let b=el.querySelector('[aria-pressed=true]').getBoundingClientRect();
      return {x:parseFloat(s.left),y:parseFloat(s.top),w:parseFloat(s.width),h:parseFloat(s.height),
      bx:b.left-r.left,by:b.top-r.top,bw:b.width,bh:b.height,transition:s.transitionDuration};
    }""")

def check(browser,url,width):
    pg=browser.new_page(viewport={'width':width,'height':930},reduced_motion='reduce')
    pg.goto(url);open_settings(pg)
    chooser=pg.locator('#view-settings .theme-row')
    expect(chooser.locator('.theme-swatch')).to_have_count(6)
    backgrounds=set()
    for t in THEMES:
        btn=chooser.get_by_role('button',name=t.title(),exact=True)
        btn.click()
        expect(btn).to_have_attribute('aria-pressed','true')
        expect(chooser.locator('.theme-swatch[aria-pressed=true]')).to_have_count(1)
        expect(btn.locator('.theme-selection-mark svg')).to_be_visible()
        expect(chooser.locator('.theme-swatch[aria-pressed=false] .theme-selection-mark').first).not_to_be_visible()
        assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert btn.bounding_box()['width']>=44 and btn.bounding_box()['height']>=44
        dot=btn.locator('.swatch')
        background=dot.evaluate('el=>getComputedStyle(el).backgroundImage')
        assert 'url(' not in background,(t,background)
        assert dot.evaluate('el=>getComputedStyle(el,"::before").display')=='none'
        backgrounds.add(background)
        expect(pg.locator('body')).to_have_attribute('data-effective-theme',t)
        r=rail_info(chooser)
        assert abs(r['x']-r['bx'])<=2 and abs(r['y']-r['by'])<=2 and abs(r['w']-r['bw'])<=2 and abs(r['h']-r['bh'])<=2,(t,width,r)
        assert r['transition']=='0s',(width,r)
        assert btn.evaluate('el=>getComputedStyle(el,"::after").animationName')=='none'
        if t=='ocean':chooser.screenshot(path=str(ART/f'{width}-theme-switcher.png'))
        btn.focus(); pg.keyboard.press('Tab'); pg.keyboard.press('Shift+Tab')
        expect(btn).to_be_focused()
        assert btn.evaluate('el=>getComputedStyle(el).outlineStyle')=='solid'
    assert len(backgrounds)==6
    pg.close()

def check_wave(browser,url,width):
    pg=browser.new_page(viewport={'width':width,'height':930},reduced_motion='no-preference')
    pg.goto(url);open_settings(pg)
    motion=pg.locator('#settingMotion')
    switch=pg.locator('label.switch').filter(has=motion)
    if not motion.is_checked():switch.click()
    assert motion.is_checked()
    chooser=pg.locator('#view-settings .theme-row')
    start=chooser.get_by_role('button',name='Aurora',exact=True)
    target=chooser.get_by_role('button',name='Iris',exact=True)
    start.click();pg.wait_for_timeout(800)
    before=rail_info(chooser);box=chooser.bounding_box()
    target.click()
    wave=target.evaluate('el=>getComputedStyle(el,"::after").animationName')
    assert wave=='spark-theme-wave',(width,wave)
    pg.wait_for_timeout(145)
    middle=rail_info(chooser)
    assert middle['transition']!='0s'
    assert 0<abs(middle['x']-before['x'])<abs(middle['bx']-before['x']),(width,before,middle)
    assert abs(middle['x']-middle['bx'])>1,(width,middle)
    pg.wait_for_timeout(640)
    end=rail_info(chooser)
    assert abs(end['x']-end['bx'])<=2 and abs(end['y']-end['by'])<=2,(width,end)
    assert chooser.bounding_box()==box,'Palette motion must not change its layout'
    assert pg.locator('#view-settings').evaluate('el=>getComputedStyle(el).opacity')=='1'
    assert pg.locator('#view-settings').evaluate('el=>getComputedStyle(el).animationName')=='none'
    switch.click();assert not motion.is_checked();start.click()
    assert rail_info(chooser)['transition']=='0s'
    assert start.evaluate('el=>getComputedStyle(el,"::after").animationName')=='none'
    pg.close()

if __name__=='__main__':
    ART.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(OUT))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or shutil.which('chromium'))
        url=f'http://127.0.0.1:{server.server_port}/'
        for width in [1360,390,320]:check(browser,url,width)
        for width in [1360,390]:check_wave(browser,url,width)
        browser.close();server.shutdown()
    print('PASS 6 themes × 3 widths; single moving indicator, six photo-free swatches, visible selection, keyboard focus, 44px targets, no overflow. Desktop/mobile wave verified at intermediate and final frame; no layout shift, whole-view animation, or motion with either opt-out.')
