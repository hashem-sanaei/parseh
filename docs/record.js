"use strict";
(()=>{
const panel=document.createElement("dialog")
panel.id="recorder"
panel.setAttribute("aria-label","ضبط مسیر")
const UI=ParsehUI
document.body.append(panel)
UI.build(panel)
function sheet(id,title,html){
 const d=document.createElement("dialog")
 d.id=id;d.className="prefSheet";d.setAttribute("aria-label",title)
 d.innerHTML='<div class="sheetTitle">'+title+'<button aria-label="بستن">'+UI.ic("x")+'</button></div>'+html
 document.body.append(d)
 d.querySelector("button").onclick=()=>d.close()
 return d
}
const settings=sheet("settingsSheet","تنظیمات",
 '<label>پیشنهاد ثبت نقطه پس از توقف<select id="rwait"><option value="120">۲ دقیقه</option><option value="300">۵ دقیقه</option><option value="600">۱۰ دقیقه</option></select></label>'+
 '<div id="ownerTools">'+UI.row("phoneOpen","smartphone","اتصال گوشی اندروید")+UI.row("people","users","مخاطبان ربات")+'</div>'+
 UI.row("download","download","دانلود پرسه برای اندروید","ضبط با صفحهٔ خاموش و ثبت موسیقی اسپاتیفای")+
 UI.row("reloadApp","refresh-cw","دریافت آخرین نسخه","پرسه ۱.۴")+
 '<p><small>برای ضبط در وب و تلگرام، پرسه را باز و صفحه را روشن نگه دار. قفل شدن صفحه ممکن است باعث وقفه شود.</small></p><small id="accountHint"></small>')
const rename=sheet("renameSheet","نام مسیر",'<form><input id="rname" aria-label="نام مسیر" maxlength="65" required><button class="primary">ذخیره</button></form>')
const info=sheet("detailsSheet","ضبط جاری",'<small id="rbackup" role="status"></small>'+UI.row("name","pencil","ویرایش نام مسیر")+UI.row("file","download","دانلود مسیر","فایل JSON")+'<div id="rmarks"></div><button id="rreset" class="danger">کنار گذاشتن ضبط محلی</button>')
const add=sheet("pinSheet","ثبت در این نقطه",`
<div class="pickTabs"><button id="tabNote" aria-pressed="true">عکس و یادداشت</button><button id="tabMusic" aria-pressed="false">موسیقی</button></div>
<form id="spotNote"><label>نام نقطه<input id="pinTitle" maxlength="100" required></label>
<label>یادداشت<textarea id="pinNote" rows="2" maxlength="800"></textarea></label>
<label>افزودن عکس<input type="file" accept="image/*" id="pinPhoto"></label>
<button class="primary">ثبت نقطه</button></form>
<div id="rmusic" hidden><label>آهنگ و خواننده<input id="rsong" maxlength="94" dir="auto"></label>
<label>لینک اسپاتیفای (اختیاری)<input id="rsongLink" type="url" dir="ltr"></label>
<button class="primary" id="radd">ثبت آهنگ</button>
<details><summary>وارد کردن تاریخچهٔ اسپاتیفای</summary><small>فقط آهنگ‌های هم‌زمان با این مسیر ثبت می‌شوند.</small><input type="file" id="rhistory" accept=".json,application/json"></details><small id="rmstatus" role="status"></small></div>`)
const readerBar=document.createElement("div")
readerBar.id="readerBar"
readerBar.innerHTML=UI.nav("trips")
document.querySelector("main").after(readerBar)
lucide.createIcons()
const el=id=>document.getElementById(id), label=(id,v)=>el(id).textContent=v
let tg=window.Telegram?.WebApp
let gps,lineLayer,session,active=false,watch=null,poll=null,wake=null,epoch=0,anchor,offer,runStart,cloudJob,changed=false,saveAt=0,revision,storeKey,lastPoint,closing=false
const clock=t=>new Date(t).toTimeString().slice(0,5)
const distance=(a,b)=>L.latLng(a).distanceTo(b)
function blank(){
 return {id:crypto.randomUUID(),points:[],marks:[],duration:0,name:"پرسهٔ "+new Date().toLocaleDateString("fa-IR"),mode:"walk"}
}
function show(){
 if(panel.open)return
 tg=window.Telegram?.WebApp
 if(cloudJob)return cloudJob.then(()=>show())
 session=null
 if(editing||drawing)return notify("ابتدا ویرایش فعلی را تمام کن.")
 storeKey=owner?"parseh:ownerTrack":"parseh:deviceTrack"
 try{session=JSON.parse(localStorage.getItem(storeKey))}catch{}
 if(!session)session=blank()
 clearOffer();changed=false;saveAt=0;el("rsong").value="";el("rsongLink").value=""
 label("rbackup","");label("rmstatus","");label("racc","—")
 revision=session.revision||null
 el("rname").value=session.name
 label("tripTitle",session.points.length?session.name:session.named?session.name:"مسیر تازه")
 delete el("rinfo").dataset.error
 label("rinfo",owner?"ذخیرهٔ خصوصی در حساب پرسه · صفحه را روشن نگه دار":"ذخیره فقط روی این دستگاه · صفحه را روشن نگه دار")
 label("rstate",session.points.length?"ضبط در مکث":"آمادهٔ ضبط")
 panel.showModal()
 el("recorder").scrollTop=0
 if(!gps){
  gps=L.map("gps",{zoomControl:false,maxZoom:21}).setView([35.716,51.41],14)
  gps.attributionControl.setPrefix(false)
  const streetsLayer=L.gridLayer({attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · OpenFreeMap'})
  streetsLayer.createTile=layer.createTile
  streetsLayer.addTo(gps);UI.labels(gps)
  new ResizeObserver(()=>gps.invalidateSize()).observe(el("gps"))
  lineLayer=L.layerGroup().addTo(gps)
 }
 gps.invalidateSize()
 paint(true)
 if(session.points.length&&owner&&(!session.revision||session.pending))backup()
}
function duration(){return session.duration+(active?Date.now()-runStart:0)}
function stats(){
 const sec=Math.floor(duration()/1000)
 label("rtime",fa(String(Math.floor(sec/60)).padStart(2,"0")+":"+String(sec%60).padStart(2,"0")))
}
setInterval(()=>{if(active)stats()},1000)
function paint(fit=false){
 const points=session.points
 let meters=0,part=[]
 lineLayer.clearLayers()
 const draw=()=>{if(part.length>1)L.polyline(part,{weight:5,color:"#087665"}).addTo(lineLayer)}
 points.forEach((p,i)=>{
  if(p.gap){draw();part=[]}
  if(part.length)meters+=distance(p,points[i-1])
  part.push([p.lat,p.lng])
 })
 draw()
 if(points.length){
  const p=points.at(-1)
  L.circleMarker(p,{radius:8,color:"white",weight:3,fillColor:"#c44227",fillOpacity:1}).addTo(lineLayer)
  if(fit)gps.fitBounds(L.latLngBounds(points),{maxZoom:17,padding:[24,24]})
  else if(active)gps.setView(p,Math.max(16,gps.getZoom()),{animate:false})
 }
 label("rkm",fa((meters/1000).toFixed(2)))
 stats()
 el("rend").disabled=info.querySelector('[data-option="file"]').disabled=el("rpin").disabled=el("radd").disabled=!points.length
 UI.state(active,points.length>0)
 UI.mode(session.mode)
 el("rreset").disabled=active||!points.length
 panel.dataset.track=points.length?session.id:""
 el("rmarks").replaceChildren()
 for(const mark of session.marks){
  const p=points[mark.i]
  L.circleMarker(p,{radius:6,color:"#fff",fillColor:"#b33923",fillOpacity:1}).addTo(lineLayer)
  const row=document.createElement("div"),remove=document.createElement("button")
  row.className="rmark";row.textContent=fa(clock(mark.t))+" · "+mark.title
  remove.textContent="حذف";remove.onclick=()=>{if(!confirm("این نقطه حذف شود؟"))return;session.marks.splice(session.marks.indexOf(mark),1);persist();paint()}
  row.append(remove);el("rmarks").append(row)
 }
}
function route(){
 const points=session.points,items=[]
 let start=0
 function add(i,title,link){
  const p=points[i]
  const spots=session.marks.filter(m=>m.i>=start&&m.i<=i).map(m=>({lat:points[m.i].lat,lng:points[m.i].lng,title:m.title,notes:clock(m.t)+(m.notes?" · "+m.notes:""),photos:m.photo?[m.photo]:[]}))
  items.push({title,time:clock(p.t),lat:p.lat,lng:p.lng,mode:p.mode,notes:p.gap&&i?"ادامه پس از وقفهٔ ثبت موقعیت":"",photos:[],spots,path:link?points.slice(items.at(-1).point,i+1).map(q=>[q.lat,q.lng]):[],point:i})
  start=i+1
 }
 add(0,"شروع",false)
 for(let i=1;i<points.length;i++){
  if(points[i].gap&&start<i)add(i-1,"پیش از وقفه",true)
  if(points[i].gap||i===points.length-1||points[i+1].mode!==points[i].mode)
   add(i,points[i].gap?"ادامهٔ مسیر":i===points.length-1?"آخرین نقطه":"تغییر وسیله",!points[i].gap)
 }
 return items.map(({point,...item})=>item)
}
function storageError(){
 const warning="حافظه پر است. از منوی سه‌نقطه، مسیر را دانلود کن."
 label("rbackup",warning);label("rinfo",warning);el("rinfo").dataset.error="true"
}
function persist(){
 session.pending=true

 try{localStorage.setItem(storeKey,JSON.stringify({...session,duration:duration()}))}catch{storageError()}
 changed=true
 if(owner&&session.points.length&&Date.now()-saveAt>12000)backup()
}
async function backup(){
 if(!owner||!session.points.length)return
 if(cloudJob)return cloudJob
 const current=session
 changed=false;saveAt=Date.now()
 label("rbackup","ذخیرهٔ پیش‌نویس خصوصی…")
 cloudJob=(async()=>{
  try{
   const result=await draftRequest({action:"save",id:current.id,name:current.name,op:crypto.randomUUID(),base:revision,stops:route()})
   if(current!==session)return
   revision=session.revision=result.revision;session.pending=changed
   remoteDrafts.set(session.id,result);listLocalDrafts()
   try{localStorage.setItem(storeKey,JSON.stringify({...session,duration:duration()}))}catch{}
   label("rbackup","ذخیرهٔ ابری · "+fa(clock(Date.now())))
   if(!el("rinfo").hasAttribute("data-error"))label("rinfo","ذخیرهٔ ابری "+fa(clock(Date.now()))+" · صفحه را روشن نگه دار")
  }catch(e){
   changed=true
   if(e.status===409){session.id=crypto.randomUUID();session.revision=revision=null;session.name=(session.name.slice(0,50)+" · نسخهٔ دوم");el("rname").value=session.name}
   if(!el("rinfo").hasAttribute("data-error"))label("rinfo","در انتظار ذخیرهٔ ابری · جزئیات در منوی سه‌نقطه")
   label("rbackup",e.status===403?"ورود منقضی شد. از تلگرام دوباره وارد شو.":"ذخیرهٔ ابری معوق · مسیر را دانلود کن.")
  }finally{cloudJob=null}
 })()
 return cloudJob
}
setInterval(()=>{if(panel.open&&owner&&changed&&session?.points.length&&Date.now()-saveAt>12000)backup()},13000)
function clearOffer(){offer=null;el("suggestion").hidden=true}
let candidate=null,moving=false
function movedEnough(prev,p,accuracy,speed){
 const north=(p.lat-prev.lat)*111200,east=(p.lng-prev.lng)*111200*Math.cos(prev.lat*Math.PI/180)
 const d=Math.hypot(east,north),err=Math.min(34,Math.hypot(accuracy||10,Math.min(prev.accuracy||10,18)))
 const limit=moving?Math.max(6,err*.8):Math.max(14,err*1.3)
 if(d<limit){candidate=null;if(speed<.65||d<3)moving=false;return false}
 if(moving&&speed>=.7)return true
 const agrees=candidate&&east*candidate.east+north*candidate.north>.75*d*candidate.d&&d>=candidate.d-4
 candidate={east,north,d,votes:agrees?candidate.votes+1:1}
 if(candidate.votes>=2&&(speed>=.75||d>Math.max(26,limit*1.6)&&candidate.votes>=3)){
  candidate=null;moving=true;return true
 }
 return false
}
function sample(lat,lng,accuracy,speed=-1){
 if(!active||document.hidden||!Number.isFinite(lat)||!Number.isFinite(lng))return
 const t=Date.now(),points=session.points,prev=points.at(-1),p={lat,lng,t,accuracy,mode:session.mode}
 label("racc",accuracy?fa(Math.round(accuracy)):"—")
 if(accuracy>50)return label("rstate","دقت کم است؛ منتظر موقعیت بهتر…")
 const gap=!lastPoint||t-lastPoint.t>60000
 const delta=prev?distance(prev,p):0
 if(prev&&!gap&&delta>Math.max(70,(t-prev.t)/1000*65))return
 if(gap){candidate=null;moving=false}
 const moved=gap||movedEnough(prev,p,accuracy,speed??-1)
 if(!moved){p.lat=prev.lat;p.lng=prev.lng}
 if(gap||!anchor||distance(anchor,p)>35)anchor={...p,i:points.length,asked:false}
 if(!moving&&!anchor.asked&&!offer&&t-anchor.t>=Number(el("rwait").value)*1000){
  anchor.asked=true;offer=anchor
  el("suggestion").hidden=false
  el("suggestion").scrollIntoView({block:"nearest"})
  tg?.HapticFeedback?.notificationOccurred?.("success")
 }
 session.last=t;lastPoint=p
 if(moved||prev.mode!==p.mode){
  p.gap=gap&&!!prev
  points.push(p);persist();paint(!prev)
 }else anchor.i=Math.min(anchor.i,points.length-1)
 label("rstate","در حال ضبط · "+fa(points.length)+" نقطه"+(points.some(v=>v.gap)?" · دارای وقفه":""))
}
function stop(){
 if(!active)return
 session.duration=duration();active=false;epoch++;lastPoint=anchor=null
 if(watch!==null)navigator.geolocation.clearWatch(watch)
 watch=null;clearInterval(poll);wake?.release().catch(()=>{})
 tg?.disableClosingConfirmation?.()
 if(session.points.length)persist()
 label("rstate",session.points.length?"ضبط در مکث":"آمادهٔ ضبط")
 paint(true)
}
async function keepAwake(){try{const lock=await navigator.wakeLock.request("screen");if(active)wake=lock;else lock.release()}catch{}}
function begin(){
 active=true;runStart=Date.now();clearOffer()
 const token=++epoch
 label("rstate","در انتظار موقعیت دقیق…");paint()
 keepAwake()
 function denied(){if(token!==epoch)return;stop();label("rstate","موقعیت دریافت نشد. مجوز مکان را در تنظیمات گوشی و تلگرام بررسی کن.")}
 function web(){
  if(!navigator.geolocation)return denied()
  watch=navigator.geolocation.watchPosition(({coords:c})=>{if(token===epoch)sample(c.latitude,c.longitude,c.accuracy,c.speed)},e=>{
   if(token!==epoch)return
   if(e.code===1)denied();else label("rstate","سیگنال ضعیف است؛ منتظر موقعیت…")
  },{enableHighAccuracy:true,timeout:20000,maximumAge:0})
 }
 const lm=tg?.LocationManager
 if(tg?.initData&&lm&&tg.isVersionAtLeast("8.0")){
  lm.init(()=>{
   if(token!==epoch)return
   if(!lm.isLocationAvailable)return web()
   const read=()=>{if(!document.hidden&&token===epoch)lm.getLocation(p=>{if(token===epoch)p?sample(p.latitude,p.longitude,p.horizontal_accuracy,p.speed):denied()})}
   poll=setInterval(read,6000);read()
  })
 }else web()
 if(tg?.initData)tg.enableClosingConfirmation?.()
}
document.addEventListener("visibilitychange",()=>{
 if(!active)return
 if(document.hidden){persist();backup()}
 else keepAwake()
})
el("rstart").onclick=()=>{
 if(active){stop();return}
 if(!panel.open||closing)return
 begin()
}
panel.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{
 session.mode=b.dataset.mode;UI.mode(session.mode);persist()
})
el("fitTrip").onclick=()=>{if(session.points.length)paint(true);else gps.setView([35.716,51.41],14)}
el("renameTrip").onclick=info.querySelector('[data-option="name"]').onclick=()=>{
 el("rname").value=session.name;rename.showModal();el("rname").select()
}
rename.querySelector("form").onsubmit=e=>{
 e.preventDefault()
 if(!el("rname").value.trim())return
 session.named=true;session.name=el("rname").value.trim()
 label("tripTitle",session.name);persist();rename.close()
}
el("rmore").onclick=()=>info.showModal()
try{el("rwait").value=localStorage.getItem("parseh:wait")||"120"}catch{}
el("rwait").onchange=e=>{try{localStorage.setItem("parseh:wait",e.target.value)}catch{}}
function mark(i,title,notes="",t=Date.now(),photo){
 if(!title?.trim())return
 session.marks.push({i,title:title.trim().slice(0,100),notes,t,photo})
 persist();paint()
}
let point
function selectTab(music){
 el("tabNote").setAttribute("aria-pressed",String(!music));el("tabMusic").setAttribute("aria-pressed",String(music))
 el("rmusic").hidden=!music;el("spotNote").hidden=music
}
el("tabNote").onclick=()=>selectTab(false)
el("tabMusic").onclick=()=>selectTab(true)
function openPoint(p){
 point=p
 el("spotNote").reset();selectTab(false);label("rmstatus","");add.showModal()
}
el("rpin").onclick=()=>openPoint({i:session.points.length-1,t:Date.now()})
el("ryes").onclick=()=>openPoint(offer)
el("spotNote").onsubmit=async e=>{
 e.preventDefault()
 const file=el("pinPhoto").files[0],title=el("pinTitle").value.trim(),notes=el("pinNote").value.trim(),target=point
 if(!title)return
 e.target.inert=true
 try{
  const photo=file?await compressImage(file):undefined
  if(!add.open||point!==target)return
  mark(target.i,title,notes,target.t,photo)
  if(target===offer)clearOffer()
  add.close()
 }catch{alert("عکس بارگذاری نشد. عکس دیگری انتخاب کن.")}
 finally{e.target.inert=false}
}
el("rno").onclick=clearOffer
el("radd").onclick=()=>{
 const value=el("rsong").value.trim()
 const url=el("rsongLink").value.trim()||(/^https?:/.test(value)?value:"")
 if(!value&&!url)return label("rmstatus","نام یا لینک آهنگ را وارد کن.")
 const link=url.match(/^https:\/\/(?:open\.spotify\.com\/(?:intl-\w+\/)?track\/[A-Za-z0-9]+|spotify\.link\/[A-Za-z0-9]+)(?:\?.*)?$/)
 if(url&&!link)return label("rmstatus","لینک اشتراک آهنگ اسپاتیفای را وارد کن.")
 mark(point.i,"♫ "+(value&&value!==url?value:"اسپاتیفای"),url.split("?")[0],point.t)
 el("rsong").value="";el("rsongLink").value=""
 if(point===offer)clearOffer();add.close()
}
function importSongs(rows){
 const points=session.points
 if(!points.length)return label("rmstatus","ابتدا مسیر را ضبط کن.")
 let count=0
 for(const row of rows){
  const t=Date.parse(row.played_at||row.ts||(row.endTime?.replace(" ","T")+"Z"))
  const name=row.track?.name||row.master_metadata_track_name||row.trackName
  const artist=row.track?.artists?.[0]?.name||row.master_metadata_album_artist_name||row.artistName
  if(!name||!Number.isFinite(t)||t<points[0].t||t>(session.last||points.at(-1).t)||session.marks.some(m=>m.t===t))continue
  const i=points.findLastIndex(p=>p.t<=t)
  if(i<0||points[i+1]?.gap&&t!==points[i].t)continue
  session.marks.push({i,t,title:("♫ "+name+(artist?" · "+artist:"")).slice(0,100),notes:"Spotify"})
  count++
 }
 if(count){persist();paint()}
 label("rmstatus",fa(count)+" آهنگ هم‌زمان به مسیر اضافه شد.")
}
el("rhistory").onchange=async e=>{
 try{importSongs(JSON.parse(await e.target.files[0].text()))}catch{label("rmstatus","فایل معتبر نیست.")}
 e.target.value=""
}
info.querySelector('[data-option="file"]').onclick=()=>download(route())
function download(data){
 const a=document.createElement("a")
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}))
 a.download="parseh-route.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
async function finish(){
 if(closing)return
 closing=true
 stop()
 if(session.points.length&&owner){
  panel.inert=true
  await backup()
  if(changed)await backup()
  panel.inert=false
  if(changed){closing=false;info.showModal();return}
  postId=session.id;key=draftKey();postName=session.name;activeRevision=revision
  stops=route();dirty=editing=true
  listLocalDrafts();render(0)
  try{localStorage.removeItem(storeKey)}catch{};session=null
  panel.close()
 }else{
  try{
   localStorage.setItem("parseh:finished:"+session.id,JSON.stringify({name:session.name,stops:route(),date:Date.now()}))
   localStorage.removeItem(storeKey);session=null;panel.close();show();showTrips()
  }catch{alert("ذخیره انجام نشد. از جزئیات ضبط فایل مسیر را دانلود کن.")}
 }
 closing=false
}
el("rend").onclick=()=>{if(confirm(owner?"ضبط پایان یابد و پیش‌نویس خصوصی برای بازبینی باز شود؟":"ضبط پایان یابد و مسیر در سفرهای این دستگاه ذخیره شود؟"))finish()}
el("rreset").onclick=async()=>{
 if(!confirm("ضبط محلی کنار گذاشته شود؟ ابتدا فایل مسیر را دانلود کن."))return
 if(owner){await backup();if(changed)return}
 localStorage.removeItem(storeKey);session=null;info.close();panel.close();show()
}
panel.addEventListener("cancel",e=>{
 if(active||closing){e.preventDefault();if(!closing&&confirm("ضبط مکث شود؟"))stop();return}
 clearOffer();if(changed)backup()
})
el("recordTrip").onclick=show
function showTrips(){
 if(owner)return el("libraryOpen").click()
 const list=el("allTrips"),library=el("library")
 list.replaceChildren()
 for(const id of Object.keys(localStorage).filter(k=>k.startsWith("parseh:finished:")).reverse()){
  const data=JSON.parse(localStorage.getItem(id))
  const section=document.createElement("section")
  const heading=document.createElement("b")
  heading.textContent=data.name
  const more=document.createElement("small")
  more.textContent="خصوصی · روی این دستگاه"
  const open=document.createElement("button")
  open.append(heading,more);open.className="tripOpen"
  open.onclick=()=>{
   library.close();panel.close()
   stops=data.stops;postId="";postName=data.name;dirty=false
   el("posts").add(new Option(data.name,"",true,true))
   document.body.classList.add("localView")
   render(0)
  }
  const menu=document.createElement("details")
  menu.innerHTML='<summary aria-label="مدیریت مسیر">•••</summary><button>دانلود</button><button class="danger">حذف</button>'
  menu.querySelector("button").onclick=()=>download(data.stops)
  menu.lastChild.onclick=()=>{if(confirm("این سفر از دستگاه پاک شود؟")){localStorage.removeItem(id);if(document.body.classList.contains("localView"))location.reload();else showTrips()}}
  section.append(open,menu);list.append(section)
 }
 for(const option of el("posts").options){
  if(!option.value)continue
  const b=document.createElement("button")
  b.className="prefRow";b.textContent=option.text+" · عمومی"
  b.onclick=()=>location.search="?record=1&post="+encodeURIComponent(option.value)
  list.append(b)
 }
 if(!library.open)library.showModal()
}
for(const bar of [panel,readerBar]){
 bar.querySelector('[data-page="trips"]').onclick=showTrips
 bar.querySelector('[data-page="record"]').onclick=show
 bar.querySelector('[data-page="options"]').onclick=()=>{
  el("ownerTools").hidden=!owner
  label("accountHint",owner?el("accountState").textContent:"سفرهای خصوصی این مرورگر فقط روی همین دستگاه ذخیره می‌شوند.")
  settings.showModal()
 }
}
for(const b of settings.querySelectorAll("[data-option]"))b.onclick=()=>{
 const id=b.dataset.option
 if(id==="download"){location.href="./Parseh.apk?v=14";return}
 settings.close();el(id).click()
}
const callback=new URLSearchParams(location.search)
if(callback.has("record")&&!tg?.initData&&!location.hash.includes("tgWebAppData")){
 el("recordTrip").hidden=false;if(!callback.has("post"))show()
}
})()
