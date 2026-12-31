"use strict";
// Shared by the Telegram recorder, installed web app and packaged Android recorder.
window.ParsehUI=(()=>{
 const $=id=>document.getElementById(id)
 const modes=[["walk","footprints","پیاده"],["snapp","car-front","ماشین"],["metro","train-front","مترو"],["bus","bus","اتوبوس"]]
 const ic=name=>'<i data-lucide="'+name+'" aria-hidden="true"></i>'
 const brand='<span class="studioBrand">'+ic("route")+'پرسه</span>'
 const menus=[["record","circle-dot","ضبط مسیر"],["trips","map","سفرها"],["options","settings-2","تنظیمات"]]
 const nav=selected=>'<div class="studioNav" role="navigation" aria-label="بخش‌های پرسه">'+menus.map(([key,icon,title])=>'<button type="button" data-page="'+key+'" '+(selected===key?'aria-current="page"':'')+'><span>'+ic(icon)+'</span>'+title+'</button>').join("")+'</div>'
 const row=(key,image,title,hint="")=>'<button type="button" class="prefRow" data-option="'+key+'">'+ic(image)+'<span>'+title+(hint?'<small>'+hint+'</small>':'')+'</span>'+ic("chevron-left")+'</button>'
 function build(root,native=false){
  root.classList.add("studio")
  root.dir="rtl"
  root.innerHTML=`
   <div class="studioTop">${brand}<span class="studioBadge" id="privacy">${ic("lock-keyhole")}خصوصی</span><button id="rmore" aria-label="جزئیات ضبط">${ic("ellipsis")}</button></div>
   <div class="geoArea"><div id="gps" dir="ltr"></div>
   <div class="geoBadge" id="rstate" role="status">آمادهٔ ضبط</div>
   <button aria-label="نمای کلی مسیر" title="نمای کلی مسیر" id="fitTrip">${ic("locate-fixed")}</button>
   <div id="suggestion" hidden><strong>اینجا مکث داشتی. ثبتش کنیم؟</strong><button id="ryes">ثبت</button><button id="rno" aria-label="رد پیشنهاد">${ic("x")}</button></div>
   </div>
   <div class="console">
    <button class="tripName" id="renameTrip"><b id="tripTitle">مسیر تازه</b>${ic("pencil")}</button>
    <div id="rstats"><span><b id="rtime" dir="ltr">۰۰:۰۰</b>زمان</span><span><b id="rkm">۰</b>کیلومتر</span><span><b id="racc">—</b>دقت (متر)</span></div>
    <div class="modes" role="group" aria-label="شیوهٔ رفت‌وآمد">${modes.map(([key,image,name])=>'<button data-mode="'+key+'" aria-pressed="false">'+ic(image)+name+'</button>').join("")}</div>
    <div class="studioStatus" id="rinfo"></div>
    <div id="recordActions">
      <button id="rpin">${ic("map-pin-plus")}ثبت نقطه</button>
      <button id="rstart" class="startTrip">${ic("circle-dot")}شروع ضبط</button>
      <button id="rend" aria-label="پایان ضبط">${ic("square")}پایان</button>
    </div>
   </div>${nav("record")}`
  state(false,false);mode("walk")
 }
 function mode(value){
  document.querySelectorAll(".studio [data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===value)))
 }
 function state(running,hasData){
  const phase=running?"running":hasData?"paused":"ready",root=$("rstart").closest(".studio")
  if(root.dataset.phase===phase)return
  root.dataset.phase=phase
  $("rstart").innerHTML=running?ic("pause")+"مکث":ic("circle-dot")+(hasData?"ادامه":"شروع ضبط")
  $("rstart").setAttribute("aria-label",running?"مکث":hasData?"ادامهٔ ضبط":"شروع ضبط")
  lucide.createIcons()
 }
 function labels(map){
  const places=[[35.7173,51.4265,"هفت تیر"],[35.7116,51.407,"میدان ولیعصر"],[35.7195,51.4113,"بهجت‌آباد"],[35.7278,51.419,"عباس‌آباد"],[35.737,51.415,"آرژانتین"],[35.7575,51.41,"ونک"],[35.754,51.394,"ده ونک"],[35.7137,51.422,"کریم‌خان زند"],[35.706,51.414,"انقلاب"],[35.73,51.41,"یوسف‌آباد"],[35.714,51.401,"بلوار کشاورز"]]
  const group=L.layerGroup(places.map(([x,y,n])=>L.marker([x,y],{interactive:false,keyboard:false,zIndexOffset:-1500,icon:L.divIcon({className:"studioPlace",iconSize:[112,28],html:n})})))
  const update=()=>map.getZoom()>=14?group.addTo(map):group.remove()
  map.on("zoomend",update);update()
 }
 return {build,state,mode,labels,nav,row,ic}
})()
