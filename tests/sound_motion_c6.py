"""Release UI coverage for all four independent Sound & motion choices.

Build before running; CHROMIUM may point to a local Chromium executable.
SPARK_SOUND_SCREENSHOTS is an optional directory for evidence, outside the app.
"""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from browser import Handler, OUT

KEYS = [('Sound', 'sound'), ('SoundDesign', 'soundDesign'),
        ('Haptics', 'haptics'), ('Motion', 'motion')]
DEFAULTS = [False, False, False, True]
SIZES = [(320,640), (390,844), (1360,844)]

def open_section(p, width):
    if width >= 1000:
        p.locator('[data-settings-jump=feedback]').click()
    else:
        p.locator('#sparkSettingsJump').select_option('feedback')
    expect(p.locator('#setting-title-feedback')).to_be_visible()

def capture(p, width, tag):
    folder = os.getenv('SPARK_SOUND_SCREENSHOTS')
    if not folder:
        return
    path = Path(folder)
    path.mkdir(parents=True, exist_ok=True)
    p.screenshot(path=str(path / f'{tag}-{width}.png'), animations='disabled')
    p.locator('.settings-feedback').screenshot(path=str(path / f'{tag}-detail-{width}.png'), animations='disabled')

def check(browser, url, width, height):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              reduced_motion='no-preference')
    p = ctx.new_page()
    p.set_default_timeout(6000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.add_init_script('''window.__starts=0;
      for(const proto of [OscillatorNode.prototype, AudioBufferSourceNode.prototype]){
        const original=proto.start;
        proto.start=function(...args){window.__starts++;return original.apply(this,args)};
      }''')
    try:
        p.goto(url+'#/settings',wait_until='networkidle')
        open_section(p,width)
        def verify(wanted):
            assert p.evaluate('[state.sound,state.soundDesign,state.haptics,state.motion]') == wanted
            for (key,_), v in zip(KEYS,wanted):
                control=p.locator('#setting'+key)
                expect(control).to_have_count(1)
                expect(control).to_be_checked(checked=v)
                copy=p.locator('label.spark-pref-copy[for=setting'+key+']')
                expect(control).to_have_accessible_name(copy.locator('b').inner_text())
                expect(control).to_have_accessible_description(copy.locator('small').inner_text())
                area=control.bounding_box()
                assert min(area['width'],area['height']) >= 48, (key,area)
                state_text=control.locator('..').locator('.spark-pref-state').evaluate(
                    "e=>getComputedStyle(e,'::before').content")
                assert state_text.strip('"') == ('On' if v else 'Off')
        verify(DEFAULTS)
        assert p.evaluate('window.__starts') == 0
        capture(p,width,'after')
        for key in ('Sound','SoundDesign','Haptics'):
            p.locator('.spark-pref-copy[for=setting'+key+']').click()
        motion=p.locator('#settingMotion')
        motion.focus()
        p.keyboard.press('Space')
        expect(motion).to_be_focused()
        assert p.locator('#settingMotion+span').evaluate(
            "e=>getComputedStyle(e).outlineStyle") != 'none'
        verify([True,True,True,False])
        p.reload(wait_until='networkidle')
        expect(p.locator('#settingSound')).to_be_checked()
        assert p.evaluate('window.__starts') == 0, 'page load played sound'
        open_section(p,width)
        verify([True,True,True,False])
        # OS preference overrides optional animation but never rewrites the saved choice.
        p.locator('.spark-pref-copy[for=settingMotion]').click()
        expect(p.locator('#quietLakeToggle')).not_to_have_attribute('hidden','')
        p.emulate_media(reduced_motion='reduce')
        expect(p.locator('.spark-motion-reduced')).to_be_visible()
        expect(p.locator('.spark-motion-usual')).not_to_be_visible()
        expect(p.locator('#quietLakeToggle')).to_have_attribute('hidden','')
        verify([True,True,True,True])
        p.emulate_media(reduced_motion='no-preference')
        expect(p.locator('.spark-motion-usual')).to_be_visible()
        expect(p.locator('#quietLakeToggle')).not_to_have_attribute('hidden','')
        # Turning off app sound suppresses interface audio, but keeps its preference.
        p.locator('.spark-pref-copy[for=settingSound]').click()
        verify([False,True,True,True])
        starts=p.evaluate('window.__starts')
        p.locator('[data-settings-jump=feedback]').click() if width>=1000 else p.locator('#sparkSettingsJump').select_option('daily')
        assert p.evaluate('window.__starts') == starts
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth') and not errors,errors
    finally:
        ctx.close()
    print(f'PASS {width}x{height}: four labelled 48px controls; on/off, keyboard, persisted choices, OS override and no autoplay.')

if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(OUT))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
        try:
            for width,height in SIZES:
                check(b,'http://127.0.0.1:'+str(server.server_port)+'/',width,height)
        finally:
            b.close()
            server.shutdown()
