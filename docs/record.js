"use strict";
(()=>{
const panel=document.createElement("dialog")
panel.id="recorder"
panel.setAttribute("aria-label","ضبط مسیر")
panel.innerHTML=`
<div class="rhead"><b>پرسه‌گردی · ضبط مسیر</b><button id="rclose">بستن</button></div>
<div id="gps" dir="ltr"></div>
<div id="rstats"><span><b id="rkm">۰</b>کیلومتر</span><span><b id="rtime">۰۰:۰۰</b>زمان</span><span><b id="racc">—</b>دقت (متر)</span></div>
<div class="rmain">
<div id="rstate" role="status">برای شروع به موقعیت گوشی اجازه بده.</div>
<small id="rinfo"></small>
<div class="rline"><input id="rname" maxlength="65" aria-label="نام مسیر" placeholder="نام مسیر"><select aria-label="شیوه رفت‌وآمد" id="rmode"><option value="walk">پیاده</option><option value="snapp">ماشین</option><option value="metro">مترو</option><option value="bus">اتوبوس</option></select></div>
<div class="rline"><button id="rstart" class="action">شروع ضبط</button><button id="rend">پایان و بازبینی</button></div>
<section id="suggestion" hidden><b>اینجا مکث داشتی. مینی‌اسپات بسازم؟</b><div class="rline"><button class="action" id="ryes">بله، ثبت کن</button><button id="rno">رد کردن</button></div></section>
<div class="rline"><button id="rpin">＋ مینی‌اسپات</button><select aria-label="زمان پیشنهاد توقف" id="rwait"><option value="120">توقف ۲ دقیقه</option><option value="300">توقف ۵ دقیقه</option><option value="600">توقف ۱۰ دقیقه</option></select></div>
<details id="rmusic"><summary>♫ موسیقی مسیر</summary>
<small>نام آهنگ یا لینک اشتراک‌گذاری Spotify را وارد کن. فقط مشخصات آهنگ در روایت ثبت می‌شود.</small>
<input id="rsong" placeholder="نام آهنگ و خواننده" maxlength="94" dir="auto"><input id="rsongLink" type="url" dir="ltr" placeholder="Spotify link · اختیاری"><button id="radd">ثبت در این نقطه</button>

<small>یا فایل JSON تاریخچهٔ پخش اسپاتیفای را انتخاب کن. فقط آهنگ‌های هم‌زمان با مسیر، روی همین دستگاه انتخاب می‌شوند.</small><input type="file" id="rhistory" accept=".json,application/json"><small id="rmstatus" role="status"></small></details>
<div id="rmarks"></div><small id="rbackup"></small>
<div class="rline"><button id="rexport">دانلود مسیر</button><button id="rreset">مسیر تازه</button></div>
<small>برای ضبط، صفحه را روشن و پرسه را باز نگه دار. هنگام قفل صفحه یا جابه‌جایی بین برنامه‌ها ممکن است نقاطی از دست بروند. قبل از انتشار نقاط خصوصی را بررسی کن.</small>
</div>`
document.body.append(panel)
const el=id=>document.getElementById(id), label=(id,v)=>el(id).textContent=v
const tg=window.Telegram?.WebApp
let gps,lineLayer,session,active=false,watch=null,poll=null,wake=null,epoch=0,anchor,offer,runStart,cloudJob,changed=false,saveAt=0,revision,storeKey,lastPoint,closing=false
const clock=t=>new Date(t).toTimeString().slice(0,5)
const distance=(a,b)=>L.latLng(a).distanceTo(b)
function blank(){
 return {id:crypto.randomUUID(),points:[],marks:[],duration:0,name:"پرسهٔ "+new Date().toLocaleDateString("fa-IR"),mode:"walk"}
}
function show(){
 if(editing||drawing)return notify("ابتدا ویرایش فعلی را تمام کن.")
 storeKey=owner?"parseh:ownerTrack":"parseh:deviceTrack"
 try{session=JSON.parse(localStorage.getItem(storeKey))}catch{}
 if(!session)session=blank()
 clearOffer();changed=false;saveAt=0;el("rsong").value="";el("rsongLink").value=""
 label("rbackup","");label("rmstatus","");label("racc","—")
 revision=session.revision||null
 el("rname").value=session.name
 el("rmode").value=session.mode
 label("rinfo",owner?"ضبط در پیش‌نویس خصوصی ابری ذخیره می‌شود. انتشار فقط با تأیید توست.":"ضبط فقط روی این دستگاه است. برای ذخیرهٔ ابری در پنل مالک، از داخل ربات ضبط کن.")
 label("rstate",session.points.length?"ضبط قبلی بازیابی شد. می‌توانی ادامه بدهی.":"آمادهٔ ضبط · موقعیت فقط بعد از شروع خوانده می‌شود.")
 panel.showModal()
 if(!gps){
  gps=L.map("gps",{zoomControl:false}).setView([35.72,51.4],12)
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(gps)
  lineLayer=L.layerGroup().addTo(gps)
 }
 gps.invalidateSize()
 paint(true)
 if(session.points.length&&owner&&(!session.revision||session.pending))backup()
}
function duration(){return session.duration+(active?Date.now()-runStart:0)}
function stats(){
 const sec=Math.floor(duration()/1000)
 label("rtime",fa(Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0")))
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
 el("rend").disabled=el("rexport").disabled=el("rpin").disabled=el("radd").disabled=!points.length
 label("rstart",active?"مکث":points.length?"ادامهٔ ضبط":"شروع ضبط")
 el("rstart").classList.toggle("live",active)
 el("rreset").disabled=active||!points.length
 el("rmarks").replaceChildren()
 for(const mark of session.marks){
  const p=points[mark.i]
  L.circleMarker(p,{radius:6,color:"#fff",fillColor:"#b33923",fillOpacity:1}).addTo(lineLayer)
  const row=document.createElement("div"),remove=document.createElement("button")
  row.className="rmark";row.textContent=fa(clock(mark.t))+" · "+mark.title
  remove.textContent="حذف";remove.onclick=()=>{session.marks.splice(session.marks.indexOf(mark),1);persist();paint()}
  row.append(remove);el("rmarks").append(row)
 }
}
function route(){
 const points=session.points,items=[]
 let start=0
 function add(i,title,link){
  const p=points[i]
  const spots=session.marks.filter(m=>m.i>=start&&m.i<=i).map(m=>({lat:points[m.i].lat,lng:points[m.i].lng,title:m.title,notes:clock(m.t)+(m.notes?" · "+m.notes:""),photos:[]}))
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
function persist(){
 session.pending=true
 session.name=el("rname").value.trim()||"پرسه"
 try{localStorage.setItem(storeKey,JSON.stringify({...session,duration:duration()}))}catch{label("rbackup","حافظه پر است. فایل مسیر را دانلود کن.")}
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
  }catch(e){
   changed=true
   if(e.status===409){session.id=crypto.randomUUID();session.revision=revision=null;session.name=(session.name.slice(0,50)+" · نسخهٔ دوم");el("rname").value=session.name}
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
 label("rstate","● در حال ضبط · "+fa(points.length)+" نقطه"+(points.some(v=>v.gap)?" · دارای وقفه":""))
}
function stop(){
 if(!active)return
 session.duration=duration();active=false;epoch++;lastPoint=anchor=null
 if(watch!==null)navigator.geolocation.clearWatch(watch)
 watch=null;clearInterval(poll);wake?.release().catch(()=>{})
 tg?.disableClosingConfirmation?.()
 if(session.points.length)persist()
 label("rstate","ضبط متوقف شد.")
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
el("rstart").onclick=()=>active?stop():begin()
el("rmode").onchange=e=>{session.mode=e.target.value;persist()}
el("rname").onchange=persist
function mark(i,title,notes="",t=Date.now()){
 if(!title?.trim())return
 session.marks.push({i,title:title.trim().slice(0,100),notes,t})
 persist();paint()
}
el("rpin").onclick=()=>mark(session.points.length-1,prompt("اسم این مینی‌اسپات؟"))
el("ryes").onclick=()=>{const title=prompt("اسم محل توقف؟");if(title?.trim()){mark(offer.i,title,"توقف در مسیر",offer.t);clearOffer()}}
el("rno").onclick=clearOffer
el("radd").onclick=()=>{
 const value=el("rsong").value.trim()
 const url=el("rsongLink").value.trim()||(/^https?:/.test(value)?value:"")
 if(!value&&!url)return label("rmstatus","نام یا لینک آهنگ را وارد کن.")
 const link=url.match(/^https:\/\/(?:open\.spotify\.com\/(?:intl-\w+\/)?track\/[A-Za-z0-9]+|spotify\.link\/[A-Za-z0-9]+)(?:\?.*)?$/)
 if(url&&!link)return label("rmstatus","لینک اشتراک آهنگ اسپاتیفای را وارد کن.")
 mark(session.points.length-1,"♫ "+(value&&value!==url?value:"اسپاتیفای"),url.split("?")[0])
 el("rsong").value="";el("rsongLink").value=""
 label("rmstatus","آهنگ در آخرین موقعیت ثبت شد.")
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
el("rexport").onclick=()=>{
 const a=document.createElement("a")
 a.href=URL.createObjectURL(new Blob([JSON.stringify(route())],{type:"application/json"}))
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
  if(changed){closing=false;return}
  postId=session.id;key=draftKey();postName=session.name;activeRevision=revision
  stops=route();dirty=editing=true
  listLocalDrafts();render(0)
  try{localStorage.removeItem(storeKey)}catch{};session=null
  panel.close()
 }else{
  label("rstate","مسیر روی همین دستگاه ماند. فایل را برای ورود به پرسه دانلود کن.")
 }
 closing=false
}
el("rend").onclick=finish
el("rreset").onclick=async()=>{
 if(!confirm("مسیر تازه را شروع کنی؟ ضبط محلی جایگزین می‌شود. ابتدا فایل قبلی را دانلود کن."))return
 if(owner){await backup();if(changed)return}
 localStorage.removeItem(storeKey);session=null;panel.close();show()
}
panel.addEventListener("cancel",e=>{e.preventDefault();el("rclose").click()})
el("rclose").onclick=()=>{
 if(closing)return
 stop();clearOffer()
 if(changed)backup()
 panel.close()
}
el("recordTrip").onclick=show
const callback=new URLSearchParams(location.search)
if(callback.has("record")&&!tg?.initData){
 el("recordTrip").hidden=false;show()
}
})()
