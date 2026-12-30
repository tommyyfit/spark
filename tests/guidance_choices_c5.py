"""Real, local UI checks for the Suggestions display. Run build.py first."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def check(browser, url, width, height, theme):
    ctx=browser.new_context(viewport={'width':width, 'height':height},reduced_motion='reduce')
    try:
        page=ctx.new_page()
        page.set_default_timeout(5000)
        errors=[]; extern=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.on('request',lambda r:extern.append(r.url) if urlparse(r.url).scheme in ('http','https') and urlparse(r.url).netloc!=urlparse(url).netloc else None)
        page.goto(url+'#/settings')
        page.locator('#view-settings [data-theme="'+theme+'"]').click()
        page.goto(url+'#/suggestions')
        view=page.locator('#view-insights.active')
        modes=view.locator('.adaptive-mode-switcher button'); energy=view.locator('.energy-check-large button')
        expect(modes).to_have_count(5);expect(energy).to_have_count(3)
        expect(view.locator('#adaptiveConfidence')).to_have_text('Local rules')
        expect(view.locator('.guidance-settings-link')).not_to_be_visible()
        expect(view.locator('.personal-bests-card')).not_to_be_visible()
        expect(view.locator('#weeklyReviewTrend')).not_to_be_visible()
        expect(view.locator('#weeklyReviewInsight')).to_contain_text('Gentle mode')
        expect(view.locator('#saveGoals')).to_be_visible()
        assert 'Healthy' not in view.inner_text()
        assert view.inner_text().count(view.locator('#insightModeText').inner_text()) == 1
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        sizes=modes.evaluate_all('(xs)=>xs.map(x=>x.getBoundingClientRect().toJSON())')
        if width<=600:
            assert len({round(v['y']) for v in sizes})==2
        for button in modes.all()+energy.all():
            box=button.bounding_box()
            assert box['height']>=44 and box['width']>=44
        if width==320:
            assert energy.last.bounding_box()['y']+energy.last.bounding_box()['height'] < page.locator('.mobile-nav').bounding_box()['y']
        # Existing keyboard behavior and selection survive view/boot refresh.
        mode=modes.filter(has_text='Recovery')
        mode.focus();page.keyboard.press('Space')
        expect(mode).to_have_attribute('aria-pressed','true')
        expect(view.locator('#insightModeTitle')).to_have_text('Recovery')
        low=energy.filter(has_text='Low');low.click()
        expect(low).to_have_attribute('aria-pressed','true')
        page.reload();expect(mode).to_have_attribute('aria-pressed','true');expect(low).to_have_attribute('aria-pressed','true')
        page.goto(url+'#/settings')
        page.locator('#settingAdaptive').uncheck()
        page.locator('#settingGentleMode').uncheck()
        page.goto(url+'#/suggestions')
        expect(view.locator('#insightModeTitle')).to_have_text('Guided mode is off')
        expect(view.locator('#adaptiveConfidence')).to_have_text('Off')
        assert all(b.is_disabled() for b in modes.all())
        expect(view.locator('.personal-bests-card')).to_be_visible()
        expect(view.locator('#weeklyReviewTrend')).to_be_visible()
        expect(view.locator('#saveGoals')).to_be_visible()
        view.locator('.guidance-settings-link').click()
        expect(page.locator('#view-settings.active')).to_be_visible()
        assert not errors and not extern, (errors, extern)
    finally:
        ctx.close()

if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'out'))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or os.getenv('SPARK_CHROMIUM') or shutil.which('chromium'),args=['--disable-gpu'])
        try:
            for width,height,theme in [(320,640,'aurora'),(390,844,'ocean'),(768,860,'iris'),(1360,844,'forest'),(390,844,'sunset'),(1360,844,'graphite')]:
                check(browser,f'http://127.0.0.1:{server.server_port}/',width,height,theme)
                print(f'PASS guidance: {width}x{height}, {theme}',flush=True)
        finally:
            browser.close();server.shutdown()
