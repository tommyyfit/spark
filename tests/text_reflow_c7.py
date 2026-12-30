"""Rendered text-size regression; build first. Uses disposable Chromium profiles.
SPARK_SHOTS optionally stores the three key element screenshots outside source.
"""
import os
import shutil
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get("SPARK_OUT", ROOT / "out"))


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def visit(page, view):
    page.locator(f'#topbar [data-view="{view}"], .mobile-nav [data-view="{view}"]').filter(
        visible=True).first.click()
    expect(page.locator("#view-" + view)).to_be_visible()


def fits(box, target=None):
    """Measure painted text fragments rather than document width (shell clips)."""
    return box.evaluate("""(box,selector) => {
        const node=selector ? box.querySelector(selector) : box, bounds=box.getBoundingClientRect();
        const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),outside=[];
        while(walker.nextNode()){
          const n=walker.currentNode;
          if(!n.textContent.trim() || !n.parentElement.checkVisibility())continue;
          const range=new Range(); range.selectNodeContents(n);
          for(const r of range.getClientRects())
            if(r.width>1 && (r.left<bounds.left-1 || r.right>bounds.right+1 ||
               r.top<bounds.top-1 || r.bottom>bounds.bottom+1))outside.push(n.textContent.trim());
        }
        return outside;
    }""", target)


def capture(loc, name):
    if path := os.environ.get("SPARK_SHOTS"):
        folder = Path(path)
        folder.mkdir(exist_ok=True, parents=True)
        loc.screenshot(path=str(folder / (name + ".png")))


def check(browser, url, width, font):
    page=browser.new_page(viewport={"width":width,"height":750}, reduced_motion="reduce")
    page.goto(url)
    # Chromium's real default-font setting; not a CSS transform and not OS zoom.
    session=page.context.new_cdp_session(page)
    session.send("Page.setFontSizes", {"fontSizes":{"standard":font}})
    assert page.evaluate("getComputedStyle(document.documentElement).fontSize")==f"{font}px"
    for view in ["dashboard","progress","explore","settings"]:
        visit(page,view)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),(view,width,font)
        if view=="explore":
            practice=page.locator("#mindfulOpen")
            assert not fits(practice,"b") and not fits(practice,"small"), (width,font,"practice")
            # Title and description must not run into the arrow.
            title=practice.locator("b").bounding_box()
            arrow=practice.locator(":scope > span:last-child").bounding_box()
            assert title["x"]+title["width"]<=arrow["x"]+1 or title["y"]>=arrow["y"]+arrow["height"]-1
            if (width,font)==(320,32):
                capture(practice,"practice")
        if view=="settings":
            prefs=page.locator("#setting-title-daily")
            assert not fits(page.locator(".settings-daily"), "h3"), (width,font,"settings title")
            themes=page.locator(".theme-row")
            if (width,font)==(320,32):
                capture(themes,"themes")
                capture(prefs,"personalisation")
            for button in themes.get_by_role("button").all():
                button.click()
                expect(button).to_have_attribute("aria-pressed","true")
                assert not fits(button,"small"), (width,font,button.inner_text())
                # The single moving selection plate follows *all six* positions.
                diff = button.evaluate("""b=>{
                    const rail=b.parentElement,s=getComputedStyle(rail,'::before');
                    const r=rail.getBoundingClientRect(),t=b.getBoundingClientRect();
                    return Math.max(Math.abs(t.left-r.left-rail.clientLeft-parseFloat(s.left)),
                        Math.abs(t.top-r.top-rail.clientTop-parseFloat(s.top)),
                        Math.abs(t.width-parseFloat(s.width)),Math.abs(t.height-parseFloat(s.height)));
                }""")
                assert diff<=2, (width,font,button.inner_text(),diff)
    page.close()


if __name__=="__main__":
    exe=os.getenv("SPARK_CHROMIUM") or os.getenv("CHROMIUM") or shutil.which("chromium")
    with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=str(OUT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        b=pw.chromium.launch(executable_path=exe)
        for width,font in [(320,16),(320,32),(390,16),(640,32),(1360,16)]:
            check(b,f"http://127.0.0.1:{server.server_port}/",width,font)
        b.close();server.shutdown()
    print("PASS text reflow at standard and 200% browser font: four routes, named labels, six theme hit targets and selected plate.")
