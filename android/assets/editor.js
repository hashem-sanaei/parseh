"use strict"
window.ParsehEditor=(()=>{
 let port,seq=0,mode,closing=false,placing=false
 const requests=new Map()
 function call(action,data={}){
  return new Promise((resolve,reject)=>{
   const id=++seq
   requests.set(id,{resolve,reject})
   port.postMessage(JSON.stringify({seq:id,action,data}))
  })
 }
 const saved=()=>mode.manager?"ذخیره شد · خصوصی در حساب پرسه":"ذخیره شد · خصوصی روی گوشی"
 async function draft(data){
  if(data.action==="list")return [...remoteDrafts.values()]
  if(data.action!=="save")throw Error("Unavailable")
  const value=await call("save",data)
  if(value.error)throw Object.assign(Error("Save"),{status:value.error})
  return value
 }
 async function publish(data){
  const value=await call("publish",data)
  return {ok:!value.error,status:value.error||200,json:()=>value}
 }
 function posterData(){
  return new Promise((resolve,reject)=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result);reader.onerror=reject
   reader.readAsDataURL(imageFile)
  })
 }
 async function output(action){
  if(!imageFile)return
  try{
   const image=await posterData()
   const text=titleText()+(draftMode?"":" "+postLink())
   if((await call(action,{image,text})).error)throw Error()
  }catch{statusText.textContent="ارسال تصویر انجام نشد. اندازهٔ کوچک‌تر را امتحان کن."}
 }
 function showPoster(){
  openShare(editing&&mode.manager)
  $("#panelTitle").textContent="پوستر و اشتراک"
  if(draftMode)$("#posterInfo").textContent=mode.manager?
   "ارسال عکس، سفر را منتشر نمی‌کند. با انتشار عمومی، لینک و کد اسکن روی پوستر فعال می‌شوند.":
   "این عکس لینک عمومی ندارد. برای انتشار سفر، مجوز مدیریت گوشی لازم است."
 }
 async function leave(){
  if(closing)return
  closing=true
  document.body.inert=true
  try{
   if(pendingDrafts.has(postId)||writing.has(postId))await flushDraft(postId)
  }catch{
   document.body.inert=false
   if(!confirm("ذخیره تأیید نشد. قبل از خروج می‌توانی از بخش داده‌ها فایل مسیر بگیری. خارج می‌شوی؟")){closing=false;return}
  }
  call("close")
 }
 function back(){
  const d=document.querySelector("dialog[open]")
  if(d){if(!d.inert)d.close();return true}
  if(drawing){if(confirm("تغییرات ثبت‌نشدهٔ این بخش کنار گذاشته شود؟"))endPath(false);return true}
  leave();return true
 }
 function attach(){
  const exit=document.createElement("button")
  exit.id="returnTrips";exit.setAttribute("aria-label","بازگشت به سفرها");exit.innerHTML=icon("arrow-right")
  $("header").prepend(exit);exit.onclick=back
  $("#sendTelegram").hidden=true
  $("#sendLink").onclick=()=>call("link",{text:postName+"\n"+postLink()})
  $("#copyLink").onclick=()=>call("copy",{text:postLink()})
  $("#copy").onclick=()=>call("copy",{text:$("#json").value})
  $("#download").onclick=()=>call("json",{text:$("#json").value})
  $("#sendPoster").onclick=()=>output("send")
  $("#savePoster").onclick=()=>output("jpeg")
  $("#savePoster").textContent="ذخیرهٔ عکس"
  $("#publish").textContent="پوستر"
  $("#publish").onclick=$("#sharePost").onclick=showPoster
  $("#edit").onclick=()=>{
   editing=!editing
   if(!editing)flushDraft(postId).catch(()=>{})
   render()
  }
  $("#editName").onclick=()=>{
   const next=prompt("نام سفر",postName)?.trim()
   if(next&&next!==postName){postName=next.slice(0,65);$("#editName").textContent=postName;save()}
  }
  $("#editName").setAttribute("role","button")
  $("#editName").setAttribute("tabindex","0")
  $("#editName").onkeydown=e=>{if(e.key==="Enter")$("#editName").click()}
  $("#editName").setAttribute("aria-label","ویرایش نام سفر")
 }
 function firstPoint(){
  placing=true;document.body.classList.add("placing")
  map.setView([35.716,51.41],14)
  $("#atlas").insertAdjacentHTML("beforeend",'<div id="firstPin" aria-hidden="true">'+icon("map-pin")+'</div><div id="firstPoint"><b>مسیر از کجا شروع شد؟</b><small>نقشه را جابه‌جا کن یا روی محل شروع بزن.</small><button class="solid" id="setFirst">ثبت نقطهٔ شروع</button></div>')
  lucide.createIcons()
  const move=e=>map.panTo(e.latlng,{animate:false})
  map.on("click",move)
  $("#setFirst").onclick=()=>{
   const p=map.getCenter().wrap()
   map.off("click",move)
   $("#firstPin").remove();$("#firstPoint").remove()
   placing=false;document.body.classList.remove("placing")
   stops=[{lat:p.lat,lng:p.lng,mode:"walk",time:"",title:"شروع",notes:"",photos:[],path:[],spots:[],cost:null}]
   editing=true;commit(0)
   map.invalidateSize()
   notify("برای افزودن توقف بعدی روی نقشه بزن.")
  }
 }
 async function startNative(){
  mode=await call("init")
  if(!mode.id)throw Error("Missing trip")
  postId=mode.id;postName=mode.name;key=draftKey()
  owner=mode.editable;editing=owner&&!mode.fresh;dirty=!mode.visible
  publicPost=mode.visible?{id:postId,name:postName}:null
  activeRevision=mode.revision||null
  if(activeRevision)remoteDrafts.set(postId,{revision:activeRevision,id:postId,name:postName})
  document.title=postName+" | پرسه"
  $("#posts").replaceChildren(new Option(postName,postId))
  $("#editName").textContent=postName
  attach()
  new ResizeObserver(()=>{map.invalidateSize({pan:true,animate:false});measure()}).observe(journal)
  if(mode.fresh)firstPoint()
  else{
   stops=parse(JSON.stringify(mode.stops))
   render(0,true)
   syncState(mode.visible?"تغییرات به‌صورت پیش‌نویس خصوصی ذخیره می‌شوند":saved())
   if(mode.retry||mode.copy)save()
   if(mode.posterOnly)showPoster()
  }
  document.fonts.ready.then(measure)
 }
 window.addEventListener("message",e=>{
  if(port||e.data!=="start"||!e.ports[0])return
  port=e.ports[0]
  port.onmessage=ev=>{
   const [id,result]=JSON.parse(ev.data)
   requests.get(id)?.resolve(result);requests.delete(id)
  }
  startNative().catch(()=>{
   document.body.replaceChildren()
   const button=document.createElement("button")
   button.textContent="سفر باز نشد · بازگشت به سفرها"
   button.onclick=()=>call("close");document.body.append(button)
  })
 })
 return {back,saved,draft,publish,discardBackup:(id,op)=>call("discardBackup",{id,op})}
})()
