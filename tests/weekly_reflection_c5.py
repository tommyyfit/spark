"""Weekly reflection: real rendered app, synthetic local records, no writes. Build first."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread
from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass


@contextmanager
def serve(path):
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(path))) as http:
        Thread(target=http.serve_forever,daemon=True).start()
        try:
            yield f'http://127.0.0.1:{http.server_port}/'
        finally:
            http.shutdown()


def fixture(page, kind):
    page.evaluate("""kind=>{
      const at = n=>{const t=new Date(); t.setHours(12,0,0,0); t.setDate(t.getDate()+n); return t;};
      const k=n=>localDateKey(at(n));
      state.dailyStats={};state.dailyXp={};state.activityHistory=[];state.moodEntries={};
      state.dailyStats[k(-7)]={wins:10};state.dailyStats[k(1)]={focusSessions:4};
      if(kind==='mixed'){
        state.dailyStats[k(-3)]={resetSeconds:90};
        state.moodEntries[k(-1)]={mood:4,get note(){throw Error('weekly renderer read a private note')}};
        state.dailyStats[k(-1)]={moodCheckins:1};
        state.dailyStats[k(0)]={moodCheckins:1};
      }else if(kind==='past-evidence'){state.dailyXp[k(-4)]=5;}
      else if(kind==='missing-label'){state.dailyStats[k(0)]={moodCheckins:1};}
      const saved=Object.getOwnPropertyDescriptor(state,'journalEntries');
      try{
        Object.defineProperty(state,'journalEntries',{configurable:true,get(){throw Error('weekly renderer read the journal')}}); 
        renderGentleWeek();
      }finally{
        if(saved)Object.defineProperty(state,'journalEntries',saved);else delete state.journalEntries;
        // The throwing getter tests this synchronous renderer only; unrelated whole-app
        // serialization may legitimately read a saved mood note after the test returns.
        if (kind==='mixed') Object.defineProperty(state.moodEntries[k(-1)],'note',{value:'',configurable:true,enumerable:true});
      }
    }""",kind)


def run(browser, content, baseline=False, evidence=None):
    with serve(content) as url:
        for w,h in [(320,640),(390,844),(1360,844)]:
            p=browser.new_page(viewport={'width':w,'height':h},locale='en-US',timezone_id='Europe/Prague',reduced_motion='reduce')
            errors=[]
            p.on('pageerror',lambda err:errors.append(str(err)))
            p.goto(url+'#/progress')
            card=p.locator('#view-progress .spark-week')
            expect(card).to_be_visible()
            prefs=p.evaluate('JSON.stringify(localStorage)')
            fixture(p,'mixed')
            metrics=card.locator('#sparkWeekMetrics')
            if not baseline:
                expect(card.locator('#sparkWeekSummary')).to_have_text('3 days with recorded activity.')
                expect(metrics).to_contain_text('1m 30s')
                expect(metrics).to_contain_text('2days with a check-in')
                expect(card.locator('#sparkWeekMoods .has-entry')).to_have_count(2)
                expect(card.locator('#sparkWeekMoods')).to_contain_text('Mood not saved')
                expect(card.locator('#sparkWeekMoods')).to_contain_text('Good')
                expect(card.locator('#sparkWeekMoodNote')).to_contain_text('without a saved mood')
            assert card.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
            if evidence:
                card.screenshot(path=str(evidence/f'{"before" if baseline else "after"}-weekly-{w}.png'),animations='disabled')
            fixture(p,'missing-label')
            if not baseline:
                expect(metrics).to_have_text('1day with a check-in')
                expect(card.locator('#sparkWeekMoods')).to_contain_text('Mood not saved')
            fixture(p,'past-evidence')
            if not baseline:
                expect(card.locator('#sparkWeekSummary')).to_have_text('One day with recorded activity. No session breakdown is available for these dates.')
                expect(metrics).to_be_hidden()
            fixture(p,'empty')
            if not baseline:
                expect(card.locator('#sparkWeekSummary')).to_have_text('No activity recorded for these seven days.')
                expect(metrics).to_be_hidden()
                expect(card.locator('#sparkWeekMoods')).to_be_hidden()
            assert prefs==p.evaluate('JSON.stringify(localStorage)'), 'display wrote to local storage'
            # The journal access sentinel was removed before this user-triggered action.
            # Remove our synthetic private getter too: the normal notebook may legitimately save its own state.
            p.evaluate('state.moodEntries={}')
            card.locator('[data-week-reflection]').click()
            expect(p.locator('#journalReflectionPrompt')).to_have_text(card.locator('#sparkWeekPrompt').inner_text())
            p.keyboard.press('Escape')
            expect(p.locator('#sparkJournal')).not_to_be_visible()
            assert not errors,errors
            print(f'PASS {"baseline" if baseline else "candidate"} {w}x{h}: weekly states, date range, journal handoff, no writes or private reads',flush=True)
            p.close()


if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]
    ev=Path(os.environ['SPARK_SCREENSHOTS']) if 'SPARK_SCREENSHOTS' in os.environ else None
    if ev:ev.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('SPARK_CHROMIUM') or os.getenv('CHROMIUM_EXECUTABLE') or shutil.which('chromium'))
        try:
            if os.getenv('SPARK_BASELINE_OUT'):run(browser,Path(os.environ['SPARK_BASELINE_OUT']),True,ev)
            run(browser,root/'out',False,ev)
        finally:browser.close()
