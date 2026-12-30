"""Verify truthful file activity in synthetic browser profiles; never access user data."""
import argparse
from functools import partial
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from browser import Handler, OUT


def check(browser, url, width, evidence=None, before=False):
    height = 844
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              reduced_motion='reduce', service_workers='block', locale='en-US')
    p = ctx.new_page()
    p.set_default_timeout(6000)
    p.goto(url + '#/settings')
    card = p.locator('.backup-settings-card')
    btn = p.locator('#openRecoveryCenter')
    expect(btn).to_be_visible()
    if not before:
        expect(p.locator('#backupSettingsFile')).to_have_text('No backup file recorded for this save.')
        size = p.locator('#backupSettingsFile').evaluate('e=>parseFloat(getComputedStyle(e).fontSize)')
        assert size >= 13,(width,size)
        assert btn.evaluate('e=>parseFloat(getComputedStyle(e).fontSize)') >= 13
        assert btn.bounding_box()['height'] >= 43.5
    # A previous-year file, used as an import not a download. Build from a fake clean browser.
    old = p.evaluate("""() => {const e=buildBackupEnvelope(); e.exportedAt='2020-04-04T12:00:00Z'; return JSON.stringify(e)}""")
    # Change current state, so cancelling and restoring are observably different.
    p.evaluate("state.coins=37;save()")
    await_snapshot = "async()=>{await createAutoSnapshot('test recovery point',true);await updateBackupStatus()}"
    p.evaluate(await_snapshot)
    btn.click()
    expect(p.locator('#backupAutoStatus')).to_contain_text('snapshot')
    def file_input():
        p.locator('#backupFileInput').set_input_files({
            'name': 'old-demo.sparkbackup', 'mimeType': 'application/json', 'buffer': old.encode()})
    dialogs = []
    def cancel(d):
        dialogs.append(d.message)
        d.dismiss()
    p.once('dialog', cancel)
    file_input()
    p.wait_for_function('document.querySelector("#backupFileInput").value===""')
    assert len(dialogs)==1 and 'replaces your journal' in dialogs[0], dialogs
    if not before: assert '2020' in dialogs[0],dialogs
    assert p.evaluate('state.coins')==37
    p.once('dialog',lambda d:d.accept())
    file_input()
    expect(p.locator('#recoveryCenterDialog')).not_to_be_visible()
    assert p.evaluate('state.coins')==json.loads(old)['state']['coins']
    p.reload()
    expect(btn).to_be_visible()
    if not before:
        expect(p.locator('#backupSettingsFile')).to_contain_text('Last file export or restore:')
        assert '2020' not in p.locator('#backupSettingsFile').inner_text()
    card.scroll_into_view_if_needed()
    if evidence: card.screenshot(path=str(evidence/f'{"before" if before else "after"}-settings-{width}.png'))
    btn.click()
    dialog=p.locator('#recoveryCenterDialog')
    expect(dialog).to_be_visible()
    if not before:
        expect(p.locator('#backupExternalDetail')).to_contain_text('Check your folder')
        expect(p.locator('#backupAutoDetail')).to_contain_text('Only in this browser')
        assert dialog.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    if evidence: p.screenshot(path=str(evidence/f'{"before" if before else "after"}-recovery-{width}.png'))
    print(width,card.inner_text().replace('\n',' | '),p.locator('#backupExternalDetail').inner_text(),flush=True)
    ctx.close()


if __name__ == '__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--build',type=Path,default=OUT)
    args.add_argument('--evidence',type=Path)
    args.add_argument('--before',action='store_true')
    a=args.parse_args()
    if a.evidence:a.evidence.mkdir(exist_ok=True,parents=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(a.build))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
            for w in (320,390,1360): check(browser,f'http://127.0.0.1:{server.server_port}/',w,a.evidence,a.before)
            browser.close()
        server.shutdown()
    print('Synthetic import cancel/confirm, readback after reload, backup and snapshot status verified.')
