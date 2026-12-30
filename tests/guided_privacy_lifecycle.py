"""Regression: private guided notes, nested help, and practice timer lifecycle.
Use only disposable browser profiles with synthetic text.
Run python3 build.py && CHROMIUM=/path/to/chrome python3 tests/guided_privacy_lifecycle.py
"""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from browser import Handler, OUT


def check_browser(browser, base, width, motion):
    ctx = browser.new_context(viewport={"width": width, "height": 840}, reduced_motion=motion)
    messages, errors = [], []
    def observe(request):
        messages.append((request.method, request.url, request.post_data or ""))
    ctx.on("request", observe)
    page = ctx.new_page()
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.set_default_timeout(6000)
    marker = f"spark-local-qa-note-{width}-temporary-only"
    try:
        page.goto(base)
        expect(page.locator("#view-dashboard")).to_be_visible()
        nav = page.locator(".mobile-nav" if width < 820 else ".desktop-nav.app-nav")
        nav.locator("[data-view=explore]").click()
        thought = page.locator("#view-explore [data-spark-tool=thought]")
        thought.focus()
        page.keyboard.press("Enter")
        tool = page.locator("#sparkToolDialog")
        expect(tool).to_be_visible()
        expect(tool.locator("h2")).to_be_focused()
        field = tool.locator("textarea")
        field.fill(marker)
        tool.get_by_role("button", name="Next step").click()
        expect(tool.locator(".spark-tool-step h3")).to_be_focused()
        tool.get_by_role("button", name="Back", exact=True).click()
        expect(field).to_have_value(marker)
        tool.locator("[data-support]").click()
        expect(page.locator("#supportDialog")).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.locator("#supportDialog")).not_to_be_visible()
        expect(field).to_have_value(marker)
        # Reads only the fresh profile we created. This includes local recovery copies.
        def assert_not_stored():
            serialized = page.evaluate("""async () => {
                const data = [Object.entries(localStorage), Object.entries(sessionStorage)];
                const ready = req => new Promise((ok, no) => {
                    req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error);
                });
                for (const {name} of await indexedDB.databases()) {
                    if (!name) continue;
                    const db = await ready(indexedDB.open(name));
                    try {
                        for (const store of db.objectStoreNames)
                            data.push(await ready(db.transaction(store).objectStore(store).getAll()));
                    } finally { db.close(); }
                }
                return JSON.stringify(data);
            }""")
            assert marker not in serialized, "A session-only practice note was persisted"
        assert_not_stored()
        tool.get_by_role("button", name="End this practice").click()
        expect(tool).not_to_be_visible()
        expect(thought).to_be_focused()
        thought.press("Enter")
        expect(field).to_have_value("")
        page.keyboard.press("Escape")
        expect(thought).to_be_focused()
        mindful = page.locator("#mindfulOpen")
        mindful.press("Enter")
        dialog = page.locator("#mindfulDialog")
        expect(dialog).to_have_attribute("data-session", "ready")
        dialog.locator("#mindfulStart").press("Enter")
        expect(dialog).to_have_attribute("data-session", "running")
        expect(dialog.locator("#mindfulReset")).to_have_text("Stop")
        dialog.locator("[data-support]").click()
        expect(dialog).to_have_attribute("data-session", "paused")
        expect(page.locator("#supportDialog")).to_be_visible()
        page.keyboard.press("Escape")
        expect(dialog).to_be_visible()
        expect(dialog).to_have_attribute("data-session", "paused")
        dialog.locator("#mindfulStart").press("Enter")
        expect(dialog).to_have_attribute("data-session", "running")
        dialog.locator("#mindfulReset").press("Enter")
        expect(dialog).to_have_attribute("data-session", "ready")
        expect(dialog.locator("#mindfulTime")).to_have_text("01:00")
        expect(dialog.locator("#mindfulStart")).to_be_focused()
        dialog.locator("#mindfulClose").press("Enter")
        expect(dialog).not_to_be_visible()
        expect(mindful).to_be_focused()
        page.reload()
        expect(page.locator("#view-explore")).to_be_visible()
        thought.click()
        expect(field).to_have_value("")
        assert_not_stored()
        assert marker not in str(messages)
        assert not [(m,u) for m,u,_ in messages if m != "GET" or urlsplit(u).netloc != urlsplit(base).netloc], "Unexpected request"
        assert not errors, errors
    finally:
        ctx.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=OUT)) as srv, sync_playwright() as pw:
        Thread(target=srv.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
        try:
            for width, motion in [(1280, "no-preference"), (390, "reduce"), (320, "reduce")]:
                check_browser(browser, f"http://127.0.0.1:{srv.server_port}", width, motion)
                print(f"PASS {width}px {motion}: session-only practice writing, focus return, nested help, pause/resume/stop; no write or external requests.")
        finally:
            browser.close()
            srv.shutdown()
