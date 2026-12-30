"""Public static-host regression: browser document safeguards without special response headers.
Run after build.py; no external service is contacted, test pages use disposable profiles."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


class Static(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        self.server.records.append((self.path, self.headers.get("Referer")))
        return super().do_GET()


def check(browser, server, sentinel, width):
    context = browser.new_context(viewport={"width":width, "height":844}, reduced_motion="reduce")
    page = context.new_page()
    errs, outbound = [], []
    page.on("pageerror", lambda exc: errs.append(str(exc)))
    home = f"http://127.0.0.1:{server.server_port}"
    canary = f"http://127.0.0.1:{sentinel.server_port}/synthetic-policy-check.png"
    context.on("request", lambda r: outbound.append(r.url) if urlsplit(r.url).netloc not in
               {urlsplit(home).netloc,urlsplit(canary).netloc} else None)
    page.add_init_script("""window.policyEvents=[];document.addEventListener('securitypolicyviolation',
      e=>window.policyEvents.push([e.effectiveDirective,e.blockedURI,e.disposition]));""")
    start = len(server.records)
    response = page.goto(home + "/")
    assert not set(response.headers) & {"referrer-policy","content-security-policy"}
    policy = page.locator('meta[http-equiv="Content-Security-Policy"]').get_attribute("content")
    assert "script-src 'self'" in policy and "connect-src 'self'" in policy and "frame-ancestors" not in policy
    assert page.locator('meta[name=referrer]').get_attribute("content") == "no-referrer"
    assert page.evaluate("document.querySelector('meta[http-equiv]').compareDocumentPosition(document.querySelector('link')) & 4")
    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    page.locator(".today-journal").click()
    page.locator("#journalText").fill("Synthetic-local-note")
    page.locator("#journalSave").click()
    expect(page.locator("#journalList")).to_contain_text("Synthetic-local-note")
    page.keyboard.press("Escape")
    page.locator("#topbar [data-support]").click()
    expect(page.locator("#supportDialog")).to_be_visible()
    links = page.locator('#supportDialog a[href^="https:"]').evaluate_all(
        "(links)=>links.map(a=>[a.hostname,a.target,a.rel])")
    assert len(links)>=4 and all(target=="_blank" and "noreferrer" in rel.split() and "noopener" in rel.split()
                                   for _,target,rel in links)
    page.keyboard.press("Escape")
    # Ordinary same-origin assets must actually be served, without a referrer on the initial document.
    received = [r for r in server.records[start:] if r[0].startswith("/dist/")]
    # Worker precache may legally send the same-origin worker script URL; it is not
    # a request initiated by this document. The first CSS/JS loads must be referrer-free.
    bundle_paths = sorted({path for path, _ in received})
    assert len(bundle_paths)==2 and all(next(ref for route,ref in received if route==path) is None
                                         for path in bundle_paths), received
    assert all(ref in {None, home+"/sw.js"} for _,ref in received), received
    assert not page.evaluate("policyEvents"), page.evaluate("policyEvents")
    # Negative fixture: a harmless test image hosted by a second local server. CSP should
    # reject it before any HTTP request. No real user data, third-party site or payload.
    page.evaluate("""url=>new Promise(resolve=>{const i=new Image();i.onerror=()=>resolve(true);
      i.onload=()=>resolve(false);i.src=url})""",canary)
    page.wait_for_function("policyEvents.some(e=>e[0]==='img-src' && e[2]==='enforce')")
    assert not sentinel.records, sentinel.records
    context.set_offline(True)
    page.reload()
    page.locator(".today-journal").click()
    expect(page.locator("#journalList")).to_contain_text("Synthetic-local-note")
    assert not errs and not outbound, (errs,outbound)
    context.set_offline(False)
    context.close()
    print(f"PASS {width}px: no-header static host; local shell, CSS/JS and service worker; "
          f"saved note offline, {len(links)} protected source links, {len(bundle_paths)} referrer-free initial bundle requests; "
          "local image canary blocked by enforced img-src, zero requests at sentinel.")


if __name__=="__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--build",type=Path,default=Path(__file__).resolve().parents[1]/"out")
    opt=args.parse_args()
    with ThreadingHTTPServer(("127.0.0.1",0),partial(Static,directory=str(opt.build))) as app, \
         ThreadingHTTPServer(("127.0.0.1",0),partial(Static,directory=str(opt.build))) as sink, \
         sync_playwright() as pw:
        for s in (app,sink):
            s.records=[]
            Thread(target=s.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
        try:
            for w in (390,1360): check(browser,app,sink,w)
        finally:
            browser.close()
            app.shutdown()
            sink.shutdown()
