"""Round-trip synthetic data through real browser controls. No external traffic or user profile."""
from functools import partial
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import tempfile
from threading import Thread
from playwright.sync_api import sync_playwright
from browser import Handler, OUT


def check(browser, url, work):
    context = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page = context.new_page()
    page.add_init_script("delete window.showSaveFilePicker")
    page.set_default_timeout(10000)
    failures = []
    page.on("pageerror",lambda e: failures.append(str(e)))
    page.on("dialog",lambda d:d.accept())
    page.goto(url + "#/settings")
    page.locator("#backupNow").wait_for()
    def change(id):
        assert page.evaluate("""id => {state.journalEntries=[{id,text:'Test note '+id,mood:'',at:10,updatedAt:10}]; return save();}""", id)
    def verify(id):
        assert page.evaluate("state.journalEntries[0].id") == id
        assert page.evaluate("JSON.parse(localStorage.getItem(STORAGE_KEY)).state.journalEntries[0].id") == id
    change('first')
    password = 'Synthetic backup QA password'
    locked = work / 'locked.sparkbackup'
    plain = work / 'legacy.sparkbackup'
    page.click("#backupNow"); assert page.is_checked("#backupProtect")
    page.fill("#backupPassword",password); page.fill("#backupPasswordAgain",password+'x')
    page.click("#backupChoiceSubmit"); page.get_by_text("The passwords do not match.",exact=False).wait_for()
    page.fill("#backupPasswordAgain",password)
    with page.expect_download() as grab: page.click("#backupChoiceSubmit")
    grab.value.save_as(locked)
    box=json.loads(locked.read_bytes())
    assert grab.value.suggested_filename.endswith('-locked.sparkbackup') and box["format"] == "SPARK_LOCKED_BACKUP"
    assert b'Test note first' not in locked.read_bytes() and password.encode() not in locked.read_bytes()
    assert page.input_value("#backupPassword")==page.input_value("#backupPasswordAgain")==""
    page.click("#backupNow"); page.uncheck("#backupProtect")
    with page.expect_download() as grab: page.click("#backupChoiceSubmit")
    grab.value.save_as(plain)
    legacy=json.loads(plain.read_bytes())
    assert legacy['state']['journalEntries'][0]['id'] == 'first'
    legacy['appVersion']='V39 Mindful Edition'
    plain.write_text(json.dumps(legacy))
    change('second')
    page.click("#openRecoveryCenter")
    page.set_input_files("#backupFileInput",locked)
    page.fill("#backupPassword","wrong password")
    page.click("#backupChoiceSubmit")
    page.locator("#backupChoiceStatus").get_by_text('The password is incorrect',exact=False).wait_for()
    verify('second')
    page.fill("#backupPassword",password); page.click("#backupChoiceSubmit")
    page.locator("#recoveryCenterDialog").wait_for(state="hidden"); verify('first')
    assert page.evaluate("listSnapshots().then(rows=>rows.some(r=>r.reason==='before external import' && r.state.journalEntries?.[0]?.id==='second' && validateSnapshot(r)))")
    assert not page.evaluate("(p)=>JSON.stringify([localStorage,sessionStorage]).includes(p)",password)
    page.reload(); verify('first')
    change('third'); page.click("#openRecoveryCenter")
    altered={**box,"data":('A' if box['data'][0] != 'A' else 'B')+box['data'][1:]}
    page.set_input_files("#backupFileInput",{"name":"altered.sparkbackup","mimeType":"application/json","buffer":json.dumps(altered).encode()})
    page.fill("#backupPassword",password); page.click("#backupChoiceSubmit")
    page.locator("#backupChoiceStatus").get_by_text('The password is incorrect',exact=False).wait_for()
    verify('third'); page.keyboard.press("Escape")
    # Simulate a disk read failure after an IndexedDB checkpoint write.
    page.evaluate("window.originalSnapshotReader=getSnapshot;getSnapshot=async () => null")
    page.set_input_files("#backupFileInput",plain)
    page.get_by_text('a verified local recovery point could not be created',exact=False).wait_for()
    verify('third')
    page.evaluate("getSnapshot=window.originalSnapshotReader;delete window.originalSnapshotReader")
    page.set_input_files("#backupFileInput",plain)
    page.locator("#recoveryCenterDialog").wait_for(state="hidden"); verify('first')
    # A second open tab saves after the restore dialogue was opened.
    other=context.new_page(); other.goto(url)
    page.click("#openRecoveryCenter"); page.set_input_files("#backupFileInput",locked)
    page.locator("#backupPassword").wait_for()
    assert other.evaluate("""() => {state.journalEntries=[{id:'elsewhere',text:'Separate tab',mood:'',at:10}];return save()}""")
    page.fill("#backupPassword",password); page.click("#backupChoiceSubmit")
    page.get_by_text('Restore stopped: your browser save changed',exact=False).wait_for()
    assert other.evaluate("JSON.parse(localStorage.getItem(STORAGE_KEY)).state.journalEntries[0].id") == 'elsewhere'
    assert page.evaluate("state.journalEntries[0].id") == 'first'
    page.reload(); verify('elsewhere')
    assert not failures, failures
    context.close()
    print('PASS protected + plain exports, mismatched/wrong password, tampered file, valid restore, readback snapshot, reload, password not persisted and cross-tab protection.')


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(OUT))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
            check(browser, f'http://127.0.0.1:{server.server_port}/',Path(folder))
            browser.close()
        server.shutdown()
