"""Resetting local recovery history must atomically keep one verified recovery copy."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
import shutil
from threading import Thread

from playwright.sync_api import sync_playwright
from browser import Handler, OUT


def check(browser, url):
    ctx = browser.new_context(service_workers="block")
    page = ctx.new_page()
    page.goto(url)
    assert page.evaluate("""async () => {
      await initializeDataSafety(); await snapshotQueue;
      return await createAutoSnapshot('before reset / synthetic', true, true);
    }""")
    page.evaluate("""() => {
      window.messages = []; toast = (t) => messages.push(t);
      window.confirmReset = true; window.confirm = () => window.confirmReset;
      window.primaryBeforeReset = localStorage.getItem(STORAGE_KEY);
      window.readHistory = async () => (await listSnapshots()).map(r => [r.id, r.checksum, r.reason]);
      window.originalAdd = IDBObjectStore.prototype.add;
    }""")
    old = page.evaluate("readHistory()")
    stamp = page.evaluate("backupMeta.lastSnapshotAt")
    page.evaluate("window.confirmReset = false")
    page.evaluate("clearLocalSnapshots()")
    assert page.evaluate("readHistory()") == old
    # Normal storage can run out of space while writing; force that single error in a fresh test profile.
    page.evaluate("""() => {window.confirmReset = true;
      IDBObjectStore.prototype.add = function(record, ...args) {
        if (record.reason === 'fresh recovery point') throw new DOMException('Test quota','QuotaExceededError');
        return originalAdd.call(this, record, ...args);
      };
    }""")
    page.evaluate("clearLocalSnapshots()")
    assert page.evaluate("readHistory()") == old, "A failed replacement must keep every previous recovery point"
    assert page.evaluate("backupMeta.lastSnapshotAt") == stamp
    assert "unchanged" in page.evaluate("messages.at(-1)").lower()
    page.evaluate("""() => {
      IDBObjectStore.prototype.add = originalAdd;
      window.originalValidate = validateSnapshot;
      validateSnapshot = r => r?.reason === 'fresh recovery point' && r.id ? false : originalValidate(r);
    }""")
    page.evaluate("clearLocalSnapshots()")
    assert page.evaluate("readHistory()") == old, "A failed readback must roll back"
    page.evaluate("validateSnapshot = originalValidate")
    page.evaluate("clearLocalSnapshots()")
    remaining = page.evaluate("readHistory()")
    assert len(remaining) == 1 and remaining[0][2] == "fresh recovery point"
    assert page.evaluate("listSnapshots().then(([r]) => validateSnapshot(r) && r.createdAt === backupMeta.lastSnapshotAt)")
    assert page.evaluate("localStorage.getItem(STORAGE_KEY) === primaryBeforeReset")
    page.reload()
    assert page.evaluate("listSnapshots().then(rs => rs.some(r => r.reason==='fresh recovery point' && validateSnapshot(r)))")
    ctx.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(OUT))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
            check(browser, f"http://127.0.0.1:{server.server_port}/")
            browser.close()
        server.shutdown()
    print("PASS: cancel, failed add, failed readback, successful replacement, primary preserved, reload.")
