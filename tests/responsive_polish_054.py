"""Real Chromium check for primary pages, reachable footer, and nav geometry."""
import os, shutil, argparse
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
from browser import Handler, OUT

if __name__ == '__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--screens',type=Path);args=parser.parse_args()
 if args.screens: args.screens.mkdir(parents=True,exist_ok=True)
 with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(OUT))) as server:
  Thread(target=server.serve_forever,daemon=True).start()
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'))
   for width,height in [(320,680),(390,844),(768,844),(1440,900),(740,390)]:
    page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce')
    page.set_default_timeout(8000)
    for route,view in [('today','dashboard'),('explore','explore'),('progress','progress'),('settings','settings')]:
     page.goto(f'http://127.0.0.1:{server.server_port}/#/{route}')
     view_sel='#view-'+view
     page.wait_for_selector(view_sel+'.active')
     page.evaluate('window.scrollTo(0,0)')
     assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),(width,route,'overflow')
     title=page.locator(view_sel + (' #greeting' if view=='dashboard' else ' .page-top h2'))
     title_box=title.bounding_box()
     assert title_box and title_box['height']<75,(width,route,'wrapped title')
     if width<=820:
      nav=page.locator('.mobile-nav');assert nav.is_visible()
      nav_box=nav.bounding_box()
      assert nav_box and nav_box['y']+nav_box['height']<=height+1,(width,route,'dock position')
      assert nav_box['x']>=0 and nav_box['x']+nav_box['width']<=width+1
      for b in nav.locator('button').all():
       rect=b.bounding_box();assert rect and rect['width']>=44 and rect['height']>=44,(width,b.inner_text(),rect)
      assert nav.locator('[data-view='+view+']').get_attribute('aria-current')=='page'
     if args.screens and width!=740:
      page.screenshot(path=str(args.screens/f'{width}-{route}.png'),animations='disabled')
     # The entire footer must scroll above the dock, without changing focus or routes.
     page.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)')
     footer=page.locator('.spark-signature')
     footer_controls=footer.locator('button:visible').all()
     assert footer_controls,(width,route,'footer controls absent')
     bottom_limit=page.locator('.mobile-nav').bounding_box()['y'] if width<=820 else height
     for control in footer_controls:
      bounds=control.bounding_box()
      assert bounds and bounds['y']+bounds['height']<=bottom_limit+1,(width,route,control.inner_text(),bounds,bottom_limit)
     # Special case: a title row must stay wider than just a legacy back-button column.
     if route=='progress':
      assert title_box['width']>100,(width,'narrow progress heading',title_box)
    page.close();print(f'PASS {width}×{height}: primary headings, navigation, no overflow, reachable footer')
   browser.close()
  server.shutdown()
