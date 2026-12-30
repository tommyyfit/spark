"""Calendar work budget and compatibility. Use synthetic data only. Build first."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

def check(browser, url, width, report_only, screens):
    context=browser.new_context(viewport={"width":width,"height":844},timezone_id='America/New_York',locale='en-US',reduced_motion="reduce")
    page=context.new_page()
    errors=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.set_fixed_time('2026-07-17T14:00:00Z')
    page.goto(url)
    page.wait_for_function("typeof v24RenderCalendar==='function' && typeof currentView==='string'")
    # Work counts, not arbitrary millisecond thresholds. Only instrument the
    # calendar itself, not unrelated consumers of the shared activity history.
    initial=page.locator('#v24StatsCalendar [role=gridcell]').count()
    page.evaluate(r"""() => {
      const row=(at)=>({id:'sample-'+at,type:'focus', at, duration:5, xp:0, label:'Test focus'});
      const rows=Array.from({length:177},(_,i)=>row(Date.UTC(2026,0,1,6,i)));
      rows.push(row(Date.UTC(2026,6,1,3,59)), row(Date.UTC(2026,6,1,4,0)), row(Date.UTC(2026,6,4,12,30)));
      window.work={calls:0, visits:0, inside:false};
      state.activityHistory=rows;v22EnsureState(state);
      state.activityHistory=new Proxy(state.activityHistory,{get(o,k,rec){
        if (work.inside && typeof k==='string' && /^\d+$/.test(k)) work.visits++;
        return Reflect.get(o,k,rec);
      }});
      const previous=v24RenderCalendar;
      v24RenderCalendar=function(...args){
        work.calls++; work.inside=true; try {return previous(...args)} finally {work.inside=false}
      };
    }""")
    page.evaluate("showView('settings'); work.calls=work.visits=0; render()")
    hidden=page.evaluate('({calls:work.calls,visits:work.visits})')
    page.evaluate("work.calls=work.visits=0; showView('progress')")
    navigation=page.evaluate('({calls:work.calls,visits:work.visits})')
    page.evaluate("work.calls=work.visits=0; render()")
    visible=page.evaluate('({calls:work.calls,visits:work.visits})')
    grid=page.locator('#v24StatsCalendar')
    cell=lambda key:grid.locator(f'[data-date="{key}"]')
    expect(cell('2026-07-01')).to_have_attribute('aria-label',__import__('re').compile('Activity recorded'))
    expect(cell('2026-07-04')).to_have_attribute('aria-label',__import__('re').compile('Activity recorded'))
    expect(cell('2026-07-02')).to_have_attribute('aria-label',__import__('re').compile('No entry'))
    expect(cell('2026-07-18')).to_have_attribute('aria-disabled','true')
    if screens:
        screens.mkdir(parents=True,exist_ok=True)
        page.locator('.v24-calendar-panel').screenshot(path=str(screens/f'calendar-{width}.png'))
    page.locator('#v24CalendarPrev').click()
    expect(cell('2026-06-30')).to_have_attribute('aria-label',__import__('re').compile('Activity recorded'))
    page.locator('#v24CalendarNext').click()
    cell('2026-07-04').focus();page.keyboard.press('Enter')
    expect(page.locator('#v28DaySheet')).to_be_visible()
    expect(page.locator('#v28SheetList')).to_contain_text('Test focus')
    page.keyboard.press('Escape')
    expect(cell('2026-07-04')).to_be_focused()
    page.evaluate("""showView('explore');state.activityHistory.push({id:'new',at:Date.UTC(2026,6,2,12),type:'quick',label:'New in another view'});render();showView('progress')""")
    expect(cell('2026-07-02')).to_have_attribute('aria-label',__import__('re').compile('Activity recorded'))
    print(f'{width}px: initial hidden cells={initial}; hidden global render={hidden}; opening Progress={navigation}; visible global render={visible}',flush=True)
    if not report_only:
        assert initial==0 and hidden=={'calls':0,'visits':0}
        assert navigation==visible=={'calls':1,'visits':180}
    assert not errors,errors
    context.close()

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--baseline',action='store_true',help='Measure older render cost without applying new budget.')
    args.add_argument('--screens',type=Path)
    opt=args.parse_args()
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=Path(__file__).resolve().parents[1]/'out')) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        b=pw.chromium.launch(executable_path=os.getenv('SPARK_CHROMIUM'),args=['--no-sandbox'])
        for width in (390,1360): check(b,f'http://127.0.0.1:{server.server_port}/',width,opt.baseline,opt.screens)
        b.close();server.shutdown()
