"""Actual responsive CSS and failure feedback on a fresh, synthetic browser profile."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
import shutil
from threading import Thread

from playwright.sync_api import sync_playwright
from browser import Handler, OUT


def check(browser, url):
    ctx = browser.new_context(service_workers="block", viewport={"width":320,"height":660}, reduced_motion="reduce")
    page = ctx.new_page()
    page.goto(url + "#/settings")
    page.locator("#backupNow").wait_for()

    def readable(selector, minimum=12):
        size = page.locator(selector).first.evaluate("(el)=>parseFloat(getComputedStyle(el).fontSize)")
        assert size >= minimum, (selector, size)

    def target(selector):
        box = page.locator(selector).first.bounding_box()
        assert box and box["height"] >= 43.5 and box["width"] >= 43.5, (selector, box)

    def contained(selector):
        assert page.locator(selector).evaluate("(e)=>e.scrollWidth<=e.clientWidth+1"), selector

    page.evaluate("openRecoveryCenter()")
    page.locator("#snapshotList .snapshot-restore").first.wait_for()
    for width in (320,390,1280):
        page.set_viewport_size({"width":width,"height":700})
        for sel in (".recovery-heading p",".backup-health-card small",".backup-health-card b",
                    ".backup-health-card p",".snapshot-copy b",".snapshot-copy small",
                    ".snapshot-restore",".recovery-footnote","#recoveryExport","#recoveryImport"):
            readable(sel)
        for sel in ("#recoveryExport","#recoveryImport",".snapshot-restore","#clearSnapshots"):
            target(sel)
        close = page.locator("#recoveryCenterDialog .modal-close").bounding_box()
        heading = page.locator(".recovery-heading").bounding_box()
        assert close["x"] >= heading["x"] + heading["width"] - 55, (close,heading)
        assert close["x"] + close["width"] <= page.locator("#recoveryCenterDialog").bounding_box()["x"]+page.locator("#recoveryCenterDialog").bounding_box()["width"]
        contained("#recoveryCenterDialog")

    page.evaluate("document.querySelector('#recoveryCenterDialog').close();showBackupReminder('warning')")
    page.set_viewport_size({"width":320,"height":660})
    for sel in ("#backupReminderBody",".backup-reminder-facts span","#backupReminderExport","#backupReminderLater"):
        readable(sel)
    target("#backupReminderExport")
    target("#backupReminderLater")
    contained("#backupReminderDialog")

    # A real export action encounters a routine file-picker failure. Feedback must
    # remain inside the open reminder, not hidden under the dialog backdrop.
    page.evaluate("""() => {
      window.syntheticPrimary = localStorage.getItem(STORAGE_KEY);
      window.syntheticExported = backupMeta.lastExternalBackupAt;
      window.showSaveFilePicker = async () => { throw new DOMException('Synthetic storage error','QuotaExceededError'); };
    }""")
    page.click("#backupReminderExport")
    for sel in ("#backupChoiceIntro","#backupChoiceHelp","#backupChoiceSubmit"):
        readable(sel)
    target("#backupChoiceSubmit")
    target("[data-close='backupPasswordDialog']")
    contained("#backupPasswordDialog")
    page.uncheck("#backupProtect")
    page.click("#backupChoiceSubmit")
    page.get_by_text("The file could not be saved.",exact=False).filter(has_text="another folder").wait_for(state="visible")
    assert page.locator("#backupReminderDialog").evaluate("(e)=>e.open")
    assert page.locator("#backupReminderDialog #backupReminderStatus").is_visible()
    assert page.evaluate("localStorage.getItem(STORAGE_KEY)===syntheticPrimary && backupMeta.lastExternalBackupAt===syntheticExported")

    page.click("#backupReminderExport")
    assert page.locator("#backupPasswordDialog").is_visible()
    assert page.locator("#backupReminderStatus").text_content() == ''
    page.keyboard.press("Escape")
    assert not page.locator("#backupPasswordDialog").evaluate("(e)=>e.open")
    assert page.locator("#backupReminderDialog").is_visible()
    page.keyboard.press("Escape")
    assert not page.locator("#backupReminderDialog").evaluate("(e)=>e.open")
    ctx.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1",0),partial(Handler,directory=str(OUT))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
            check(browser, f"http://127.0.0.1:{server.server_port}/")
            browser.close()
        server.shutdown()
    print("PASS responsive recovery/password/reminder readability, usable hit areas, visible export error, unchanged data and cancellation.")
