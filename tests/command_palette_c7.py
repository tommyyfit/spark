"""Keyboard/search integration, actual Chromium accessibility tree, and scoped scroll."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread
from playwright.sync_api import expect, sync_playwright
from browser import Handler, OUT


def check(browser, url, width, baseline, shots):
    ctx = browser.new_context(viewport={"width": width, "height": 800}, reduced_motion="reduce")
    page = ctx.new_page()
    page.goto(url)
    page.keyboard.press("Control+k")
    dialog = page.locator("#v24CommandDialog")
    field = dialog.locator("#v24CommandSearch")
    items = dialog.get_by_role("option")
    expect(field).to_be_focused()
    count = items.count()
    assert count > 4
    tree = ctx.new_cdp_session(page)
    def ax_field():
        return next(n for n in tree.send("Accessibility.getFullAXTree")["nodes"]
                    if n.get("name", {}).get("value") == "Search commands")
    def active_properties():
        return {p["name"]: p["value"] for p in ax_field().get("properties", [])}
    def active_option():
        return dialog.locator('[role="option"][aria-selected="true"]')
    def fully_visible():
        return active_option().evaluate("""el => {
          const r = el.getBoundingClientRect(), l = el.parentElement.getBoundingClientRect();
          return r.top >= l.top-1 && r.bottom <= Math.min(l.bottom,innerHeight)+1;
        }""")
    page.evaluate("""() => {window.c7Changes = 0; new MutationObserver(records =>
        window.c7Changes += records.filter(r=>r.type==='childList').length)
        .observe(document.getElementById('v24CommandList'),{childList:true});}""")
    for _ in range(count - 1):
        field.press("ArrowDown")
    expect(active_option()).to_contain_text("Data & Backup")
    if shots:
        Path(shots).mkdir(exist_ok=True, parents=True)
        page.screenshot(path=str(Path(shots)/f'palette-{width}.png'))
    print(width, {"name":ax_field()["name"]["value"], "role":ax_field()["role"]["value"],
                  "selected_on_screen":fully_visible(),"tabbable_rows":items.evaluate_all("a=>a.filter(x=>x.tabIndex===0).length"),
                  "arrow_list_rebuilds":page.evaluate("window.c7Changes"),
                  "active_descendant":field.get_attribute("aria-activedescendant")},flush=True)
    if baseline:
        ctx.close()
        return
    assert ax_field()["role"]["value"] == "combobox"
    assert active_properties()["expanded"]["value"] is True
    assert active_properties()["controls"]["relatedNodes"][0]["idref"] == "v24CommandList"
    assert active_properties()["activedescendant"]["relatedNodes"][0]["idref"] == active_option().get_attribute("id")
    assert fully_visible()
    assert page.evaluate("window.c7Changes") == 0
    assert items.evaluate_all("a=>a.every(x=>x.tabIndex===-1)")
    expect(field).to_be_focused()
    field.press("ArrowUp")
    expect(active_option()).to_contain_text("Customize Dashboard")
    assert fully_visible()
    # List navigation must not steal ordinary text editing keys.
    field.fill("focus")
    field.press("Home")
    assert field.evaluate("x=>x.selectionStart") == 0
    expect(active_option()).to_contain_text("Focus Sprint")
    field.fill("not-a-command")
    expect(items).to_have_count(0)
    assert not field.get_attribute("aria-activedescendant")
    field.press("Enter")
    expect(dialog).to_be_visible()
    field.fill("focus")
    field.press("Enter")
    expect(dialog).not_to_be_visible()
    expect(page.locator("#view-focus")).to_be_visible()
    # Explicit mouse/touch-compatible selection uses the same command launcher.
    page.keyboard.press("Control+k")
    expect(field).to_be_focused()
    field.fill("setting")
    items.first.click()
    expect(page.locator("#view-settings")).to_be_visible()
    page.keyboard.press("Control+k")
    expect(field).to_be_focused()
    field.press("Escape")
    expect(dialog).not_to_be_visible()
    ctx.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1",0),partial(Handler,directory=str(OUT))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        b = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
        try:
            for w in (1360,390):
                check(b, "http://127.0.0.1:"+str(server.server_port), w, bool(os.getenv("C7_BASELINE")), os.getenv("C7_PALETTE_SHOTS"))
        finally:
            b.close(); server.shutdown()
