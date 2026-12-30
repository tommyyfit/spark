"""Cross-route regression for in-progress dialogs, topmost focus and public page names."""
import os
import shutil
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from browser import Handler, OUT


def check(browser, url, width, reduced_motion):
    ctx = browser.new_context(viewport={'width': width, 'height': 820}, reduced_motion=reduced_motion)
    p = ctx.new_page()
    p.set_default_timeout(4000)
    p.goto(url)
    nav = p.locator('.mobile-nav' if width < 820 else '.desktop-nav.app-nav')
    nav.locator('[data-view=explore]').click()
    trigger = p.locator('#view-explore [data-spark-tool=thought]')
    trigger.click()
    tool = p.locator('#sparkToolDialog')
    field = tool.locator('textarea')
    field.fill('Temporary browser fixture')
    p.evaluate('history.back()')
    expect(p).to_have_url(url + '/#/today')
    # The browser has changed history, but navigating is deferred until the writer
    # intentionally closes: no lost practice or in-memory text.
    expect(tool).to_be_visible()
    expect(field).to_have_value('Temporary browser fixture')
    expect(p.locator('#view-explore')).to_be_visible()
    # Forward cancels the pending Back without closing a modal or adding entries.
    history_length = p.evaluate('history.length')
    p.evaluate('history.forward()')
    expect(p).to_have_url(url + '/#/explore')
    expect(field).to_have_value('Temporary browser fixture')
    p.evaluate('history.back()')
    expect(p).to_have_url(url + '/#/today')
    assert p.evaluate('history.length') == history_length
    p.keyboard.press('Escape')
    expect(p.locator('#view-dashboard')).to_be_visible()
    expect(tool).not_to_be_visible()
    expect(p.locator('#view-dashboard h2').first).to_be_focused()

    # With layered help, close the top layer without clearing the journal below.
    nav.locator('[data-view=explore]').click()
    p.locator('#view-explore .nav-link[data-view=focus]').first.click()
    p.evaluate('history.back()')
    expect(p.locator('#view-explore')).to_be_visible()
    nav.locator('[data-view=dashboard]').click()
    p.locator('.today-journal').click()
    journal = p.locator('#sparkJournal')
    note = journal.locator('#journalText')
    note.fill('Keep this tab draft')
    journal.locator('[data-support]').click()
    help_dialog = p.locator('#supportDialog')
    p.evaluate('history.back()')
    expect(p).to_have_url(url + '/#/explore')
    expect(help_dialog).to_be_visible()
    expect(journal).to_be_visible()
    p.keyboard.press('Escape')
    expect(help_dialog).not_to_be_visible()
    expect(journal).to_be_visible()
    expect(note).to_have_value('Keep this tab draft')
    p.keyboard.press('Escape')
    expect(p.locator('#view-explore')).to_be_visible()
    expect(p.locator('#view-explore h2').first).to_be_focused()

    # Read-only sources can safely close with history. No note or progress
    # leaks to the tab title, route or navigation announcement.
    nav.locator('[data-view=progress]').click()
    p.locator('.spark-signature [data-spark-tool=sources]').click()
    expect(tool).to_be_visible()
    p.evaluate('history.back()')
    expect(p.locator('#view-explore')).to_be_visible()
    expect(tool).not_to_be_visible()
    expect(p).to_have_title('Explore | SPARK')
    nav.locator('[data-view=dashboard]').focus()
    p.keyboard.press('Enter')
    expect(p.locator('#view-dashboard h2').first).to_be_focused()
    expect(p).to_have_title('Today | SPARK')
    expect(nav.locator('button[aria-current=page]')).to_have_count(1)
    ctx.close()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(OUT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
        for width, motion in [(1280, 'no-preference'), (390, 'reduce')]:
            check(b, 'http://127.0.0.1:' + str(server.server_port), width, motion)
        b.close()
        server.shutdown()
    print('PASS: history preserves work, nested support, read-only dismissal, route focus and page identity on desktop and mobile.')
