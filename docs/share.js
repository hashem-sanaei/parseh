"use strict"
const panel=$("#sharePanel"),preview=$("#posterPreview"),cover=$("#posterCover"),size=$("#posterSize"),heading=$("#posterTitle"),statusText=$("#shareStatus")
let choices=[],draftMode=false,publishing=false,imageFile=null,renderNumber=0
const postLink=()=>PUBLIC_URL+"/?post="+encodeURIComponent(postId)
const titleText=()=>heading.value.trim()||postName
function drawCode(ctx,url,x,y){
 const code=qrcode(0,"M")
 code.addData(url);code.make()
 const n=code.getModuleCount(),unit=Math.floor(220/(n+8)),side=(n+8)*unit
 ctx.fillStyle="white";ctx.fillRect(x,y,side,side)
 ctx.fillStyle="#103c36"
 for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(code.isDark(r,c))ctx.fillRect(x+(c+4)*unit,y+(r+4)*unit,unit,unit)
}
async function makePoster(publicVersion=false){
 const qr=!draftMode||publicVersion||publishing&&!window.ParsehEditor
 const generation=++renderNumber
 imageFile=null
 for(const b of [$("#savePoster"),$("#sendPoster"),$("#publishNow")])b.disabled=true
 statusText.textContent="در حال آماده‌سازی پوستر…"
 const c=document.createElement("canvas"),W=c.width=1080,H=c.height=Number(size.value),g=c.getContext("2d")
 const photo=choices[Number(cover.value)]?.url
 let img=null,warn=""
 await document.fonts.load('900 72px Vazir','پرسه')
 if(photo){
 try{
 img=new Image()
 img.crossOrigin='anonymous'
 img.src=photo
 await Promise.race([img.decode(),new Promise((_,reject)=>setTimeout(reject,7000))])
 }catch{img=null;warn='این عکس برای خروجی در دسترس نیست. عکس دیگری انتخاب کن یا از طرح مسیر استفاده کن.'}
 }
 if(generation!==renderNumber)return
 const cream="#fff7e6",ink="#133e38",rust="#b04227"
 const base=H-520
 function textLine(t,x,y,px,weight,color,width,align='right'){
  g.direction='rtl';g.textAlign=align;g.fillStyle=color
  g.font=weight+' '+px+'px Vazir, Tahoma, sans-serif'
  g.fillText(t,x,y,width)
 }
 g.fillStyle=cream;g.fillRect(0,0,W,H)
 g.fillStyle=ink;g.fillRect(0,0,W,base)
 if(img){
 const iw=img.naturalWidth,ih=img.naturalHeight,scale=Math.max(W/iw,base/ih)
 g.drawImage(img,(W-iw*scale)/2,(base-ih*scale)/2,iw*scale,ih*scale)
 }
 const shade=g.createLinearGradient(0,0,0,base)
 shade.addColorStop(0,'rgba(5,25,24,.56)');shade.addColorStop(.36,'rgba(5,25,24,0)');shade.addColorStop(1,'rgba(5,25,24,.28)')
 g.fillStyle=shade;g.fillRect(0,0,W,base)
 textLine("پرسه",1006,94,61,900,cream,260)
 textLine("P A R S E H",66,86,29,700,cream,300,"left")
 const pts=[],pins=[]
 for(const s of stops){
  for(const p of s.path||[])pts.push(map.project(p,17))
  pins.push(pts.length);pts.push(map.project(s,17))
 }
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
 for(const p of pts){left=Math.min(left,p.x);right=Math.max(right,p.x);top=Math.min(top,p.y);bottom=Math.max(bottom,p.y)}
 function trace(x,y,w,h){
 const ratio=Math.min(w/Math.max(1,right-left),h/Math.max(1,bottom-top))
 const xy=p=>[x+w/2+(p.x-(left+right)/2)*ratio,y+h/2+(p.y-(bottom+top)/2)*ratio]
 g.lineCap=g.lineJoin='round';g.beginPath()
 pts.forEach((p,i)=>i?g.lineTo(...xy(p)):g.moveTo(...xy(p)))
 g.strokeStyle=cream;g.lineWidth=19;g.stroke();g.strokeStyle=rust;g.lineWidth=10;g.stroke()
 for(const n of pins){g.beginPath();g.arc(...xy(pts[n]),13,0,Math.PI*2);g.fillStyle=cream;g.fill();g.strokeStyle=ink;g.lineWidth=6;g.stroke()}
 }
 if(!img){
 g.fillStyle='#246054'
 for(let x=24;x<W;x+=44)for(let y=135;y<base;y+=44)g.fillRect(x,y,3,3)
 trace(125,164,830,base-240)
 }
 g.fillStyle=cream;g.fillRect(0,base,W,H-base)
 g.fillStyle=rust;g.fillRect(915,base+41,95,9)
 textLine(titleText(),1010,base+154,83,900,ink,946)
 const count=stops.reduce((sum,s)=>sum+(s.spots?.length||0),0)
 textLine(fa(stops.length)+' توقف'+(count?'   •   '+fa(count)+' نقطهٔ دیدنی':''),1010,base+226,40,650,rust,940)
 g.fillStyle='#dfd8c9';g.fillRect(66,base+260,948,3)
 if(qr)drawCode(g,postLink(),64,base+280)
 if(img)trace(308,base+315,206,140)
 textLine(stops[0].title,1010,base+345,40,750,ink,img?430:660)
 textLine('تا '+stops.at(-1).title,1010,base+401,35,500,ink,img?430:660)
 textLine(!qr?'خاطره‌ای از پرسه':'برای دیدن مسیر، کد را اسکن کن',1010,base+475,30,600,rust,540)
 const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.92))
 if(generation!==renderNumber)return
 if(!blob)throw Error()
 imageFile=new File([blob],"parseh-"+postId+".jpg",{type:blob.type})
 if(preview.src.startsWith('blob:'))URL.revokeObjectURL(preview.src)
 preview.src=URL.createObjectURL(blob)
 statusText.textContent=warn
 for(const b of [$("#savePoster"),$("#sendPoster"),$("#publishNow")])b.disabled=false
}
function refreshPoster(){makePoster().catch(()=>{statusText.textContent="ساخت پوستر ممکن نشد. طرح مسیر را انتخاب کن."})}
function openShare(publish){
 if(!postId)return notify("اتصال به سرور برقرار نیست.")
 publishing=publish
 draftMode=dirty||publicPost?.id!==postId
 $("#panelTitle").textContent=publish?'پیش‌نمایش انتشار':'اشتراک‌گذاری و پوستر'
 heading.value=postName
 $("#titleField").hidden=!publish
 $("#publishNow").hidden=!publish
 $("#linkActions").hidden=draftMode||publish
 $("#posterInfo").textContent=publish?'با انتشار، عکس‌ها، مسیر و پوستر برای همه قابل مشاهده می‌شوند.':draftMode?'این پوستر پیش‌نویس است. ابتدا پست را منتشر کن تا لینک و کد به همین نسخه برسند.':'لینک و کد روی پوستر همین مسیر را باز می‌کنند.'
 $("#publicLink").value=postLink()
 choices=[]
 for(const stop of stops)for(const item of [stop,...(stop.spots||[])])item.photos.forEach((url,i)=>choices.push({url,name:item.title+' · '+fa(i+1)}))
 choices.push({url:null,name:"فقط طرح مسیر"})
 cover.replaceChildren(...choices.map((v,i)=>new Option(v.name,i)))
 cover.value=String(Math.min(publicPost?.cover??0,choices.length-1))
 size.value=String(publicPost?.height||1350)
 panel.showModal();refreshPoster()
}
$("#sharePost").onclick=()=>openShare(false)
$("#publish").onclick=()=>{if(owner&&editing)openShare(true)}
$("#dismissShare").onclick=()=>panel.close()
cover.onchange=size.onchange=heading.oninput=refreshPoster
$("#copyLink").onclick=async()=>{
 try{await navigator.clipboard.writeText(postLink());statusText.textContent="لینک کپی شد."}
 catch{$("#publicLink").select();statusText.textContent=document.execCommand("copy")?"لینک کپی شد.":"لینک را کپی کن."}
}
$("#sendTelegram").onclick=()=>{
 const url="https://t.me/share/url?"+new URLSearchParams({url:postLink(),text:postName})
 const tg=window.Telegram?.WebApp
 if(tg?.initData&&tg.openTelegramLink)tg.openTelegramLink(url)
 else window.open(url,"_blank","noopener")
}
$("#sendLink").onclick=async()=>{
 if(!navigator.share)return $("#copyLink").click()
 try{await navigator.share({title:postName,text:postName,url:postLink()})}catch(e){if(e.name!=="AbortError")$("#copyLink").click()}
}
$("#savePoster").onclick=()=>{
 if(!imageFile)return
 const a=document.createElement("a");a.href=preview.src;a.download=imageFile.name;a.click()
 statusText.textContent='اگر دانلود شروع نشد، انگشتت را روی عکس نگه دار و ذخیره کن.'
}
$("#sendPoster").onclick=async()=>{
 if(!imageFile)return
 if(!navigator.canShare?.({files:[imageFile]}))return $("#savePoster").click()
 try{await navigator.share({files:[imageFile],title:titleText(),text:draftMode?titleText():titleText()+" "+postLink()})}
 catch(e){if(e.name!=="AbortError")$("#savePoster").click()}
}
$("#publishNow").onclick=async()=>{
 if(!owner||!editing||!publishing||!imageFile)return
 const name=heading.value.trim()
 if(!name)return statusText.textContent="عنوان پست را وارد کن."
 if(!confirm("این پست و پوستر برای همه منتشر شوند؟"))return
 if(window.ParsehEditor&&!dirty)save()
 panel.inert=true;statusText.textContent="در حال انتشار…"
 try{
 await flushDraft(postId)
 if(window.ParsehEditor)await makePoster(true)
 const poster=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(imageFile)})
 const body={id:postId,draftRevision:remoteDrafts.get(postId)?.revision,name,stops,poster,height:Number(size.value),cover:Number(cover.value)}
 const res=window.ParsehEditor?await ParsehEditor.publish(body):await fetch(API+"/api/publish",{method:"POST",headers:{...authHeaders(),"Content-Type":"application/json"},body:JSON.stringify(body)})
 if(res.status===409)return statusText.textContent="نسخهٔ سفر تغییر کرده است. دوباره از سفرها بازش کن."
 if(res.status===403)return statusText.textContent=window.ParsehEditor?"مجوز مدیریت گوشی را بررسی کن.":"برنامه را دوباره از تلگرام باز کن."
 if(res.status===413)return statusText.textContent="حجم پست زیاد است. تعداد یا حجم عکس‌ها را کم کن."
 if(!res.ok||!(await res.json()).ok)throw Error()
 publicPost={id:postId,name,height:Number(size.value),cover:Number(cover.value)}
 postName=name;dirty=false;editing=false
 finishDraft(postId)
 if(!window.ParsehEditor)history.replaceState(null,"","?post="+postId)
 document.title=name+" | پرسه"
 const select=$("#posts")
 let option=Array.from(select.options).find(o=>o.value===postId)
 if(!option){option=new Option(name,postId);select.insertBefore(option,select.firstChild)}
 delete option.dataset.unsaved
 option.text=name
 select.value=postId
 listLocalDrafts()
 render(index)
 publishing=draftMode=false
 $("#titleField").hidden=$("#publishNow").hidden=true
 $("#linkActions").hidden=false
 $("#posterInfo").textContent="پست منتشر شد. حالا می‌توانی لینک یا پوستر را بفرستی."
 $("#panelTitle").textContent="اشتراک‌گذاری"
 statusText.textContent=""
 }catch{statusText.textContent="انتشار انجام نشد. اتصال و اطلاعات پست را بررسی کن."}
 finally{panel.inert=false;if(window.ParsehEditor&&draftMode)refreshPoster()}
}
let people=[],filterKind="all",shown=[]
function displayPeople(){
 const query=$("#searchPeople").value.toLowerCase().trim().replace(/^@/,'')
 const stamp=t=>t?new Date(t*1000).toLocaleString("fa-IR",{dateStyle:"short",timeStyle:"short"}):"—"
 shown=people.filter(p=>(filterKind==="all"||p[filterKind])&&[p.name,p.username,p.id].join(' ').toLowerCase().includes(query))
 for(const b of $$("[data-filter]")){
  const kind=b.dataset.filter
  b.setAttribute("aria-pressed",String(kind===filterKind))
  b.textContent=({all:"همه",started:"استارت",visited:"مینی‌اپ"})[kind]+" · "+fa(people.filter(p=>kind==="all"||p[kind]).length)
 }
 $("#peopleList").innerHTML=shown.map(p=>'<section><b>'+esc(p.name)+'</b> <bdi>'+esc(p.username?'@'+p.username:'')+'</bdi><br><small>شناسه '+esc(p.id)+'<br>آخرین استارت · '+stamp(p.started)+'<br>آخرین ورود به مینی‌اپ · '+stamp(p.visited)+'</small></section>').join('')||'موردی برای نمایش نیست.'
 $("#csv").disabled=!shown.length
}
$("#dismissPeople").onclick=()=>$("#audiencePanel").close()
$("#searchPeople").oninput=displayPeople
for(const b of $$("[data-filter]"))b.onclick=()=>{filterKind=b.dataset.filter;displayPeople()}
$("#people").onclick=async()=>{
 if(!owner)return
 $("#audiencePanel").showModal();$("#connection").textContent="در حال دریافت…"
 $("#searchPeople").value="";filterKind="all";people=[];displayPeople()
 try{
 const response=await fetch(API+"/api/people",{method:"POST",headers:authHeaders()})
 if(!response.ok)throw Error()
 const data=await response.json()
 people=data.people
 $("#connection").textContent=(data.connected?"ثبت استارت فعال است.":"ثبت استارت هنوز متصل نیست.")+" فقط ورودهای تأییدشدهٔ تلگرام از زمان راه‌اندازی ثبت می‌شوند."
 displayPeople()
 }catch{$("#connection").textContent="فهرست در دسترس نیست. از داخل تلگرام دوباره وارد شو."}
}
$("#csv").onclick=()=>{
 const rows=[["شناسه","نام","نام کاربری","آخرین استارت UTC","آخرین ورود UTC"],...shown.map(p=>[p.id,p.name,p.username,...[p.started,p.visited].map(t=>t?new Date(t*1000).toISOString():"")])]
 const text=rows.map(row=>row.map(v=>'"'+String(v).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"').join(",")).join("\r\n")
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(["\ufeff"+text],{type:'text/csv;charset=utf-8'}));a.download='parseh-people.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
;(()=>{
 const dialog=$("#phonePanel"),state=$("#phoneState"),field=$("#phoneKey")
 let timer
 async function device(action){
  if(!owner)return
  state.textContent="در حال بررسی…"
  try{
   const response=await fetch(API+"/api/device",{method:"POST",headers:{...authHeaders(),"Content-Type":"application/json"},body:JSON.stringify({action})})
   if(!response.ok)throw Error()
   const result=await response.json()
   if(!dialog.open)return
   $("#phoneManage").hidden=!result.connected
   $("#phoneManage").textContent=result.manager?"قطع مدیریت سفرها":"فعال کردن مدیریت سفرها"
   $("#phoneManage").onclick=()=>{
    if(result.manager)device("disable")
    else if(confirm("گوشی متصل اجازهٔ ساخت، ویرایش، انتشار و حذف سفرها را داشته باشد؟"))device("enable")
   }
   field.value=result.code||""
   $("#phoneCopy").hidden=!result.code
   state.textContent=result.code?"کد یک‌بارمصرف آماده است.":result.connected?"گوشی متصل است.":"گوشی متصل نیست."
   clearTimeout(timer)
   if(result.code)timer=setTimeout(()=>{field.value="";$("#phoneCopy").hidden=true;device("status")},300000)
  }catch{state.textContent="ارتباط برقرار نشد. دوباره از تلگرام وارد شو."}
 }
 $("#phoneOpen").onclick=()=>{if(owner){dialog.showModal();device("status")}}
 $("#phoneIssue").onclick=()=>device("issue")
 $("#phoneRevoke").onclick=()=>{if(confirm("ارسال از گوشی متوقف شود؟ پیش‌نویس‌های قبلی باقی می‌مانند."))device("revoke")}
 $("#phoneClose").onclick=()=>dialog.close()
 dialog.onclose=()=>{clearTimeout(timer);field.value="";$("#phoneCopy").hidden=true}
 $("#copyPhone").onclick=async()=>{
  field.select()
  try{await navigator.clipboard.writeText(field.value);state.textContent="کد کپی شد."}
  catch{state.textContent=document.execCommand("copy")?"کپی شد.":"کد را انتخاب و کپی کن."}
 }
})()
;(()=>{
 const dialog=$("#library"),list=$("#allTrips")
 async function request(data){
  const response=await fetch(API+"/api/trips",{method:"POST",headers:{...authHeaders(),"Content-Type":"application/json"},body:JSON.stringify(data)})
  if(!response.ok)throw Error()
  return response.json()
 }
 async function open(){
  if(!owner)return
  if(!dialog.open)dialog.showModal()
  $("#newManual").hidden=false
  $("#filters").hidden=true
  list.textContent="در حال دریافت…"
  try{
   const {items}=await request({action:"list"})
   list.textContent=items.length?"":"هنوز سفری نداری."
   const filters=$("#filters")
   filters.replaceChildren()
   filters.hidden=!items.length
   for(const [key,name] of [["all","همه"],["private","خصوصی"],["public","عمومی"]]){
    const b=document.createElement("button")
    b.textContent=name;b.setAttribute("aria-pressed",String(key==="all"))
    b.onclick=()=>{
     for(const el of filters.children)el.setAttribute("aria-pressed",String(b===el))
     for(const el of list.children)el.hidden=key!=="all"&&key!==el.dataset.kind
     $("#emptyFilter").hidden=Array.from(list.children).some(x=>!x.hidden)
    }
    filters.append(b)
   }
   $("#emptyFilter").hidden=true
   for(const item of items){
    const box=document.createElement("section")
    box.dataset.kind=item.visible?"public":"private"
    const menu=document.createElement("details")
    menu.innerHTML='<summary aria-label="مدیریت سفر">•••</summary>'
    function add(text,action){
     const b=document.createElement("button")
     if(action==="view"){
      b.className="tripOpen"
      const title=document.createElement("b"),meta=document.createElement("small")
      title.textContent=item.name
      meta.textContent=(item.visible?"عمومی":"خصوصی")+(item.updated?" · "+new Date(item.updated).toLocaleDateString("fa-IR"):"")
      b.append(title,meta);box.append(b,menu)
     }else{
      b.textContent=text
      if(action==="delete")b.className="danger"
      menu.append(b)
     }
     b.onclick=async()=>{
      if(editing||pendingDrafts.size)return alert("ابتدا ویرایش و ذخیرهٔ مسیر را تمام کن.")
      if($("#recorder").open&&$("#recorder").dataset.track===item.id)return alert("این ضبط در مکث است. ابتدا پایان ضبط را بزن.")
      if(action==="view"){
       if(item.visible)location.search="?post="+item.id
       else{
        try{await refreshDrafts()}catch{return alert("دریافت پیش‌نویس ممکن نشد.")}
        dialog.close();$("#recorder").close()
        $("#posts").value="parseh:draft:"+item.id
        $("#posts").dispatchEvent(new Event("change"))
       }
       return
      }
      const warning=action==="delete"?"این سفر و پیش‌نویس آن از سرور حذف شوند؟ نسخهٔ روی گوشی جداست.":action==="public"?"مسیر، عکس‌ها و محل آهنگ‌ها برای همه منتشر شوند؟":"لینک عمومی از دسترس خارج شود؟ نسخه‌های قبلاً دانلودشده باقی می‌مانند."
      if(!confirm(item.name+"\n"+warning))return
      dialog.inert=true
      try{await request({...item,action,confirm:true});location.search="?refresh="+Date.now()}
      catch{alert("تغییر انجام نشد. فهرست را تازه کن.")}
      finally{dialog.inert=false}
     }
    }
    add("مشاهده","view");add(item.visible?"خصوصی کن":"عمومی کن",item.visible?"private":"public");add("حذف","delete")
    list.append(box)
   }
  }catch{list.textContent="دریافت سفرها ممکن نشد. دوباره وارد تلگرام شو."}
 }
 const empty=document.createElement("p");empty.id="emptyFilter";empty.textContent="هنوز سفری در این بخش نداری.";empty.hidden=true
 list.after(empty)
 $("#newManual").onclick=()=>{
  if(editing||pendingDrafts.size)return alert("ابتدا ذخیره را کامل کن.")
  $("#create").click()
  if(editing){dialog.close();$("#recorder").close()}
 }
 $("#libraryOpen").onclick=open
 $("#closeTrips").onclick=()=>dialog.close()
})()
