"""Visual theme regression: preserve the scene source and composition while changing its hue.
Run python3 build.py && python3 tests/appearance_photo_v054.py. Optional CHROMIUM_PATH and SCREENSHOT_DIR.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os
from io import BytesIO
from pathlib import Path
import shutil
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from PIL import Image,ImageStat,ImageDraw

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'out'
ART=Path(os.getenv('SCREENSHOT_DIR','/tmp/spark054-appearance'))
THEMES=['aurora','sunset','forest','ocean','iris','graphite']
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass

def luminance(rgb):
    vals=[c/255 for c in rgb]
    return sum(k*(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for k,x in zip([.2126,.7152,.0722],vals))

def assert_hero_contrast(hero,theme):
    # Measure the brightest real photograph pixel beneath each line of rendered text.
    # Temporarily hide only the text (no layout or background change), then restore it.
    info=hero.evaluate("""hero=>{
      const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      const rgb=v=>{c.clearRect(0,0,1,1);c.fillStyle=v;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data].slice(0,3)};
      const base=hero.getBoundingClientRect();
      const labels=[...hero.querySelectorAll('.pause-room-kicker,h3,p')].map(e=>{
        const r=document.createRange();r.selectNodeContents(e);
        const boxes=[...r.getClientRects()].filter(v=>v.width>2&&v.height>2).map(v=>[v.left-base.left,v.top-base.top,v.right-base.left,v.bottom-base.top]);
        return {selector:e.tagName,rgb:rgb(getComputedStyle(e).color),boxes};
      });
      const b=hero.querySelector('.pause-room-start');
      return {labels,button:[rgb(getComputedStyle(b).color),rgb(getComputedStyle(b).backgroundColor)]};
    }""")
    style=hero.page.add_style_tag(content='#view-dashboard .pause-room-hero :is(.pause-room-kicker,h3,p){visibility:hidden!important;}')
    raw=hero.screenshot()
    style.evaluate('(e)=>e.remove()')
    im=Image.open(BytesIO(raw)).convert('RGB')
    for label in info['labels']:
        for left,top,right,bottom in label['boxes']:
            box=im.crop((max(0,int(left)),max(0,int(top)),min(im.width,int(right)+1),min(im.height,int(bottom)+1)))
            if box.width<=0 or box.height<=0:continue
            worst=max(luminance(px) for px in box.getdata())
            ratio=(luminance(label['rgb'])+.05)/(worst+.05)
            assert ratio>=4.5,(theme,label['selector'],ratio)
    a,b=sorted(luminance(rgb) for rgb in info['button'])
    assert (b+.05)/(a+.05)>=4.5,(theme,'button contrast')

def check(browser,url,width):
    pg=browser.new_page(viewport={'width':width,'height':930},reduced_motion='reduce')
    pg.goto(url)
    nav=pg.locator('#topbar [data-view=settings],.mobile-nav [data-view=settings]').filter(visible=True).first
    today=pg.locator('#topbar .desktop-nav [data-view=dashboard],.mobile-nav [data-view=dashboard]').filter(visible=True).first
    hero=pg.locator('#view-dashboard .pause-room-hero')
    swatch=pg.locator('#view-settings .theme-row')
    base_image=None
    grades=set()
    media_pixels=set()
    for theme in THEMES:
        nav.click();btn=swatch.locator(f'[data-theme={theme}]')
        btn.click()
        expect(btn).to_have_attribute('aria-pressed','true')
        expect(btn.locator('.theme-selection-mark svg')).to_be_visible()
        expect(swatch.locator('[aria-pressed=false] .theme-selection-mark svg').first).not_to_be_visible()
        assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if theme=='iris': swatch.screenshot(path=str(ART/f'{width}-chooser.png'))
        today.click()
        expect(hero).to_be_visible()
        photo=hero.locator('img')
        src,grade=photo.evaluate('img=>[img.getAttribute("src"),getComputedStyle(img).filter]')
        assert src=='assets/quiet-lake.webp'
        dim=photo.bounding_box()
        if base_image is None:base_image=tuple(round(dim[k]) for k in ['width','height'])
        assert tuple(round(dim[k]) for k in ['width','height'])==base_image,(theme,dim,base_image)
        assert grade not in grades,(theme,grade);grades.add(grade)
        path=ART/f'{width}-{theme}.png'
        hero.screenshot(path=str(path))
        im=Image.open(path).convert('RGB');w,h=im.size
        sample=im.crop((int(w*.82),int(h*.12),int(w*.95),int(h*.73)))
        channels=tuple(round(x) for x in ImageStat.Stat(sample).mean)
        media_pixels.add(channels)
        if theme=='graphite': assert max(channels)-min(channels)<=8,channels
        if theme=='sunset': assert channels[0] > channels[2]+10,channels
        if theme=='ocean': assert channels[2] > channels[0]+10,channels
        if theme=='iris': assert channels[2]>channels[0] and channels[0]>channels[1],channels
        assert_hero_contrast(hero,theme)
        print(width,theme,grade,channels)
    assert len(media_pixels)==6
    pg.close()

def sheet(width):
    images=[Image.open(ART/f'{width}-{t}.png').convert('RGB') for t in THEMES]
    maxw=640 if width>500 else 360
    for img in images: img.thumbnail((maxw,340))
    w=max(i.width for i in images);h=max(i.height for i in images)
    gap=14;title=24
    canvas=Image.new('RGB',(w*2+gap*3,(h+title)*3+gap*4),'#141617')
    d=ImageDraw.Draw(canvas)
    for i,(theme,img) in enumerate(zip(THEMES,images)):
        x=gap+(i%2)*(w+gap);y=gap+(i//2)*(h+title+gap)
        d.text((x,y),theme.title(),fill='#ececec');canvas.paste(img,(x,y+title))
    canvas.save(ART/f'{width}-contact.jpg',quality=92)

if __name__=='__main__':
    ART.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(OUT))) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or shutil.which('chromium'))
        for width in [1360,390]:
            check(browser,f'http://127.0.0.1:{server.server_port}/',width)
            sheet(width)
        browser.close();server.shutdown()
    print('PASS 6 physical image grades and 6 selected swatches on desktop/mobile.')
