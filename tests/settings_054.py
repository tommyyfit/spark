"""Desktop/mobile regression for the Settings workspace. Build first."""
import argparse, os, shutil
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
from browser import Handler, OUT

def check(browser, url, output=None):
    for width,height in [(1440,900),(820,900),(768,844),(390,844),(320,680)]:
        context=browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce')
        page=context.new_page(); page.set_default_timeout(6000)
        page.goto(url+'#/settings'); page.wait_for_selector('#view-settings.active')
        page.wait_for_selector('#v26EnvironmentChooser',state='visible')
        nav=page.locator(('#topbar' if width>820 else '.mobile-nav')+' [data-view=settings]')
        assert nav.is_visible() and nav.get_attribute('aria-current')=='page',width
        active=nav if width>820 else nav.locator(':scope > span')
        assert active.evaluate("e=>getComputedStyle(e).outlineStyle")=='solid',width
        for selector in ('.settings-appearance .theme-row','#settingSound','#settingMotion','#settingNotifications','#backupNow','#openRecoveryCenter','#aboutSpark'):
            assert page.locator(selector).evaluate("e => !e.closest('details:not([open])')"),(width,selector)
        assert page.locator('.settings-more[open]').count()==0
        assert page.locator('#sparkCheckUpdate').count()==1
        for name in ('appearance','feedback','daily','data','app'):
            if page.locator('[data-settings-jump='+name+']').is_visible(): page.locator('[data-settings-jump='+name+']').click()
            else: page.select_option('#sparkSettingsJump',name)
            assert page.evaluate('document.activeElement.id')=='setting-title-'+name
            assert page.evaluate('location.hash')=='#/settings'
        page.locator('.settings-more').filter(has_text='Check available storage').locator('summary').click()
        assert page.locator('#sparkV433StorageCheck').is_visible()
        assert page.locator('#resetAll').is_hidden()
        page.locator('.settings-more').filter(has_text='Check available storage').locator('summary').click()
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),width
        outside=page.locator('#view-settings').evaluate("""s=>Array.from(s.querySelectorAll('button,h3,p,.setting-row,.settings-group,summary'))
               .filter(e=>e.getClientRects().length && (e.getBoundingClientRect().right>innerWidth+1 || e.getBoundingClientRect().left < -1)).map(e=>e.id||e.className)""")
        assert not outside,(width,outside)
        page.evaluate('window.scrollTo(0,0)')
        if output and width in (1440,390):page.screenshot(path=str(output/f'settings-{width}.png'),animations='disabled')
        page.locator(('#topbar .desktop-nav' if width>820 else '.mobile-nav')+' [data-view=explore]').click()
        assert nav.get_attribute('aria-current') is None
        page.go_back()
        assert nav.get_attribute('aria-current')=='page'
        assert page.locator('#view-settings').is_visible()
        context.close(); print(f'PASS Settings {width}px: current nav, visible groups, disclosure, focus, history, bounds.')
if __name__=='__main__':
    args=argparse.ArgumentParser();args.add_argument('--screens',type=Path);out=args.parse_args().screens
    if out: out.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(OUT))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
            check(browser,f'http://127.0.0.1:{server.server_port}/',out)
            browser.close()
        server.shutdown()
