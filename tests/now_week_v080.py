"""Browser coverage for the two 0.8.0 features. No real user data."""
from weekly_reflection_c5 import serve
from pathlib import Path
import os, shutil
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
def run(browser):
    for w,h in [(320,640),(390,844),(1360,844)]:
        page=browser.new_page(viewport={'width':w,'height':h},locale='en-US',timezone_id='Europe/Prague',reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.on('request',lambda req: errors.append(req.url) if not req.url.startswith((url,'blob:')) or req.method!='GET' else None)
        page.goto(url+'#/today')
        box=page.locator('#nowPicker')
        expect(box).to_be_visible()
        expect(box.locator('[data-now]')).to_have_count(6)
        assert page.evaluate("!document.querySelector('.pause-room-more').open")
        assert box.locator('.now-result').is_hidden()
        for idx,dialog in enumerate(['#mindfulDialog','#sparkToolDialog','#sparkToolDialog',None,'#mindfulDialog','#sparkJournal']):
            page.evaluate("showView('dashboard')")
            before=page.evaluate("JSON.stringify([localStorage,sessionStorage])")
            chip=box.locator(f'[data-now="{idx}"]')
            # Repeated selection toggles off correctly; selection alone cannot open a tool or save data.
            if chip.get_attribute('aria-pressed')=='true': chip.click()
            chip.click()
            expect(chip).to_have_attribute('aria-pressed','true')
            expect(box.locator('.now-result')).to_be_visible()
            assert page.locator('dialog[open]').count()==0
            assert before==page.evaluate("JSON.stringify([localStorage,sessionStorage])")
            chip.click()
            expect(box.locator('.now-result')).to_be_hidden()
            chip.click()
            box.locator('.now-go').click()
            if dialog:
                expect(page.locator(dialog)).to_be_visible()
                if dialog=='#mindfulDialog':
                    expect(page.locator('#mindfulStart')).to_contain_text('Start practice')
                page.keyboard.press('Escape')
                expect(page.locator(dialog)).not_to_be_visible()
            else:
                expect(page.locator('#view-focus')).to_be_visible()
        page.evaluate("showView('dashboard')")
        expect(box).to_be_visible()
        page.evaluate("document.querySelector('.pause-room-more').open=false")
        page.locator('#nowPicker [data-now="1"]').click()
        # At narrow widths the content remains in its viewport.
        assert box.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        if w in [390,1360]:
            page.screenshot(path=f'/tmp/spark080-today-{w}.png',full_page=True,animations='disabled')
        page.evaluate("showView('progress')")
        strip=page.locator('#sparkWeekRhythm')
        expect(strip.locator('li')).to_have_count(7)
        expect(strip.locator('[aria-current=date]')).to_have_count(1)
        expect(page.locator('#sparkWeekStart')).to_be_visible()
        assert strip.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        before=page.evaluate('JSON.stringify(localStorage)')
        page.evaluate("""() => {
          state.dailyStats={};state.dailyXp={};state.activityHistory=[];state.moodEntries={};
          const d = n => {const t=new Date(); t.setHours(12,0,0,0); t.setDate(t.getDate()+n); return t};
          state.dailyStats[localDateKey(d(-6))]={wins:1};
          state.dailyStats[localDateKey(d(-7))]={wins:5};
          state.activityHistory.push({at:d(-2).getTime()});
          state.dailyStats[localDateKey(d(1))]={wins:2};
          renderGentleWeek();
        }""")
        expect(strip.locator('.on')).to_have_count(2)
        expect(page.locator('#sparkWeekSummary')).to_have_text('2 days with recorded activity.')
        expect(page.locator('#sparkWeekStart')).to_be_hidden()
        assert before==page.evaluate('JSON.stringify(localStorage)')
        if w in [390,1360]:
            page.screenshot(path=f'/tmp/spark080-progress-{w}.png',full_page=True,animations='disabled')
        page.evaluate("state.dailyStats={};state.activityHistory=[];renderGentleWeek()")
        expect(page.locator('#sparkWeekStart')).to_be_visible()
        page.locator('#sparkWeekStart').click()
        expect(page.locator('#view-dashboard')).to_be_visible()
        expect(page.locator('#mindfulDialog')).to_be_visible()
        page.keyboard.press('Escape')
        expect(page.locator('#mindfulDialog')).not_to_be_visible()
        expect(page.locator('#pauseRoomStart')).to_be_focused()
        assert not errors,errors
        print(f'PASS {w}x{h}: six routes, no picker writes, seven-day truth, empty CTA and focus',flush=True)
        page.close()
if __name__=='__main__':
    with serve(ROOT/'out') as url, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('SPARK_CHROMIUM') or shutil.which('chromium'))
        run(browser)
        browser.close()
