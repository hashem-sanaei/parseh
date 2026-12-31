"""Run with Python, Playwright and Chrome from the repository root. All web requests are mocked."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,zipfile,tempfile
tmp=tempfile.TemporaryDirectory()
w=Path(tmp.name)
errors=[]
base='https://parseh-journal.pages.dev/'
store={}
def serve(r):
 u=r.request.url
 if '/api/access' in u:return r.fulfill(json={'owner':True})
 if '/api/drafts' in u:
  d=r.request.post_data_json
  if d['action']=='list':return r.fulfill(json=[])
  if d['action']=='save':store.update(d);return r.fulfill(json={**d,'revision':d['op']})
  return r.fulfill(json=store)
 if '/api/posts' in u:return r.fulfill(json=[dict(id='tehran',name='Test',date=0)])
 if u.startswith(base):
  if '/api/trips' in u:return r.fulfill(json={'items':[dict(id='test',name='تهران',visible=False),dict(id='test2',name='از میدان تا بازار',visible=True)]})
  return r.fulfill(path='docs/'+(u.split(base)[1].split('?')[0] or 'index.html'))
 r.abort()
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 path=w/'phonecheck'
 zipfile.ZipFile('docs/Parseh.apk').extractall(path)
 a=b.new_page(viewport={'width':360,'height':750},is_mobile=True,has_touch=True)
 a.on('pageerror',lambda e:errors.append(e.stack))
 a.goto((path/'assets/map.html').resolve().as_uri()+'?studio')
 a.wait_for_timeout(350)
 a.evaluate("nativeUpdate({running:true,paused:false,ready:true,name:'تست',transport:'walk',seconds:31,accuracy:6,km:1.2,signal:'در حال ضبط',cloud:'ذخیره'})")
 assert a.locator('#rend').is_visible()
 assert not a.locator('.studioNav').is_visible()
 assert a.locator('#map').bounding_box()['height']>150
 a.close()
 for owner in [False,True]:
  a=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
  a.set_default_timeout(5500)
  a.on('pageerror',lambda e:errors.append(e.stack))
  a.on('dialog',lambda d:d.accept("Cafe"))
  a.add_init_script("""window.n=0;const now=Date.now();Date.now=()=>now+n;window.step=(x,t,accuracy=8)=>{n+=t;window.pos({coords:{latitude:x,longitude:51.4,accuracy}})};navigator.geolocation.watchPosition=f=>{window.pos=f;return 5};navigator.geolocation.clearWatch=()=>window.pos=null""")
  if owner:a.add_init_script("window.Telegram={WebApp:{ready(){},expand(){},isVersionAtLeast(v){return v==='8.0'},initData:'mock',LocationManager:{isLocationAvailable:true,init(f){f()},getLocation(f){window.pos=({coords:c})=>f({...c,horizontal_accuracy:c.accuracy})}}}}")
  a.route('**/*',serve)
  a.goto(base+('' if owner else '?record=1'),wait_until='domcontentloaded')

  a.wait_for_timeout(450)
  click=lambda s:a.locator(s).click()
  click('#recorder [data-page=options]')
  click('#settingsSheet .sheetTitle button')
  if owner:
   click('#recorder [data-page=trips]')
   click('#filters button:nth-child(2)')
   assert a.locator('#allTrips section:visible').count()==1
   click('#closeTrips')
  click('#renameTrip')
  a.fill('#rname','تهران‌گردی')
  click('#renameSheet .primary')
  click('#recorder [data-mode=metro]')
  click('#rstart')
  a.evaluate('step(35.71,1);step(35.71002,10000);step(35.71001,35000);step(35.71001,45000);step(35.71,35000)')
  assert a.locator('#rkm').inner_text()=='۰.۰۰'
  click('#ryes')
  a.fill('#pinTitle','توقف')
  a.set_input_files('#pinPhoto','docs/small.png')
  click('#spotNote button')
  click('#rpin')
  click('#tabMusic')
  a.fill('#rsong','Example')
  click('#radd')
  a.evaluate('step(35.711,10000);step(35.7111,10000);step(35.7112,10000)')
  a.wait_for_timeout(400)
  click('#rstart')
  click('#rmore')
  assert a.locator('#rmarks .rmark').count()==2
  click('#detailsSheet .sheetTitle button')
  click('#rend')
  a.wait_for_timeout(500)
  if owner:
   assert a.evaluate("editing")
   assert a.locator('#editName').is_visible()
   assert store['stops'][0]['spots'][0]['photos'][0].startswith('data:image/jpeg')
   click('#edit')
   click('#readerBar [data-page=trips]')
   click('#newManual')
   assert a.evaluate('editing && postName==="Cafe"')
  else:
   click('#allTrips .tripOpen')
   assert a.locator('#sharePost').is_hidden()
  print('ok',owner)

 for idx,(x,y) in enumerate([(320,568),(430,932),(844,390),(1300,850)]):
  a=b.new_page(viewport={'width':x,'height':y},is_mobile=x<1000,has_touch=True)
  a.route('**/*',serve)
  a.on('pageerror',lambda e:errors.append(e.stack))
  a.goto(base+'?record=1')
  a.wait_for_timeout(250)
  assert a.evaluate("document.getElementById('recorder').scrollWidth<=innerWidth && document.getElementById('rstart').getBoundingClientRect().bottom<=innerHeight")
  a.keyboard.press('Escape')
  a.wait_for_timeout(200)
  a.close()
 b.close()
assert not errors, errors
print("Recorder screens passed")
