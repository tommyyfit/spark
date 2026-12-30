"""Cross-app interaction regression for the real shared surfaces, safe dialog dismissal,
and initial / user-controlled Settings disclosures. No production data is used."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os,shutil
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'out'
ART=Path(os.getenv('SCREENSHOT_DIR','/tmp/spark055-checks'))
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass

def go(page,view):
    page.locator(f'#topbar [data-view={view}],.mobile-nav [data-view={view}]').filter(visible=True).first.click()
    expect(page.locator(f'#view-{view}')).to_be_visible()

def outside(page,modal):
    b=modal.bounding_box()
    if b['x']>4:return (2,min(page.viewport_size['height']-2,b['y']+b['height']/2))
    if b['y']>4:return (min(page.viewport_size['width']-2,b['x']+b['width']/2),2)
    if b['x']+b['width']<page.viewport_size['width']-4:return(page.viewport_size['width']-2,b['y']+b['height']/2)
    raise AssertionError(('No visible backdrop',b,page.viewport_size))

def dismiss(page,modal,touch=False):
    x,y=outside(page,modal)
    if touch:page.touchscreen.tap(x,y)
    else:page.mouse.click(x,y)
    expect(modal).not_to_be_visible()

def check_hover(page,selector,*,shot=None):
    row=page.locator(selector).filter(visible=True).first
    expect(row).to_be_visible()
    row.scroll_into_view_if_needed()
    page.mouse.move(0,0);page.wait_for_timeout(280)
    start=row.bounding_box()
    bg_before=row.evaluate('el=>getComputedStyle(el).backgroundColor')
    row.hover();page.wait_for_timeout(320)
    assert row.bounding_box()==start,(selector,start,row.bounding_box())
    info=row.evaluate('el=>{const s=getComputedStyle(el);return [s.transform,s.boxShadow,s.backgroundColor,s.transitionDuration]}')
    assert info[0]=='none',(selector,info)
    assert 'inset' in info[1] and info[2]!=bg_before,(selector,bg_before,info)
    if shot: page.screenshot(path=str(ART/shot))
    page.keyboard.press('Tab');row.focus()
    assert row.evaluate('el=>getComputedStyle(el).outlineStyle')=='solid',selector
    row.evaluate('el=>el.blur()')
    page.mouse.move(0,0)

def desktop(browser,url):
    context=browser.new_context(viewport={'width':1360,'height':920},reduced_motion='no-preference')
    p=context.new_page();p.goto(url)
    assert p.locator('body').evaluate('el=>el.classList.contains("motion-pass")')
    go(p,'dashboard')
    check_hover(p,'.daily-tools [data-view=focus]',shot='today-hover.png')
    mark=p.locator('.daily-tools [data-view=focus] .today-tool-mark>svg')
    p.locator('.daily-tools [data-view=focus]').hover();p.wait_for_timeout(320)
    assert mark.evaluate('el=>getComputedStyle(el).transform')!='none'
    p.locator('.pause-room-more>summary').click()
    check_hover(p,'.pause-room-grid button')
    go(p,'explore')
    check_hover(p,'.spark-v43-path[data-view=focus]',shot='explore-hover.png')
    check_hover(p,'.spark-toolkit-grid button')
    go(p,'progress')
    check_hover(p,'#view-progress .week-checkin button',shot='progress-hover.png')
    cal=p.locator('.v24-calendar-day[tabindex]').filter(visible=True).first
    expect(cal).to_be_visible()
    check_hover(p,'.v24-calendar-day[tabindex]')
    cal.click();day=p.locator('#v28DaySheet');expect(day).to_be_visible()
    dismiss(p,day)
    go(p,'settings')
    check_hover(p,'#aboutSpark',shot='settings-hover.png')
    check_hover(p,'.v26-environment-grid button')
    check_hover(p,'[data-settings-disclosure=setup]>summary')
    expect(p.locator('[data-settings-disclosure=setup]')).to_have_attribute('open','')
    expect(p.locator('[data-settings-disclosure=storage]')).to_have_attribute('open','')
    expect(p.locator('#resetAll')).to_be_hidden()
    p.locator('[data-settings-disclosure=setup]>summary').click()
    expect(p.locator('#customizeDashboardSettings')).to_be_hidden()
    go(p,'dashboard');go(p,'settings')
    expect(p.locator('#customizeDashboardSettings')).to_be_hidden()
    p.reload();go(p,'settings')
    expect(p.locator('#customizeDashboardSettings')).to_be_hidden()
    p.locator('[data-settings-disclosure=setup]>summary').click()
    expect(p.locator('#customizeDashboardSettings')).to_be_visible()
    p.screenshot(path=str(ART/'settings-expanded.png'))
    # Read-only dialogs: same outside-click policy, same focus behavior.
    for opener,selector in [('#aboutSpark','#aboutDialog'),('#sparkCreatorOpen','#sparkCreatorDialog'),('.spark-signature [data-spark-tool=sources]','#sparkToolDialog'),('#topbar [data-support]','#supportDialog'),('#customizeDashboardSettings','#v24DashboardDialog')]:
        launch=p.locator(opener);launch.click()
        modal=p.locator(selector);expect(modal).to_be_visible()
        b=modal.bounding_box()
        px,py=b['x']+7,b['y']+7
        p.mouse.click(px,py);expect(modal).to_be_visible()
        x,y=outside(p,modal)
        p.mouse.move(px,py);p.mouse.down();p.mouse.move(x,y,steps=4);p.mouse.up()
        expect(modal).to_be_visible()
        dismiss(p,modal);expect(launch).to_be_focused()
        launch.click();p.keyboard.press('Escape');expect(modal).not_to_be_visible();expect(launch).to_be_focused()
    # Read-only help layered over journal must close only itself and preserve draft.
    go(p,'dashboard')
    p.locator('.today-journal').click()
    journal=p.locator('#sparkJournal');expect(journal).to_be_visible()
    note=p.locator('#journalText');note.fill('Synthetic draft retained after support')
    journal.locator('[data-support]').click()
    help=p.locator('#supportDialog');expect(help).to_be_visible();dismiss(p,help)
    expect(journal).to_be_visible();expect(note).to_have_value('Synthetic draft retained after support')
    p.mouse.click(*outside(p,journal));expect(journal).to_be_visible()
    p.keyboard.press('Escape');expect(journal).not_to_be_visible()
    # Protected backup/recovery remains deliberate; no incidental backdrop close.
    go(p,'settings');p.locator('#openRecoveryCenter').click()
    recovery=p.locator('#recoveryCenterDialog');expect(recovery).to_be_visible()
    p.mouse.click(*outside(p,recovery));expect(recovery).to_be_visible()
    p.keyboard.press('Escape');expect(recovery).not_to_be_visible()
    p.locator('[data-settings-disclosure=reset]>summary').click()
    reset=p.locator('#resetAll');expect(reset).to_be_visible()
    p.on('dialog',lambda dialog:dialog.dismiss())
    prev=p.evaluate('JSON.stringify(state)')
    reset.click()
    assert p.evaluate('JSON.stringify(state)')==prev,'Dismissed destructive confirmation changed state'
    # User's in-app motion toggle disables the same child and surface animations.
    toggle=p.locator('#settingMotion');p.locator('label.switch').filter(has=toggle).click();assert not toggle.is_checked()
    go(p,'dashboard');p.locator('.daily-tools [data-view=focus]').hover()
    assert mark.evaluate('el=>getComputedStyle(el).transform')=='none'
    assert mark.evaluate('el=>getComputedStyle(el).transitionDuration')=='0s'
    context.close()

def phone(browser,url,width):
    context=browser.new_context(viewport={'width':width,'height':844},has_touch=True,is_mobile=True,reduced_motion='reduce')
    p=context.new_page();p.goto(url)
    go(p,'dashboard')
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.locator('.daily-tools [data-view=focus]').tap();expect(p.locator('#view-focus')).to_be_visible()
    go(p,'dashboard');p.locator('.daily-tools [data-view=reset]').tap();expect(p.locator('#view-reset')).to_be_visible()
    go(p,'explore');p.locator('.spark-v43-path[data-view=focus]').tap();expect(p.locator('#view-focus')).to_be_visible()
    go(p,'progress');expect(p.locator('#view-progress')).to_be_visible()
    go(p,'settings')
    expect(p.locator('#customizeDashboardSettings')).to_be_visible()
    expect(p.locator('#sparkV433StorageCheck')).to_be_visible()
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(p.locator('#resetAll')).to_be_hidden()
    for opener,selector in [('#aboutSpark','#aboutDialog'),('.spark-signature [data-spark-tool=sources]','#sparkToolDialog'),('.spark-signature [data-support]','#supportDialog')]:
        p.locator(opener).tap();modal=p.locator(selector);expect(modal).to_be_visible();dismiss(p,modal,touch=True)
    p.evaluate('window.scrollTo(0,0)')
    p.screenshot(path=str(ART/f'mobile-{width}.png'))
    context.close()

if __name__=='__main__':
    ART.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(OUT))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
        url=f'http://127.0.0.1:{server.server_port}/'
        desktop(browser,url)
        for width in [390,320]:phone(browser,url,width)
        browser.close();server.shutdown()
    print('PASS cross-app desktop/mobile, stable shared hover/focus, Settings defaults and persistence, safe informational dialogs, nested draft retention, reset/recovery safeguards and motion opt-out.')
