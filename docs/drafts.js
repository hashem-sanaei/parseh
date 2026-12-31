"use strict"
const remoteDrafts=new Map(),pendingDrafts=new Map(),writing=new Map(),saveTimers=new Map()
let draftReady=false,activeRevision=null
function syncState(message){
  if(owner)document.querySelector("#accountState").textContent=message
}
async function draftRequest(data){
  if(window.ParsehEditor)return ParsehEditor.draft(data)
  const r=await fetch(API+"/api/drafts",{
    method:"POST",headers:{...authHeaders(),"Content-Type":"application/json"},
    body:JSON.stringify(data),signal:AbortSignal.timeout(30000)
  })
  if(!r.ok)throw Object.assign(Error("draft"),{status:r.status})
  return r.json()
}
function listLocalDrafts(){
  if(!owner)return
  const select=$("#posts")
  for(const opt of select.querySelectorAll("optgroup,[data-unsaved]"))opt.remove()
  const group=document.createElement("optgroup")
  group.label="پیش‌نویس‌های خصوصی من"
  const all=new Map([...remoteDrafts,...pendingDrafts])
  for(const d of [...all.values()].sort((a,b)=>b.updated-a.updated)){
    const label=pendingDrafts.has(d.id)?"در انتظار ذخیره":"پیش‌نویس ابری"
    group.append(new Option(label+" · "+d.name+" · "+fa(d.total)+" توقف","parseh:draft:"+d.id))
  }
  if(group.children.length)select.append(group)
  select.value=dirty&&all.has(postId)?key:postId
}
function storePending(d){
  try{
    localStorage.setItem("parseh:sync:"+d.id,JSON.stringify({op:d.op,base:d.base,name:d.name}))
    localStorage.setItem("parseh:draft:"+d.id,JSON.stringify(d.stops))
  }catch{notify("حافظهٔ دستگاه پر است. تا ذخیرهٔ ابری صفحه را نبند.")}
}
function clearPending(d){
  try{
    const meta=JSON.parse(localStorage.getItem("parseh:sync:"+d.id))
    if(meta&&meta.op!==d.op)return
    for(const prefix of ["draft","sync","name"])localStorage.removeItem("parseh:"+prefix+":"+d.id)
  }catch{}
}
function queueDraft(id,name,items){
  const d={id,name,stops:structuredClone(items),total:items.length,updated:Date.now(),base:activeRevision,op:crypto.randomUUID()}
  pendingDrafts.set(id,d)
  storePending(d)
  syncState("در حال ذخیره…")
  clearTimeout(saveTimers.get(id))
  saveTimers.set(id,setTimeout(()=>flushDraft(id).catch(()=>{}),600))
}
function flushDraft(id){
  clearTimeout(saveTimers.get(id))
  if(writing.has(id))return writing.get(id)
  if(!pendingDrafts.has(id))return Promise.resolve()
  const job=writeDraft(id).finally(()=>writing.delete(id))
  writing.set(id,job)
  return job
}
async function writeDraft(id){
  while(pendingDrafts.has(id)){
    const d=pendingDrafts.get(id)
    try{
      const saved=await draftRequest({...d,action:"save"})
      remoteDrafts.set(id,saved)
      if(postId===id&&dirty)activeRevision=saved.revision
      const current=pendingDrafts.get(id)
      if(current===d){
        pendingDrafts.delete(id)
        clearPending(d)
      }else if(current){
        current.base=saved.revision
        storePending(current)
      }
    }catch(e){
      if(e.status===409){
        const current=pendingDrafts.get(id)
        const copy={...current,id:crypto.randomUUID(),name:(current.name.slice(0,49)+" (نسخهٔ دیگر)"),base:null,op:crypto.randomUUID()}
        pendingDrafts.set(copy.id,copy)
        storePending(copy)
        pendingDrafts.delete(id)
        clearPending(current)
        if(postId===id&&dirty){
          postId=copy.id;key=draftKey();postName=copy.name;activeRevision=null
        }
        listLocalDrafts()
        notify("این مسیر جای دیگری تغییر کرده بود. ویرایش تو در نسخه‌ای جدا ذخیره می‌شود.",true)
        await flushDraft(copy.id)
        if(window.ParsehEditor)await ParsehEditor.discardBackup(id,d.op)
        await refreshDrafts()
        return
      }
      syncState(e.status===403?"برای ذخیره دوباره وارد شو":e.status===413?"حجم زیاد؛ عکس کم کن":e.status===400?"اطلاعات را بررسی کن":"ذخیرهٔ ابری معوق")
      listLocalDrafts()
      if(![400,403,413].includes(e.status))saveTimers.set(id,setTimeout(()=>flushDraft(id).catch(()=>{}),15000))
      throw e
    }
  }
  listLocalDrafts()
  if(!pendingDrafts.size)syncState(window.ParsehEditor?ParsehEditor.saved():"ذخیره شد ☁")
}
function finishDraft(id){
  remoteDrafts.delete(id)
  activeRevision=null
  syncState("منتشر شد")
}
async function refreshDrafts(){
  const rows=await draftRequest({action:"list"})
  remoteDrafts.clear()
  for(const row of rows)remoteDrafts.set(row.id,row)
  listLocalDrafts()
  draftReady=true
}
async function loadDrafts(){
  let latest={}
  try{latest=JSON.parse(localStorage.getItem("parseh:new"))||{}}catch{}
  let keys=[]
  try{keys=Object.keys(localStorage)}catch{}
  for(const k of keys){
    if(!/^parseh:draft:(tehran|[a-f0-9-]{36})$/.test(k))continue
    const id=k.slice("parseh:draft:".length)
    try{
      const items=parse(localStorage.getItem(k))
      const meta=JSON.parse(localStorage.getItem("parseh:sync:"+id))||{}
      const name=meta.name||localStorage.getItem("parseh:name:"+id)||(latest.id===id&&latest.name)||Array.from($("#posts").options).find(o=>o.value===id)?.text||items[0].title||"مسیر"
      const d={id,name:name.slice(0,65),stops:items,total:items.length,updated:Date.now(),base:meta.base||null,op:meta.op||crypto.randomUUID()}
      pendingDrafts.set(id,d)
      if(!meta.op)storePending(d)
    }catch{notify("یک پیش‌نویس محلی خوانده نشد. نسخهٔ دستگاه حفظ شد.")}
  }
  listLocalDrafts()
  try{await refreshDrafts()}catch{syncState("فهرست ابری در دسترس نیست")}
  for(const id of pendingDrafts.keys())flushDraft(id).catch(()=>{})
}
function installDraftSelector(){
  $("#posts").onchange=async e=>{
    const selected=e.target.value
    if(!selected.startsWith("parseh:draft:")){
      if(owner&&pendingDrafts.has(postId)){
        try{await flushDraft(postId)}catch{listLocalDrafts();return}
      }
      location.search="?post="+encodeURIComponent(selected)
      return
    }
    if(!owner)return
    const id=selected.slice("parseh:draft:".length)
    $("main").inert=$("header").inert=true
    try{
      const d=pendingDrafts.get(id)||await draftRequest({action:"get",id})
      const items=parse(JSON.stringify(d.stops))
      key=selected;postId=id;postName=d.name
      activeRevision=d.revision||d.base||null
      dirty=editing=true
      stops=items
      render(0)
      syncState(d.revision?"پیش‌نویس ابری":"ذخیرهٔ ابری معوق")
    }catch{listLocalDrafts();notify("باز کردن پیش‌نویس ممکن نشد.")}
    finally{$("main").inert=$("header").inert=false}
  }
}
function flushPending(){
  for(const id of pendingDrafts.keys())flushDraft(id).catch(()=>{})
}
window.addEventListener("online",flushPending)
window.addEventListener("pagehide",flushPending)
document.addEventListener("visibilitychange",()=>{
  if(document.hidden)flushPending()
  else if(owner&&draftReady&&!pendingDrafts.size)refreshDrafts().catch(()=>{})
})
