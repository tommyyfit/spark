"""Integration checks with a real, local Chromium profile and the Pages response headers."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from pathlib import Path
from threading import Thread
import json
import shutil
import tempfile

from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parents[1] / 'out'


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        for line in (OUT / '_headers').read_text().splitlines()[1:]:
            self.send_header(*line.strip().split(': ', 1))
        super().end_headers()

    def log_message(self, *args):
        pass


def check(browser, url, folder):
    context = browser.new_context(viewport={'width': 390, 'height': 820}, reduced_motion='reduce')
    page = context.new_page()
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
    page.on('request', lambda req: errors.append(req.url) if not req.url.startswith((url, 'blob:')) or req.method != 'GET' else None)
    page.on('dialog', lambda dialog: dialog.accept())
    page.add_init_script('''delete window.showSaveFilePicker;
      window.tracks = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function(...args) {
        this.addEventListener('ended', () => window.tracks--);
        window.tracks++;
        return start.apply(this,args);
      };''')
    # Avoid injecting eval-based polling under the release Content Security Policy.
    def wait_for(expression):
        for _ in range(100):
            if page.evaluate(expression):
                return
            page.wait_for_timeout(80)
        raise AssertionError((expression, errors))

    page.goto(url)
    wait_for('navigator.serviceWorker.controller !== null')
    assert page.evaluate('state.gentleMode && !state.sound && !state.notifications')
    click = page.click
    for width in [320, 768, 1280, 390]:
        page.set_viewport_size({'width':width, 'height':820})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if width <= 768:
            nav = page.locator('.mobile-nav').bounding_box()
            assert nav and 700 < nav['y'] < 800
        assert page.locator('#topbar [data-support]').is_visible()
    click('#view-dashboard [data-checkin]')
    assert page.locator('#moodDialog').is_visible()
    page.keyboard.press('Escape')
    for view, control in [('reset', '#startBreathing'), ('focus', '#startFocus')]:
        click(f'.daily-tools [data-view={view}]')
        assert page.locator(control).is_visible()
        click('.mobile-nav [data-view=dashboard]')
    click('.mobile-nav [data-view=settings]')
    assert page.locator('#view-settings .theme-row').is_visible()
    assert page.locator('#view-settings .setting-row').first.is_visible()
    disclosures = page.locator('#view-settings details.settings-more')
    assert disclosures.count() == 3
    for section in disclosures.all():
        initially_open=section.get_attribute('open') is not None
        if not initially_open: section.locator('summary').click()
        assert section.locator('button:visible').count() >= 1
        if not initially_open: section.locator('summary').click()
    assert page.locator('#openRecoveryCenter').is_visible()
    click('.mobile-nav [data-view=dashboard]')
    print('PASS daily shortcuts, check-in and settings groups')
    click('#pauseRoomStart')
    assert page.evaluate('tracks === 0')
    page.select_option('#pauseSound', 'shore')
    wait_for('tracks === 1')
    page.select_option('#pauseSound', 'rain')
    wait_for('tracks === 1')
    click('#mindfulDialog [data-support]')
    wait_for('tracks === 0')
    assert page.locator('#mindfulDialog').get_attribute('data-session') == 'paused'
    assert set(page.locator('#supportDialog a[href^="tel:"]').evaluate_all('(links)=>links.map(a=>a.getAttribute("href"))')) == {'tel:112','tel:155','tel:911','tel:116123','tel:116111','tel:988'}
    click('#supportDialog button')
    click('#mindfulStart')
    wait_for('tracks === 1')
    click('#mindfulClose')
    wait_for('tracks === 0')
    print('PASS navigation, pause, help and sound lifecycle')
    click('.pause-room-more > summary')
    click('[data-spark-tool=low]')
    page.fill('#sparkToolContent textarea', 'temporary writing')
    for _ in range(3):
        click('#sparkToolContent .spark-tool-primary')
    click('#sparkToolClose')
    wait_for("!document.querySelector('#sparkToolContent textarea')")
    click('.pause-room-more > summary')
    assert page.evaluate("!JSON.stringify([localStorage,sessionStorage]).includes('temporary writing')")
    click('.today-journal')
    page.fill('#journalText', 'Synthetic draft')
    page.reload()
    click('.today-journal')
    assert page.input_value('#journalText') == 'Synthetic draft'
    click('#journalDiscard')
    assert page.input_value('#journalText') == ''
    page.fill('#journalText','First note')
    page.select_option('#journalMood','calm')
    click('#journalSave')
    click('#journalList button:text("Edit")')
    note = '<b>Only a literal test note</b>'
    page.fill('#journalText', note)
    click('#journalSave')
    assert page.inner_text('#journalList p:first-of-type') == note
    assert page.locator('#journalList b').count() == 0
    with page.expect_download() as exported:
        click('#journalExport')
    assert json.loads(exported.value.path().read_text())['entries'][0]['text'] == note
    click('#journalClose')
    click('.mobile-nav [data-view=settings]')
    click('#backupNow')
    page.uncheck('#backupProtect')
    with page.expect_download() as exported:
        click('#backupChoiceSubmit')
    backup = Path(folder) / 'test.sparkbackup'
    exported.value.save_as(backup)
    assert json.loads(backup.read_text())['state']['journalEntries'][0]['text'] == note
    click('.mobile-nav [data-view=dashboard]')
    click('.today-journal')
    click('#journalList button:text("Delete")')
    assert page.locator('#journalList li').count() == 0
    click('#journalClose')
    click('.mobile-nav [data-view=settings]')
    click('#openRecoveryCenter')
    page.set_input_files('#backupFileInput', {'name':'broken.sparkbackup', 'mimeType':'application/json', 'buffer':b'{}'})
    page.get_by_text('This is not a SPARK backup file.').wait_for()
    assert page.evaluate('state.journalEntries.length === 0')
    page.set_input_files('#backupFileInput', backup)
    wait_for("state.journalEntries?.length === 1 && !document.querySelector('#recoveryCenterDialog').open")
    page.reload()
    if not page.locator('#view-dashboard').is_visible():
        click('.mobile-nav [data-view=dashboard]')
    click('.today-journal')
    assert page.inner_text('#journalList p:first-of-type') == note
    click('#journalClose')
    print('PASS temporary writing, draft, journal CRUD, JSON and full backup round trip')
    click('.mobile-nav [data-view=explore]')
    click('#view-explore [data-view=focus]')
    assert page.locator('#topbar [data-support]').is_visible()
    assert page.get_attribute('.mobile-nav [data-view=explore]', 'aria-current') == 'page'
    click('#focusAudioToggle')
    assert page.get_attribute('#focusAudioToggle','aria-pressed') == 'true'
    click('#startFocus')
    wait_for('!!focusTimerId')
    click('.mobile-nav [data-view=explore]')
    assert page.evaluate('!focusTimerId')
    click('#view-explore [data-view=reset]')
    click('#startBreathing')
    wait_for('!!breathTimerId')
    click('.mobile-nav [data-view=progress]')
    assert page.evaluate('!breathTimerId')
    print('PASS focus, breathing and progress')
    click('.mobile-nav [data-view=dashboard]')
    click('.pause-room-more > summary')
    click('[data-pause-choice=checkin]')
    click('#sparkPauseGo')
    click('[data-mood="1"]')
    page.fill('#moodNote', 'Synthetic mood note')
    click('#moodDialog [data-support]')
    page.keyboard.press('Escape')
    assert page.locator("#moodDialog").is_visible() and not page.locator("#supportDialog").is_visible()
    assert page.input_value('#moodNote') == 'Synthetic mood note'
    click('#saveMood')
    wait_for("state.moodEntries[localDateKey()]?.note === 'Synthetic mood note'")
    print('PASS mood check-in and support without losing draft')
    context.set_offline(True)
    page.reload()
    if not page.locator('#view-dashboard').is_visible():
        click('.mobile-nav [data-view=dashboard]')
    click('.today-journal')
    assert page.inner_text('#journalList p:first-of-type') == note
    click('#journalClose')
    click('#topbar [data-support]')
    assert page.locator('#supportDialog').is_visible()
    assert not errors, errors
    print('PASS offline restart, local data, support, CSP and network checks')
    context.close()


def check_navigation_visibility(browser, url):
    """Navigation must not make the destination or persistent chrome disappear."""
    for width, height in [(390, 844), (1440, 900), (1920, 1080)]:
        context = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='no-preference')
        page = context.new_page()
        page.goto(url)
        assert page.evaluate('state.motion === true'), 'test requires motion enabled'
        nav = '.mobile-nav' if width <= 820 else '#topbar'
        for destination in ('explore', 'progress', 'dashboard', 'explore', 'dashboard'):
            page.locator(f'{nav} [data-view={destination}]').filter(visible=True).first.click()
            frames = page.evaluate("""
                () => new Promise(resolve => {
                    const samples = [];
                    const started = performance.now();
                    function sample(now) {
                        const view = document.querySelector('.view.active');
                        const header = document.querySelector('#topbar');
                        const v = getComputedStyle(view), h = getComputedStyle(header);
                        samples.push([view.id, v.opacity, h.opacity, v.animationName, h.animationName,
                                      document.querySelectorAll('.view.active').length]);
                        if (now - started < 650) requestAnimationFrame(sample);
                        else resolve(samples);
                    }
                    requestAnimationFrame(sample);
                })
            """)
            assert frames and all(x == [f'view-{destination}', '1', '1', 'none', 'none', 1] for x in frames), frames
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if width > 820:
            header = page.locator('#topbar').bounding_box()
            assert header['x'] == 0 and header['width'] >= width - 18, header
        context.close()
    print('PASS stable navigation across desktop and mobile with motion enabled')


def check_clarity_routes(browser, url):
    context = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='no-preference')
    page = context.new_page()
    page.goto(url + '#/progress')
    page.locator('#view-progress.active').wait_for()
    assert page.locator('#view-progress .page-top>.back').is_hidden()
    assert page.locator('#view-progress .chart-panel').is_hidden()
    assert page.locator('#sparkWeekSummary').inner_text().startswith('No activities')
    assert page.locator('#v24StatsCalendar [role=gridcell][aria-label*="No entry"]').count() > 0
    assert '0 XP' not in page.locator('#v24StatsCalendar').inner_text()
    desktop=page.locator('#topbar .app-nav')
    desktop.locator('[data-view=explore]').click()
    assert page.url.endswith('#/explore')
    assert page.locator('#view-explore .spark-practice-duration').count()==6
    page.go_back()
    page.locator('#view-progress.active').wait_for()
    page.go_forward()
    page.locator('#view-explore.active').wait_for()
    page.reload()
    page.locator('#view-explore.active').wait_for()
    desktop.locator('[data-view=dashboard]').click()
    assert page.locator('#pauseRoomStart').is_visible()
    page.locator('.pause-room-more > summary').click()
    page.locator('#todayPickToggle').click()
    assert page.locator('#todayPickPanel').is_visible()
    page.locator('#todayPickFind').click()
    assert page.evaluate('document.activeElement.classList.contains("today-pick-marked")')
    page.locator('.pause-room-more > summary').click()
    assert page.locator('#todayPickPanel').is_hidden()
    page.locator('#topbar [data-view=settings]').filter(visible=True).first.click()
    assert page.locator('#view-settings').is_visible()
    assert page.locator('#view-settings .page-top>.back').is_hidden()
    assert 'No backup file exported yet' in page.locator('#backupSettingsSummary').inner_text()
    page.locator('#openRecoveryCenter').click()
    assert page.locator('#recoveryExport').is_visible()
    assert page.locator('#backupExternalStatus').inner_text() == 'Not exported yet'
    assert page.locator('#runFullDiagnostics').is_hidden()
    page.locator('.recovery-advanced summary').click()
    assert page.locator('#runFullDiagnostics').is_visible()
    page.keyboard.press('Escape')
    context.close()
    print('PASS 0.5.2 routes, chooser, truthful empty Progress and backup clarity')


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(OUT))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder:
            browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
            check(browser, f'http://127.0.0.1:{server.server_port}/', folder)
            check_navigation_visibility(browser, f'http://127.0.0.1:{server.server_port}/')
            check_clarity_routes(browser, f'http://127.0.0.1:{server.server_port}/')
            browser.close()
        server.shutdown()
