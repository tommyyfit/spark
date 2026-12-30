"""Opt-in Daylight, rendered colours, independent hues and safe persistence.
Run python3 build.py && CHROMIUM_PATH=/path/to/chromium python3 tests/daylight_c8.py.
All content is local; no external test or runtime services.
"""
from functools import partial
from http.server import ThreadingHTTPServer
import os
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import shutil
from threading import Thread

from playwright.sync_api import sync_playwright, expect
from browser import Handler, OUT

THEMES = ('aurora', 'sunset', 'forest', 'ocean', 'iris', 'graphite')
COLOURS = """([ink,bg]) => {
 const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
 const rgb=v=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=v;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3)};
 const lum=([r,g,b])=>{const f=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;return .2126*f(r)+.7152*f(g)+.0722*f(b)};
 const fg=rgb(getComputedStyle(document.querySelector(ink)).color);
 const surface=rgb(getComputedStyle(document.querySelector(bg)).backgroundColor);
 const [lo,hi]=[lum(fg),lum(surface)].sort((a,b)=>a-b);
 return [(hi+.05)/(lo+.05),surface.join(',')];
}"""

def check(browser,url,width):
    ctx=browser.new_context(viewport={'width':width,'height':844}, reduced_motion='reduce',color_scheme='light')
    p=ctx.new_page()
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.add_init_script("delete window.showSaveFilePicker")
    p.on("dialog",lambda d:d.accept())
    p.goto(url)
    body=p.locator('body')
    nav=lambda route: p.locator('#topbar [data-view="'+route+'"],.mobile-nav [data-view="'+route+'"]').filter(visible=True).first.click()
    scheme=lambda: p.evaluate('getComputedStyle(document.documentElement).colorScheme')
    nav('settings')
    expect(body).to_have_attribute('data-environment','midnight-glass')
    assert scheme()=='dark', 'Dark is retained even on an OS requesting light.'
    day=p.locator('[data-v26-environment=daylight]')
    day.click()
    expect(day).to_have_attribute('aria-pressed','true')
    assert scheme()=='light'
    assert day.bounding_box()['height']>=44
    # Keyboard activation and focus are supported natively.
    day.focus();p.keyboard.press('Space')
    assert day.evaluate('e=>e===document.activeElement && getComputedStyle(e).outlineStyle!="none"')
    frames=set()
    for theme in THEMES:
        swatch=p.locator('.theme-swatch[data-theme='+theme+']')
        swatch.click()
        expect(swatch).to_have_attribute('aria-pressed','true')
        expect(body).to_have_attribute('data-effective-theme',theme)
        ratio,frame=p.evaluate(COLOURS,['#v27EnvironmentIntro','.app-frame'])
        assert ratio>=4.5,(theme,'settings text',ratio)
        frames.add(frame)
        for route in ['dashboard','explore','progress','settings']:
            nav(route);expect(p.locator('#view-'+route)).to_be_visible()
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),(width,theme,route)
        p.locator('#topbar .support-link,.mobile-nav .support-link,footer .support-link,[data-support-open]').filter(visible=True).first.click()
        link='#supportDialog .help-actions a'
        expect(p.locator(link).first).to_be_visible()
        ratio,_=p.evaluate(COLOURS,[link+' b',link])
        assert ratio>=4.5,(theme,'emergency link',ratio)
        p.keyboard.press('Escape')
    assert len(frames)==len(THEMES),(width,frames)
    p.reload();expect(body).to_have_attribute('data-environment','daylight')
    expect(body).to_have_attribute('data-effective-theme','graphite')
    p.emulate_media(color_scheme='dark')
    assert scheme()=='light'
    nav('settings');p.locator('[data-v26-environment=midnight-glass]').click()
    expect(body).to_have_attribute('data-environment','midnight-glass')
    expect(body).to_have_attribute('data-effective-theme','graphite')
    if width==390:
        # A real downloaded backup survives both the service-side validator and
        # browser restore + normalisation in a brand-new synthetic browser context.
        day.click()
        with TemporaryDirectory() as work:
            fn=Path(work)/'daylight.sparkbackup'
            p.click('#backupNow');p.uncheck('#backupProtect')
            with p.expect_download() as grab:
                p.click('#backupChoiceSubmit')
            grab.value.save_as(fn)
            payload=json.loads(fn.read_text())
            assert payload['state']['environment']=='daylight' and payload['state']['theme']=='graphite'
            root=Path(__file__).resolve().parents[1]
            subprocess.run(['node','--input-type=module','-e',
                "import fs from 'node:fs';import {validateBackupStateTree as check} from './lib/backup-validator.mjs';"
                "if(!check(JSON.parse(fs.readFileSync(process.argv[1])).state).ok)process.exit(1);",str(fn)],cwd=root,check=True)
            dest=browser.new_context(viewport={'width':390,'height':844},reduced_motion='reduce')
            q=dest.new_page();q.on('dialog',lambda d:d.accept())
            q.goto(url+'#/settings');q.click('#openRecoveryCenter')
            q.set_input_files('#backupFileInput',fn);q.locator('#recoveryCenterDialog').wait_for(state='hidden')
            q.reload();expect(q.locator('body')).to_have_attribute('data-environment','daylight')
            expect(q.locator('body')).to_have_attribute('data-effective-theme','graphite')
            dest.close()
        p.locator('[data-v26-environment=midnight-glass]').click()
    assert scheme()=='dark' and not errors,errors
    ctx.close()

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(OUT))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or shutil.which('chromium'))
        for width in (320,390,1360):
            check(b,'http://127.0.0.1:'+str(server.server_port),width)
        b.close();server.shutdown()
    print('PASS: Daylight (6 hues × 3 widths × 4 routes), help contrast, focus, persistence, full JSON backup/readback and dark default.')
