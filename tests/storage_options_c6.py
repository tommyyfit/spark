"""Browser storage controls: synthetic local fixtures, never request real permissions."""
from argparse import ArgumentParser
from functools import partial
from http.server import ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread
from playwright.sync_api import expect, sync_playwright
from browser import Handler, OUT

INIT = """() => {
  window.storageChecks = { estimate: 0, persist: 0 };
  window.sampleUsage = { usage: 256, quota: 1000000 };
  Object.defineProperty(navigator,'storage',{configurable:true,value:{
    persisted: async () => false,
    estimate: async () => { window.storageChecks.estimate++; return window.sampleUsage; },
    persist: async () => { window.storageChecks.persist++; return false; }
  }});
}"""
def visit(browser, url, width, script):
    ctx = browser.new_context(viewport={'width': width, 'height': 850}, reduced_motion='reduce', service_workers='block')
    ctx.add_init_script('('+script+')()')
    p = ctx.new_page()
    p.set_default_timeout(6000)
    p.goto(url+'#/settings')
    view = p.locator('#view-settings')
    expect(view).to_be_visible()
    controls = view.locator('.spark-v432-storage')
    expect(controls).to_be_visible()
    return ctx, p, controls

def verify(browser, url, width, output, baseline):
    ctx,p,section=visit(browser,url,width,INIT)
    per, cap, status, result = [p.locator('#'+k) for k in ('sparkV432StorageRequest','sparkV433StorageCheck','sparkV432StorageStatus','sparkV433StorageCapacity')]
    expect(per).to_be_visible()
    assert p.evaluate('storageChecks') == {'estimate': 0, 'persist': 0}
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if output:
        section.evaluate("e => e.scrollIntoView({block:'center',behavior:'instant'})")
        section.screenshot(path=str(output/f'{"before" if baseline else "after"}-storage-{width}.png'),animations='disabled')
    assert all(n.bounding_box()['height'] >= 44 for n in (per, cap))
    p.evaluate("window.sampleUsage={usage:null, quota:100};localStorage.setItem('test.storage.keep','sample')")
    cap.click()
    expect(result).to_contain_text('0%' if baseline else 'reliable')
    if not baseline:
        p.evaluate('window.sampleUsage={usage:105,quota:100}')
        cap.click(); expect(result).to_contain_text('reliable')
        p.evaluate('window.sampleUsage={usage:1,quota:100000}')
        cap.click(); expect(result).to_contain_text('Less than 1%')
        expect(result).to_contain_text('not your device')
        assert p.evaluate('storageChecks.persist') == 0
        per.click(); expect(status).to_contain_text('did not grant')
        assert p.evaluate('storageChecks.persist') == 1
        assert p.evaluate("localStorage.getItem('test.storage.keep')") == 'sample'
    ctx.close()

def main():
    parser=ArgumentParser()
    parser.add_argument('--out',type=Path, default=OUT)
    parser.add_argument('--screens',type=Path)
    parser.add_argument('--baseline',action='store_true')
    args=parser.parse_args()
    if args.screens: args.screens.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(args.out))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        url='http://127.0.0.1:'+str(server.server_port)+'/'
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
        for width in (1440,390,320):
            verify(b,url,width,args.screens,args.baseline)
        if not args.baseline:
            ctx,p,_=visit(b,url,390,"() => Object.defineProperty(navigator,'storage',{value:{persisted:async()=>true}})")
            expect(p.locator('#sparkV432StorageStatus')).to_contain_text('enabled')
            expect(p.locator('#sparkV432StorageRequest')).to_be_hidden()
            expect(p.locator('#sparkV433StorageCheck')).to_be_hidden()
            expect(p.locator('#sparkV433StorageCapacity')).to_contain_text('unavailable')
            ctx.close()
        b.close(); server.shutdown()
    print('PASS: '+('baseline bug reproduced' if args.baseline else 'candidate usage, user gesture, unavailable/read-only, keyboard-sized buttons, local fixture retained')+'; 1440/390/320 px.')

if __name__=='__main__': main()
