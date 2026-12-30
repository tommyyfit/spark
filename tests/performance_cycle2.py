"""Measure actual redundant visual work and transient-node lifetime in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parents[1] / "out"

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

def main():
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=OUT)) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("SPARK_CHROMIUM") or shutil.which("chromium"))
        context = browser.new_context(viewport={"width":1280,"height":820})
        page = context.new_page()
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        page.wait_for_function("document.body.classList.contains('motion-pass')")
        page.evaluate("""() => {
          window.globalPointerWrites = 0;
          window.scenePointerWrites = 0;
          const original = CSSStyleDeclaration.prototype.setProperty;
          CSSStyleDeclaration.prototype.setProperty = function(prop, ...args) {
            if (prop === '--mx') {
              if (this === document.documentElement.style) window.globalPointerWrites++;
              else window.scenePointerWrites++;
            }
            return original.call(this,prop,...args);
          };
        }""")
        for view in ["dashboard","explore","progress","settings"]:
            page.evaluate("name => showView(name)",view)
            for i in range(10):
                page.mouse.move(400+i*4,200+i*2)
                page.wait_for_timeout(20)
        counts = page.evaluate("() => [globalPointerWrites,scenePointerWrites]")
        print("Pointer writes across four ordinary screens:",counts,flush=True)
        assert counts == [0,0], "Ordinary screens do not use scene parallax"

        page.evaluate("showView('focus')")
        rect = page.locator("#view-focus .scene-card").bounding_box()
        page.mouse.move(rect["x"]+50,rect["y"]+80)
        page.wait_for_function("scenePointerWrites > 0")
        assert page.evaluate("globalPointerWrites") == 0
        assert page.locator("#view-focus .scene-card").evaluate("node => parseFloat(node.style.getPropertyValue('--mx'))") != 0
        page.mouse.move(1279,20)
        page.wait_for_function("!document.querySelector('#view-focus .scene-card').style.getPropertyValue('--mx')")
        page.set_viewport_size({"width":390,"height":820})
        page.mouse.move(230,250)
        assert page.evaluate("!document.querySelector('#view-focus .scene-card').style.getPropertyValue('--mx')")
        page.set_viewport_size({"width":1280,"height":820})
        page.emulate_media(reduced_motion="reduce")
        page.mouse.move(400,200)
        page.wait_for_timeout(50)
        assert page.evaluate("!document.querySelector('#view-focus .scene-card').style.getPropertyValue('--mx')")
        page.emulate_media(reduced_motion="no-preference")

        # Legacy body pseudo-elements have been forced to opacity:0 since V45;
        # remove their infinite animation work rather than change visible motion.
        page.evaluate("showView('dashboard')")
        page.wait_for_timeout(350)
        animation_names = page.evaluate("document.getAnimations().map(a=>a.animationName)")
        assert not {"v24DriftA","pgAurora"}.intersection(animation_names), animation_names
        assert "spark-lake-drift" in animation_names, animation_names

        # A visible click has its intended ripple. Hiding the screen interrupts the CSS
        # animation; cancellation/time-out must clean the transient node anyway.
        page.evaluate("showView('progress')")
        target = page.locator("#view-progress .week-checkin button").first
        target.dispatch_event("pointerdown",{"pointerType":"mouse","clientX":100,"clientY":100})
        assert page.locator(".premium-ripple").count() == 1
        page.evaluate("showView('dashboard')")
        page.wait_for_timeout(1200)
        leftover = page.locator(".premium-ripple").count()
        print("Ripple nodes after a hidden view:",leftover,flush=True)
        assert leftover == 0
        page.evaluate("showView('progress')")
        target.dispatch_event("pointerdown",{"pointerType":"mouse","clientX":100,"clientY":100})
        assert page.locator(".premium-ripple").count() == 1
        page.emulate_media(reduced_motion="reduce")
        page.wait_for_timeout(1200)
        assert page.locator(".premium-ripple").count() == 0
        target.dispatch_event("pointerdown",{"pointerType":"mouse","clientX":100,"clientY":100})
        assert page.locator(".premium-ripple").count() == 0
        context.close()
        browser.close()
        server.shutdown()
    print("PASS: parallax confined to visible scenes, motion preferences respected, invisible animations removed, interrupted effects cleaned up")

if __name__ == "__main__": main()
