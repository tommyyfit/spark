"""Calendar regression on synthetic local state. Run build.py first."""
import os
from functools import partial
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass

def check(browser,url,width,height):
    ctx=browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce')
    p=ctx.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
    # Mid-month, at noon: deterministic January→December rollover, with future dates.
    p.clock.set_fixed_time('2026-01-15T12:00:00')
    p.goto(url)
    p.locator('#topbar [data-view=progress],.mobile-nav [data-view=progress]').filter(visible=True).first.click()
    g=p.locator('#v24StatsCalendar')
    assert g.locator('[role=row]').count()==6
    assert g.locator('[role=columnheader]').count()==7
    assert g.locator('[role=row] > [role=gridcell]').count()==31
    assert g.locator('[aria-disabled=true]').count()==16
    assert g.locator('[tabindex="0"]').count()==1
    today=g.locator('[aria-current=date]');expect(today).to_have_attribute('tabindex','0')
    before=p.evaluate('JSON.stringify(state)')
    today.focus();p.keyboard.press('ArrowLeft')
    day=g.locator('[data-v28-day="14"]'); expect(day).to_be_focused()
    p.keyboard.press('ArrowUp');expect(g.locator('[data-v28-day="7"]')).to_be_focused()
    p.keyboard.press('Home');expect(g.locator('[data-v28-day="5"]')).to_be_focused()
    p.keyboard.press('End');expect(g.locator('[data-v28-day="11"]')).to_be_focused()
    p.keyboard.press('ArrowDown');expect(today).to_be_focused()
    p.keyboard.press('ArrowRight');expect(today).to_be_focused()
    p.keyboard.press('Tab');assert not p.evaluate('document.activeElement.closest("#v24StatsCalendar")!==null')
    p.keyboard.press('Shift+Tab');expect(today).to_be_focused()
    p.keyboard.press('Enter');dlg=p.locator('#v28DaySheet')
    expect(dlg).to_be_visible();expect(dlg.locator('#v28SheetList')).to_contain_text('No activity recorded');p.keyboard.press('Escape');expect(today).to_be_focused()
    g.locator('[aria-disabled=true]').first.click(force=True);expect(dlg).not_to_be_visible()
    p.locator('#v24CalendarPrev').click();expect(p.locator('#v24CalendarMonth')).to_contain_text('December')
    assert g.locator('[data-v28-day]').count()==31
    p.locator('#v24CalendarNext').click();expect(p.locator('#v24CalendarNext')).to_be_disabled()
    assert p.evaluate('JSON.stringify(state)')==before
    # In-memory fixtures only. A throwing getter proves the calendar never samples note text.
    p.evaluate("""() => {
      const key=localDateKey();
      state.moodEntries ||= {};
      state.moodEntries[key]={mood:3,get note(){throw Error('private note read')}};
      const saved=Object.getOwnPropertyDescriptor(state,'journalEntries');
      Object.defineProperty(state,'journalEntries',{configurable:true,get(){throw Error('journal read')}});
      try { v24RenderCalendar(); } finally {
        if (saved) Object.defineProperty(state,'journalEntries',saved); else delete state.journalEntries;
      }
    }""")
    expect(today).to_have_attribute('aria-label',__import__('re').compile('Activity recorded'))
    today.focus();p.evaluate('v24RenderCalendar()');expect(today).to_be_focused()
    p.keyboard.press('Space');expect(dlg.locator('#v28SheetList')).to_contain_text('Activity was recorded')
    expect(dlg.locator('#v28SheetTotals')).to_be_empty();p.keyboard.press('Escape');expect(today).to_be_focused()
    assert g.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    assert g.locator('[data-v28-day]').first.bounding_box()['width']>=24
    assert not errs,errs
    if os.getenv('CALENDAR_SCREENS'):
        directory=Path(os.environ['CALENDAR_SCREENS']);directory.mkdir(parents=True,exist_ok=True)
        p.locator('.v24-calendar-panel').screenshot(path=str(directory/f'after-{width}.png'))
    print(f'{width}: one tab stop, six semantic rows, arrows/Home/End, read-only empty days, month rollover, honest aggregate-only detail, private note untouched, focus after Escape, no data change.')
    ctx.close()

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=ROOT/'out')) as s:
        Thread(target=s.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as pw:
                b=pw.chromium.launch(executable_path=os.getenv('SPARK_CHROMIUM') or os.getenv('CHROMIUM_EXECUTABLE'),args=['--no-sandbox'])
                for w,h in [(320,640),(390,844),(1360,844)]:check(b,'http://127.0.0.1:'+str(s.server_port),w,h)
                b.close()
        finally:s.shutdown()
