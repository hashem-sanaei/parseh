const randomKey=()=>crypto.randomUUID().replaceAll("-","")
async function digest(value){
 const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("")
}
const assets = {}; // injected by bundle.py
const publicKey =
  "e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d";
async function verified(raw,bot) {
  try {
    if (!raw || raw.length > 16384) return false;
    const data = new URLSearchParams(raw);
    if (new Set(data.keys()).size !== [...data.keys()].length) return false;
    const age = Date.now() / 1000 - Number(data.get("auth_date"));
    if (!Number.isFinite(age) || age < -30 || age > 3600) return false;
    const user=JSON.parse(data.get("user"))
    if(!Number.isSafeInteger(user?.id)||user.id<=0)return false
    const signature = data
      .get("signature")
      .replaceAll("-", "+")
      .replaceAll("_", "/");
    data.delete("hash");
    data.delete("signature");
    data.sort();
    const message =
      bot +
      ":WebAppData\n" +
      Array.from(data, ([key, value]) => key + "=" + value).join("\n");
    const key = await crypto.subtle.importKey(
      "raw",
      Uint8Array.from(publicKey.match(/../g), (h) => parseInt(h, 16)),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    const verified=await crypto.subtle.verify(
      "Ed25519",
      key,
      Uint8Array.from(atob(signature), (c) => c.charCodeAt(0)),
      new TextEncoder().encode(message),
    );
    return verified ? {user,time:Number(data.get('auth_date'))} : false
  } catch {
    return false;
  }
}
const headers = {
  "Access-Control-Allow-Origin": "https://hashem-sanaei.github.io",
  "Access-Control-Allow-Headers": "Content-Type, X-Telegram-Init-Data",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const json = (value, status = 200) => Response.json(value, { status, headers });
const valid = (id) => id === "tehran" || /^[a-f0-9-]{36}$/.test(id);
function photosOK(photos) {
  return photos.every(
    (u) =>
      typeof u === "string" &&
      /^(https?:\/\/[^\s]+|art\/[1-6]\.svg|data:image\/(jpeg|webp|png);base64,[a-zA-Z0-9+/=]+)$/.test(
        u,
      ),
  );
}
function okay(s) {
  return (
    s &&
    (!s.path ||
      (Array.isArray(s.path) &&
        s.path.every(
          (pt) =>
            Array.isArray(pt) &&
            pt.length === 2 &&
            pt.every(Number.isFinite) &&
            Math.abs(pt[0]) <= 85 &&
            Math.abs(pt[1]) <= 180,
        ))) &&
    typeof s.title === "string" &&
    s.title.trim() &&
    typeof s.notes === "string" &&
    typeof s.time === "string" &&
    ["metro", "walk", "snapp", "bus"].includes(s.mode) &&
    Number.isFinite(s.lat) &&
    Math.abs(s.lat) <= 85 &&
    Number.isFinite(s.lng) &&
    Math.abs(s.lng) <= 180 &&
    Array.isArray(s.photos) &&
    photosOK(s.photos) &&
    (s.cost == null ||
      (Number.isSafeInteger(s.cost) &&
        s.cost >= 0 &&
        s.cost <= 999999999999999)) &&
    (s.spots === undefined ||
      (Array.isArray(s.spots) &&
        s.spots.length <= 50000 &&
        s.spots.every(
          (p) =>
            p &&
            Number.isFinite(p.lat) &&
            Math.abs(p.lat) <= 85 &&
            Number.isFinite(p.lng) &&
            Math.abs(p.lng) <= 180 &&
            typeof p.title === "string" &&
            p.title.trim() &&
            p.title.length <= 100 &&
            typeof p.notes === "string" &&
            Array.isArray(p.photos) &&
            p.photos.length <= 1 &&
            photosOK(p.photos),
        )))
  );
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url),
      path = url.pathname;
      const audience=(payload)=>env.AUDIENCE.get(env.AUDIENCE.idFromName("people")).fetch("https://internal/events",{method:"POST",body:JSON.stringify(payload)})
    const catalog=async()=>{
      const entries=(await env.POSTS.get("index","json"))||[]
      if(!env.AUDIENCE)return entries
      const edits=await (await audience({type:"library",action:"catalog"})).json()
      return [...edits.filter(e=>!e.hidden),...entries.filter(e=>!edits.some(x=>x.id===e.id))].sort((a,b)=>b.date-a.date)
    }
    const readPublic=async entry=>{
      if(!entry)return null
      if(entry.snapshot){
        const response=await audience({type:"draft",action:"get",id:"pub:"+entry.id})
        if(!response.ok)return null
        return (await response.json()).stops
      }
      return env.POSTS.get("posts/"+entry.id,"json")
    }
    const manage=async()=>{
      const body=await req.json().catch(()=>null)
      if(!body)return json({},400)
      const {action,id,revision,date}=body
      const posts=await catalog()
      const drafts=await (await audience({type:"draft",action:"list"})).json()
      if(action==="list"){
        const items=posts.map(p=>({id:p.id,name:p.name,date:p.date,visible:true,revision:drafts.find(d=>d.id===p.id)?.revision||""}))
        for(const d of drafts)if(!posts.some(p=>p.id===d.id))items.push({id:d.id,name:d.name,date:0,visible:false,revision:d.revision,updated:d.updated})
        return json({items:items.sort((a,b)=>(b.updated||b.date)-(a.updated||a.date))})
      }
      if(typeof id!=="string"||!valid(id))return json({},400)
      const entry=posts.find(p=>p.id===id),draft=drafts.find(d=>d.id===id)
      if(!entry&&!draft)return json({},404)
      if((entry?.date||0)!==date||(draft?.revision||"")!==revision)return json({},409)
      if(action==="view"){
        if(draft&&(!entry||body.draft))return audience({type:"draft",action:"get",id})
        const stops=await readPublic(entry)
        return stops?json({stops}):json({},404)
      }
      if(!["private","public","delete"].includes(action)||body.confirm!==true)return json({},400)
      if(action==="public"&&(!draft||entry))return json({},409)
      if(action==="private"&&!entry)return json({},409)
      let legacy=null
      if(entry&&!entry.snapshot&&action==="private"){
        legacy=await readPublic(entry)
        if(!legacy)return json({},503)
      }
      const result=await audience({type:"library",action,id,revision,date,legacy,name:entry?.name})
      if(result.ok&&entry&&action==="delete"){
        await Promise.allSettled(["posts/","poster/"].map(k=>env.POSTS.delete(k+id)))
      }
      return result
    }
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    if (req.method === "POST") {

      if(path==="/api/phone-link"){
        if(Number(req.headers.get("content-length"))>256)return json({},413)
        const data=await req.json().catch(()=>null)
        if(!/^[a-f0-9]{32}$/.test(data?.code||""))return json({},403)
        const token=randomKey()+randomKey()
        const r=await audience({type:"device",action:"exchange",code:await digest(data.code),hash:await digest(token)})
        return r.ok?json({token}):json({},403)
      }
      if(path==="/api/phone-save"){
        const token=req.headers.get("Authorization")||""
        if(!/^Bearer [a-f0-9]{64}$/.test(token))return json({},403)
        const hash=await digest(token.slice(7))
        if(!(await audience({type:"device",action:"check",hash})).ok)return json({},403)
        if(Number(req.headers.get("content-length"))>12000000)return json({},413)
        const d=await req.json().catch(()=>null)
        if(!d||typeof d.id!=="string"||!valid(d.id)||d.id==="tehran"||typeof d.op!=="string"||!valid(d.op)||d.op==="tehran"||
          typeof d.name!=="string"||!d.name.trim()||d.name.length>65||!Array.isArray(d.stops)||!d.stops.length||d.stops.length>500||
          !d.stops.every(v=>okay(v)&&!v.photos.length&&(v.spots||[]).every(p=>p.photos.every(image=>image.startsWith("data:image/jpeg;base64,")&&image.length<=650000))))return json({},400)
        return audience({type:"device",action:"upload",hash,id:d.id,name:d.name,op:d.op,base:d.base,stops:d.stops})
      }
      if(path==="/api/bot"){
        if(!env.HOOK_SECRET||req.headers.get("X-Telegram-Bot-Api-Secret-Token")!==env.HOOK_SECRET)return json({},403)
        const msg=(await req.json()).message
        if(msg?.chat?.type!=="private"||!msg.from?.id||msg.from.id!==msg.chat.id||msg.from.is_bot)return json({ok:true})
        const web_app={url:"https://parseh-journal.pages.dev/?v=9"}
        const command=msg.text?.trim().toLowerCase()
        if(String(msg.from.id)===env.OWNER_ID&&["/menu","/mymenu"].includes(command)){
          return json({method:"setChatMenuButton",
            ...(command==="/mymenu"?{chat_id:msg.chat.id}:{}),
            menu_button:{type:"web_app",text:"پرسه",web_app}})
        }
        if(/^\/start(?:@\w+)?(?:\s|$)/.test(msg.text||"")&&!msg.from.is_bot){
          const result=await audience({type:"started",user:msg.from,time:msg.date})
          if(!result.ok)return json({},503)
        }
        return json({method:"sendMessage",chat_id:msg.chat.id,
          text:"سلام، به پرسه خوش اومدی 🌿\nاز روی نقشه با من هم‌قدم شو. با هر اسکرول، عکس‌ها و قصه‌های مسیر رو می‌بینی.\n\nبرای شروع روی «باز کردن پرسه» بزن.\n\nبا استارت یا ورود به مینی‌اپ، نام، شناسه، نام کاربری و زمان ورودت برای صاحب پرسه ثبت می‌شه.",
          reply_markup:{inline_keyboard:[[{text:"باز کردن پرسه",web_app}]]}})
      }
      const auth=await verified(req.headers.get("X-Telegram-Init-Data"),env.BOT_ID)
      let manager=false
      if(!auth&&["/api/trips","/api/drafts","/api/publish"].includes(path)&&req.headers.has("Authorization")){
        const token=req.headers.get("Authorization")
        if(!/^Bearer [a-f0-9]{64}$/.test(token))return json({},403)
        const check=await audience({type:"device",action:"manager",hash:await digest(token.slice(7))})
        if(!check.ok)return json({},403)
        manager=true
      }
      if(!auth&&!manager)return json({owner:false},403)
      const isOwner=manager||String(auth.user.id)===env.OWNER_ID
      if(path==="/api/access"){
        if(env.AUDIENCE)await audience({type:"visited",...auth}).catch(()=>null)
        return json({owner:isOwner})
      }
      if(!isOwner)return json({owner:false},403)
      if(path==="/api/trips")return manage()
      if(path==="/api/device"){
        const data=await req.json().catch(()=>null)
        if(data?.action==="issue"){
          const code=randomKey()
          const r=await audience({type:"device",action:"issue",code:await digest(code)})
          return r.ok?json({code}):json({},503)
        }
        if(["revoke","status","enable","disable"].includes(data?.action))return audience({type:"device",action:data.action})
        return json({},400)
      }
      if(path==="/api/drafts"){
        if(Number(req.headers.get("content-length"))>12582912)return json({},413)
        const data=await req.json().catch(()=>null)
        if(!data||!["list","get","save"].includes(data.action))return json({},400)
        if(data.action!=="list"&&!valid(data.id))return json({},400)
        if(data.action==="save"){
          if(!valid(data.op)||data.op==="tehran"||typeof data.name!=="string"||
             !data.name.trim()||data.name.length>65||!Array.isArray(data.stops)||
             !data.stops.length||data.stops.length>500||
             !data.stops.every(s=>s&&typeof s.title==="string"&&okay({...s,title:s.title.trim()||"…"})))return json({},400)
          if(new TextEncoder().encode(JSON.stringify(data)).length>12000000)return json({},413)
        }
        return audience({...data,type:"draft"})
      }
      if(path==="/api/people"){
        const result=await audience({type:"list"})
        return json({people:await result.json(),connected:!!env.HOOK_SECRET})
      }
      if (path !== "/api/publish") return json({}, 404);
      if (Number(req.headers.get("content-length")) > 12582912)
        return json({}, 413);
      const body = await req.json().catch(() => null);
      if (
        !body ||
        !valid(body.id) ||
        typeof body.name !== "string" ||
        !body.name.trim() ||
        body.name.length > 65 ||
        !Array.isArray(body.stops) ||
        !body.stops.length ||
        body.stops.length > 500 ||
        !body.stops.every(okay)
      )
        return json({}, 400);
      if(body.poster!==undefined&& (typeof body.poster!=="string"||body.poster.length>3500000||!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]+$/.test(body.poster)||![1080,1350,1920].includes(body.height)||!Number.isInteger(body.cover)||body.cover<0))return json({},400)
      if(manager){
        const current=await audience({type:"draft",action:"get",id:body.id})
        if(!current.ok||!body.draftRevision||(await current.json()).revision!==body.draftRevision)return json({},409)
      }
      const content = JSON.stringify(body.stops);
      if (new TextEncoder().encode(content).length > 12000000)
        return json({}, 413);
      const posts = (await env.POSTS.get("index", "json")) || [];
      const entry = { id: body.id, name: body.name.trim(), date: Date.now() };
      if(body.poster){
       const raw=Uint8Array.from(atob(body.poster.split(',')[1]),c=>c.charCodeAt(0))
       await env.POSTS.put('poster/'+body.id,raw.buffer)
       entry.cover=body.cover;entry.height=body.height
      }
      await env.POSTS.put("posts/" + body.id, content);
      await env.POSTS.put(
        "index",
        JSON.stringify([entry, ...posts.filter((p) => p.id !== body.id)]),
      );
      if(env.AUDIENCE)await audience({type:"library",action:"web",entry,stops:body.stops})
      if(body.draftRevision&&env.AUDIENCE)
        await audience({type:"draft",action:"published",id:body.id,base:body.draftRevision}).catch(()=>null)
      return json({ ok: true });
    }
    if (!["GET", "HEAD"].includes(req.method)) return json({}, 405);
    if (path === "/api/posts") {
      const posts=await catalog()
      if (!posts.some((p) => p.id === "tehran"))
        posts.push({ id: "tehran", name: "یک روز در تهران", date: 0 });
      return json(posts);
    }
    if (path === "/api/post") {
      const id = url.searchParams.get("id") || "tehran";
      if (!valid(id)) return json({}, 400);
      const entry=(await catalog()).find(p=>p.id===id)
      const item=await readPublic(entry)
      if(item)return json(item)
      if (id !== "tehran") return json({}, 404);
    }
    if(path==='/api/preview.jpg'){
      const id=url.searchParams.get("post")
      if(!valid(id))return json({},400)
      if(!(await catalog()).some(p=>p.id===id&&p.height))return json({},404)
      const raw=await env.POSTS.get('poster/'+id,'arrayBuffer')
      if(!raw)return json({},404)
      return new Response(raw,{headers:{...headers,'Content-Type':'image/jpeg','Cache-Control':'no-store'}})
    }
    // Assets are packaged with the Cloudflare release.
    const file = path === "/" ? "index.html" : path.slice(1);
    if (!/^(?:vendor\/|art\/)?[a-zA-Z0-9_.-]+$/.test(file))
      return json({}, 404);
    const types = {
      apk:"application/vnd.android.package-archive",png:"image/png",jpg:"image/jpeg",html: "text/html",
      css: "text/css",
      svg: "image/svg+xml",
      js: "text/javascript",
      json: "application/json",
      woff2: "font/woff2",
      txt: "text/plain",
    };
    const ext = file.split(".").at(-1);
    if (!Object.hasOwn(types, ext)) return json({}, 404);
    if(!Object.hasOwn(assets,file))return json({},404)
    if(ext==="apk")return new Response(assets[file],{headers:{"Content-Type":types.apk,"Content-Disposition":"attachment; filename="+file,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})
    const result=new Response(assets[file])
    if(file==="index.html"&&url.searchParams.has("post")){
      const id=url.searchParams.get("post")
      if(!valid(id))return json({},404)
      const posts=await catalog()
      const entry=posts.find(item=>item.id===id)||(id==="tehran"?{id,name:"یک روز در تهران",date:0}:null)
      if(!entry)return new Response("این پست پیدا نشد.",{status:404,headers:{"Content-Type":"text/plain;charset=utf-8"}})
      const text=entry.name.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")
      const link="https://parseh-journal.pages.dev"+"/?post="+id
      const pic="https://parseh-journal.pages.dev"+(entry.height?"/api/preview.jpg?post="+id+"&amp;v="+entry.date:"/poster.jpg")
      const tags='<title>'+text+' | پرسه</title><meta property="og:type" content="article"><meta property="og:site_name" content="پرسه"><meta property="og:url" content="'+link+'"><meta property="og:title" content="'+text+'"><meta property="og:description" content="مسیر، عکس‌ها و یادداشت‌ها را روی نقشه ببین."><meta property="og:image" content="'+pic+'"><meta property="og:image:width" content="1080"><meta property="og:image:height" content="'+(entry.height||1350)+'"><meta name="twitter:card" content="summary_large_image">'
      return new Response((await result.text()).replace(/<title>.*?<\/title>/,()=>tags),{headers:{...headers,"Content-Type":"text/html; charset=utf-8"}})
    }
    return new Response(result.body, {
      headers: {
        "Content-Type": types[ext] + "; charset=utf-8",
        "Cache-Control": ext==="html"?"no-store":"public, max-age=120",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  },
};

// One row per Telegram account. Never persist the signed payload or message text.
export class Audience {
 constructor(ctx){
  this.storage=ctx.storage
  this.sql=ctx.storage.sql
  this.sql.exec("CREATE TABLE IF NOT EXISTS catalog(id TEXT PRIMARY KEY,entry TEXT)")
  this.sql.exec("CREATE TABLE IF NOT EXISTS device(k TEXT PRIMARY KEY,v TEXT,t INTEGER)")
  this.sql.exec("CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY,name TEXT,revision TEXT,updated INTEGER,total INTEGER)")
  this.sql.exec("CREATE TABLE IF NOT EXISTS parts(id TEXT,n INTEGER,content BLOB,PRIMARY KEY(id,n))")
  this.sql.exec("CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY, name TEXT, username TEXT, started INTEGER, visited INTEGER)")
 }
 async fetch(req){
  const payload=await req.json()
  if(payload.type==="library"){
    const sql=(q,...args)=>this.sql.exec(q,...args).toArray()
    const {action,id,date,revision,legacy,entry,name}=payload
    if(action==="catalog")return json(sql("SELECT entry FROM catalog").map(x=>JSON.parse(x.entry)))
    const write=e=>sql("INSERT OR REPLACE INTO catalog VALUES(?,?)",e.id,JSON.stringify(e))
    const get=k=>{
      const [row]=sql("SELECT * FROM drafts WHERE id=?",k)
      if(!row)return null
      const decoder=new TextDecoder()
      const text=sql("SELECT content FROM parts WHERE id=? ORDER BY n",k).map(p=>decoder.decode(p.content,{stream:true})).join("")+decoder.decode()
      return {...row,stops:JSON.parse(text)}
    }
    const erase=k=>{sql("DELETE FROM parts WHERE id=?",k);sql("DELETE FROM drafts WHERE id=?",k)}
    return this.storage.transactionSync(()=>{
      if(action==="web"){
        erase("pub:"+entry.id)
        this.writeParts("pub:"+entry.id,entry.name,crypto.randomUUID(),entry.date,payload.stops)
        write({...entry,snapshot:true})
        return json({ok:true})
      }
      const draft=get(id),pub="pub:"+id
      const [row]=sql("SELECT entry FROM catalog WHERE id=?",id)
      if((draft?.revision||"")!==revision||row&&(JSON.parse(row.entry).date||0)!==date)return json({},409)
      if(action==="public"&&draft){
        if(!draft.stops.every(okay))return json({},400)
        erase(pub)
        this.writeParts(pub,draft.name,crypto.randomUUID(),Date.now(),draft.stops)
        write({id,name:draft.name,date:Date.now(),snapshot:true})
        erase(id)
      }else if(action==="private"){
        const content=legacy||get(pub)?.stops
        if(!content)return json({},409)
        this.writeParts(draft?crypto.randomUUID():id,name,crypto.randomUUID(),Date.now(),content)
        erase(pub);write({id,hidden:true})
      }else if(action==="delete"){
        erase(id);erase(pub);write({id,hidden:true});sql("DELETE FROM device WHERE k=?",id)
      }else return json({},400)
      return json({ok:true})
    })
  }
  if(payload.type==="device"){
    const sql=(q,...args)=>this.sql.exec(q,...args).toArray()
    const {action,code,hash}=payload
    const now=Date.now()
    if(action==="issue"){
      sql("INSERT OR REPLACE INTO device VALUES('code',?,?)",code,now)
      return json({ok:true})
    }
    if(action==="revoke"){sql("DELETE FROM device");return json({connected:false})}
    if(action==="exchange"){
      const [pending]=sql("SELECT * FROM device WHERE k='code'")
      if(!pending||pending.v!==code||now-pending.t>300000)return json({},403)
      this.storage.transactionSync(()=>{
        sql("DELETE FROM device")
        sql("INSERT INTO device VALUES('phone',?,?)",hash,now)
      })
      return json({ok:true})
    }
    const [phone]=sql("SELECT * FROM device WHERE k='phone'")
    const manager=!!sql("SELECT 1 FROM device WHERE k='manage'").length
    if(action==="enable"&&phone){sql("INSERT OR REPLACE INTO device VALUES('manage','yes',?)",now);return json({connected:true,manager:true})}
    if(action==="disable"){sql("DELETE FROM device WHERE k='manage'");return json({connected:!!phone,manager:false})}
    if(action==="status")return json({connected:!!phone,updated:phone?.t,manager})
    if(!phone||phone.v!==hash)return json({},403)
    if(action==="manager")return json({},manager?200:403)
    if(action==="check")return json({ok:true})
    if(action==="upload"){
      if(payload.base&&!sql("SELECT 1 FROM device WHERE k=? AND v=?",payload.id,payload.base).length){
        if(sql("SELECT 1 FROM device WHERE k=? AND v=?",payload.id,payload.op).length)return json({revision:payload.op})
        return json({},409)
      }
      const r=this.draft({...payload,action:"save"})
      if(r.ok)sql("INSERT OR REPLACE INTO device VALUES(?,?,?)",payload.id,payload.op,now)
      return r
    }
    return json({},400)
  }
  if(payload.type==="draft")return this.draft(payload)
  const {type,user,time}=payload
  if(type==="list")return json(this.sql.exec("SELECT * FROM people ORDER BY max(coalesce(started,0),coalesce(visited,0)) DESC").toArray())
  if(!['started','visited'].includes(type)||!Number.isSafeInteger(user?.id)||!Number.isSafeInteger(time))return json({},400)
  const name=[user.first_name,user.last_name].filter(Boolean).join(" ").slice(0,200)
  this.sql.exec("INSERT INTO people(id,name,username,"+type+") VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,username=excluded.username,"+type+"=max(coalesce("+type+",0),excluded."+type+")",String(user.id),name,String(user.username||'').slice(0,64),time)
  return json({ok:true})
 }

 draft({action,id,op,base,name,stops}){
  const sql=(query,...args)=>this.sql.exec(query,...args).toArray()
  if(action==="list")return json(sql("SELECT * FROM drafts WHERE id NOT LIKE 'pub:%' ORDER BY updated DESC"))
  const [prior]=sql("SELECT * FROM drafts WHERE id=?",id)
  if(action==="get"){
    if(!prior)return json({},404)
    const decoder=new TextDecoder()
    const content=sql("SELECT content FROM parts WHERE id=? ORDER BY n",id)
      .map(row=>decoder.decode(row.content,{stream:true})).join("")+decoder.decode()
    return json({...prior,stops:JSON.parse(content)})
  }
  if(prior&&prior.revision===op)return json(prior)
  if((prior?.revision??null)!==(base??null))return json({conflict:true},409)
  const updated=Date.now()
  this.storage.transactionSync(()=>{
    sql("DELETE FROM parts WHERE id=?",id)
    if(action==="published"){
      sql("DELETE FROM drafts WHERE id=?",id)
      return
    }
    this.writeParts(id,name,op,updated,stops)
  })
  return json({id,name,revision:op,updated,total:stops?.length})
 }
 writeParts(id,name,op,updated,stops){
    const sql=(q,...args)=>this.sql.exec(q,...args).toArray()
    const bytes=new TextEncoder().encode(JSON.stringify(stops))
    for(let n=0;n<bytes.length;n+=500000)
      sql("INSERT INTO parts VALUES(?,?,?)",id,n,bytes.slice(n,n+500000).buffer)
    sql("INSERT OR REPLACE INTO drafts VALUES(?,?,?,?,?)",id,name,op,updated,stops.length)
 }
}
