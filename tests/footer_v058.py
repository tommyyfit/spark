from playwright.sync_api import sync_playwright,expect
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
from pathlib import Path
import os
ROOT=str(Path(__file__).resolve().parents[1]/'out')
class Q(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
def rgb(el,prop):
 return el.evaluate('''(node,prop)=>{let color=getComputedStyle(node).getPropertyValue(prop);let c=document.createElement('canvas').getContext('2d');c.fillStyle=color;c.fillRect(0,0,1,1);return Array.from(c.getImageData(0,0,1,1).data)}''',prop)
def lum(color):
 s=[x/255 for x in color[:3]];return sum(k*(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for k,v in zip((.2126,.7152,.0722),s))
def check(browser,url,w):
 ctx=browser.new_context(viewport={'width':w,'height':844},reduced_motion='reduce')
 p=ctx.new_page();p.goto(url+'#/settings')
 f=p.locator('.creator-colophon');version=f.locator('[data-release-history]')
 for theme in ['aurora','sunset','forest','ocean','iris','graphite']:
  swatch=p.locator(f'.theme-swatch[data-theme={theme}]')
  swatch.click();expect(swatch).to_have_attribute('aria-pressed','true')
  f.scroll_into_view_if_needed()
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),(w,theme)
  box=f.bounding_box()
  for btn in f.get_by_role('button').all():
   b=btn.bounding_box()
   assert b['width']>=44 and b['height']>=44 and b['x']>=box['x'] and b['x']+b['width']<=box['x']+box['width']+1,(w,theme,btn.inner_text(),b,box)
  assert version.evaluate('e=>{let s=getComputedStyle(e); return s.borderTopWidth=="0px" && s.backgroundColor=="rgba(0, 0, 0, 0)" && s.textDecorationLine.includes("underline");}')
  l=sorted([lum(rgb(version,'color')),lum(rgb(f,'background-color'))])
  assert (l[1]+.05)/(l[0]+.05)>=4.5,(w,theme,l)
  p.keyboard.press('Tab');version.focus()
  assert version.evaluate('e=>{let s=getComputedStyle(e);return s.outlineStyle=="solid" && parseFloat(s.outlineWidth)>=2;}')
  p.keyboard.press('Enter');d=p.locator('#sparkReleaseDialog');expect(d).to_be_visible()
  p.keyboard.press('Escape');expect(d).not_to_be_visible();expect(version).to_be_focused()
  if w<=520:
   a=p.locator('.spark-footer-identity').bounding_box();b=p.locator('#sparkCreatorOpen').bounding_box()
   assert abs(a['x']-b['x'])<=1,(w,theme,a,b)
 ctx.close()
 print('PASS',w,'all six themes')
with ThreadingHTTPServer(('127.0.0.1',0),partial(Q,directory=ROOT)) as srv,sync_playwright() as pw:
 Thread(target=srv.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or os.getenv('CHROMIUM_EXECUTABLE'))
 url=f'http://127.0.0.1:{srv.server_port}/'
 for w in [320,390,768,1024,1440]:check(b,url,w)
 b.close()
