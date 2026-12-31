"use strict";
if(location.search==="?studio"){
 document.body.classList.add("phone")
 const view=document.createElement("div"),canvas=document.getElementById("map")
 document.body.append(view)
 const UI=ParsehUI,el=id=>document.getElementById(id),digits=n=>String(n).replace(/[0-9]/g,d=>"۰۱۲۳۴۵۶۷۸۹"[d])
 UI.build(view,true)
 el("gps").replaceWith(canvas)
 document.querySelector("main").remove()
 home.remove()
 UI.labels(map)
 const native=action=>{location.href="parseh://control/"+action}
 const preferences=document.createElement("dialog")
 preferences.className="prefSheet"
 document.body.append(preferences)
 const head=title=>'<div class="sheetTitle">'+title+'<button id="exitPrefs" aria-label="بستن">'+UI.ic("x")+'</button></div>'
 let lastFrame={},opened=""
 function sheet(which){
  const {row}=UI
  opened=which
  preferences.innerHTML=which==="options"?head("تنظیمات")+
   row("music","music-2","ثبت موسیقی اسپاتیفای")+
   row("delay","timer","پیشنهاد توقف")+
   row("widget","layout-grid","افزودن ویجت به صفحهٔ اصلی")+
   row("connect","smartphone","اتصال به پنل پرسه")+
   row("sync","refresh-cw","همگام‌سازی اکنون")+
   row("archive","archive","آرشیو آفلاین گوشی")+
   '<p><small>مسیرها تا زمانی که خودت منتشرشان نکنی خصوصی می‌مانند. ضبط پس از خاموش‌شدن صفحه هم ادامه دارد.</small></p>':
   head("ضبط جاری")+'<p id="details"></p>'+row("notes","map-pin-plus","عکس و یادداشت")+row("sync","cloud","همگام‌سازی اکنون")
  const notes=preferences.querySelector('[data-option="notes"]')
  if(notes)notes.hidden=!lastFrame.ready
  for(const b of preferences.querySelectorAll("[data-option]")){
   const hint=document.createElement("small");hint.id="hint-"+b.dataset.option;b.querySelector("span").append(hint)
   b.onclick=()=>native(b.dataset.option)
  }
  el("exitPrefs").onclick=()=>preferences.close()
  preferences.onclose=()=>opened=""
  lucide.createIcons()
  update(lastFrame)
  preferences.showModal()
 }
 function set(id,v){const e=el(id);if(e&&e.textContent!==v)e.textContent=v}
 function update(frame){
  lastFrame=frame
  const {running,paused,ready,name,transport,seconds,km,accuracy,cloud,music,track,count,delay,signal,connected}=frame
  UI.state(running&&!paused,running)
  UI.mode(transport)
  set("tripTitle",name||"مسیر تازه")
  set("rstate",running?(paused?"ضبط در مکث":signal):"آمادهٔ ضبط")
  set("rinfo",running?(track?"♫ "+track:cloud):"موقعیت فقط با شروع ضبط ثبت می‌شود")
  set("rtime",digits(String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0")))
  set("rkm",digits(km.toFixed(2)))
  set("racc",accuracy?digits(accuracy):"—")
  el("suggestion").hidden=!frame.offer||!ready
  el("rpin").disabled=!ready
  el("rpin").title=ready?"عکس یا یادداشت":"در انتظار موقعیت"
  set("hint-delay",digits(delay)+" دقیقه")
  set("hint-connect",connected?"گوشی متصل است":"اتصال با کد یک‌بارمصرف")
  set("hint-sync",cloud)
  set("hint-music",music?"روشن":"خاموش")
  set("details",name+" · "+digits(count)+" آهنگ · "+cloud)
  if(!running&&opened==="more")preferences.close()
 }
 window.nativeUpdate=update
 el("fitTrip").onclick=()=>{if(last)draw(last,true)}
 el("renameTrip").onclick=()=>native("title")
 el("rmore").onclick=()=>sheet("more")
 el("rno").onclick=()=>native("dismiss")
 el("ryes").onclick=el("rpin").onclick=()=>native("notes")
 el("rend").onclick=()=>native("end")
 el("rstart").onclick=()=>native("toggle")
 view.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>native(b.dataset.mode))
 view.querySelector('[data-page="options"]').onclick=()=>sheet("options")
 view.querySelector('[data-page="trips"]').onclick=()=>native("trips")
 new ResizeObserver(()=>map.invalidateSize()).observe(canvas)
 window.exitSheet=()=>{if(preferences.open){preferences.close();return true}return false}
}
