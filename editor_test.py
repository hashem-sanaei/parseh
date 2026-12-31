"""Exercise the packaged editor against a fake Android WebMessagePort without touching any user's trips."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, zipfile, tempfile, mimetypes, os
from urllib.parse import urlparse

site = "https://appassets.androidplatform.net"
policy = Path("android/Editor.java").read_text(encoding="utf8").split('h.put("Content-Security-Policy","')[1].split('");')[0]
with tempfile.TemporaryDirectory() as folder, sync_playwright() as playwright:
    root = Path(folder)
    with zipfile.ZipFile("docs/Parseh.apk") as archive:
        assert not archive.testzip()
        archive.extractall(root)
    def serve(r):
        if not r.request.url.startswith(site + "/editor/"):
            return r.abort()
        path = root / "assets" / urlparse(r.request.url).path[1:]
        r.fulfill(path=path, headers={"Content-Security-Policy":policy}, content_type=mimetypes.guess_type(str(path))[0])
    browser=playwright.chromium.launch(channel="chrome")
    errors=[]
    for case in ("new","local","private","public"):
        page=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
        page.set_default_timeout(4200)
        page.on("pageerror",lambda error: errors.append(error.stack))
        page.on("dialog",lambda d:d.accept())
        page.route("**/*",serve)
        page.goto(site+"/editor/index.html")
        def shot(name):
            if os.getenv("PREVIEW"):
                page.screenshot(path=Path(os.environ["PREVIEW"])/(name+".png"))
        def check(predicate):
            for _ in range(70):
                if page.evaluate(predicate):
                    return
                page.wait_for_timeout(100)
            raise AssertionError((predicate,errors,page.evaluate("actions.map(a=>a.action)")))
        def click(selector):
            page.locator(selector).first.click()
        state={"id":"550e8400-e29b-41d4-a716-446655440000","name":"پیاده تا پارک","manager":case!="local","editable":case!="public","fresh":case in ("local","new"),"posterOnly":case=="public","visible":case=="public","stops":json.loads(Path("docs/trip.json").read_text(encoding="utf8"))}
        page.evaluate("""data=>{
          const channel=new MessageChannel()
          window.actions=[]
          channel.port1.onmessage=({data:msg})=>{
            const {seq,action,data:body}=JSON.parse(msg)
            actions.push({action,body})
            const result=action==='init'?data:action==='save'?{id:body.id,name:body.name,total:body.stops.length,revision:body.op}:{ok:true}
            channel.port1.postMessage(JSON.stringify([seq,result]))
          }
          window.postMessage('start',location.origin,[channel.port2])
        }""",state)
        page.wait_for_timeout(450)
        assert not errors,errors
        if state["fresh"]:
            shot("first")
            page.touchscreen.tap(180,265)
            click("#setFirst")
            page.wait_for_timeout(300)
            shot("manual")
            click("#hint")
            click("#centerAdd")
            assert page.evaluate("stops.length===2")
            page.locator('article[data-i="1"] [data-action="draw"]').click()
            page.wait_for_timeout(350)
            page.touchscreen.tap(133,365)
            page.touchscreen.tap(238,462)
            check("drawing.points.length===2")
            click("#spotTab")
            click("#centerAdd")
            page.fill("#placeName","کافهٔ مسیر")
            page.fill("#placeNotes","یادداشت آزمایشی")
            click("#placeSave")
            click("#finish")
            check("stops[1].spots.length===1 && stops[1].path.length===2")

        if state["editable"]:
            page.locator('[data-name="title"]').first.fill("کافه")
            page.locator('article input[type=file]').first.set_input_files("docs/small.png")
            check("stops[0].photos.at(-1)?.startsWith('data:image/jpeg')")
            check("actions.some(a=>a.action==='save') && !pendingDrafts.size")
            click("#publish")
        check("!!imageFile")
        shot("poster"+case)
        assert page.locator("#publishNow").is_visible()==(case in ("new","private"))
        assert page.locator("#linkActions").is_visible()==(case=="public")
        page.select_option("#posterSize","1920")
        check("!!imageFile && document.getElementById('posterPreview').naturalHeight===1920")
        click("#savePoster")
        click("#sendPoster")
        check("['send','jpeg'].every(key=>actions.some(a=>a.action===key && a.body.image.startsWith('data:image/jpeg;base64,')))")
        assert page.evaluate("actions.find(a=>a.action==='send').body.text.includes('?post=')")==state["visible"]
        if case in ("new","local"):
            check("actions.filter(a=>a.action==='save').at(-1).body.stops[1].spots[0].title==='کافهٔ مسیر'")
        if case in ("new","private"):
            click("#publishNow")
            check("actions.some(a=>a.action==='publish'&&a.body.height===1920&&a.body.draftRevision)")
            click("#sendLink")
            check("actions.some(a=>a.action==='link'&&a.body.text.includes('?post='))")
        assert not errors,errors
        print(case,"passed")
        page.close()
    browser.close()
