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
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    if (req.method === "POST") {
      const audience=(payload)=>env.AUDIENCE.get(env.AUDIENCE.idFromName("people")).fetch("https://internal/events",{method:"POST",body:JSON.stringify(payload)})
      if(path==="/api/bot"){
        if(!env.HOOK_SECRET||req.headers.get("X-Telegram-Bot-Api-Secret-Token")!==env.HOOK_SECRET)return json({},403)
        const msg=(await req.json()).message
        if(msg?.chat?.type!=="private"||!msg.from?.id||msg.from.id!==msg.chat.id||msg.from.is_bot)return json({ok:true})
        if(/^\/start(?:@\w+)?(?:\s|$)/.test(msg.text||"")&&!msg.from.is_bot){
          const result=await audience({type:"started",user:msg.from,time:msg.date})
          if(!result.ok)return json({},503)
        }
        return json({method:"sendMessage",chat_id:msg.chat.id,
          text:"سلام، به پرسه خوش اومدی 🌿\nاز روی نقشه با من هم‌قدم شو. با هر اسکرول، عکس‌ها و قصه‌های مسیر رو می‌بینی.\n\nبرای شروع روی «باز کردن پرسه» بزن.\n\nبا استارت یا ورود به مینی‌اپ، نام، شناسه، نام کاربری و زمان ورودت برای صاحب پرسه ثبت می‌شه.",
          reply_markup:{inline_keyboard:[[{text:"باز کردن پرسه",web_app:{url:"https://parseh-journal.fireball-postbot.workers.dev/?v=7"}}]]}})
      }
      const auth=await verified(req.headers.get("X-Telegram-Init-Data"),env.BOT_ID)
      if(!auth)return json({owner:false},403)
      const isOwner=String(auth.user.id)===env.OWNER_ID
      if(path==="/api/access"){
        if(env.AUDIENCE)await audience({type:"visited",...auth}).catch(()=>null)
        return json({owner:isOwner})
      }
      if(!isOwner)return json({owner:false},403)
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
      return json({ ok: true });
    }
    if (!["GET", "HEAD"].includes(req.method)) return json({}, 405);
    if (path === "/api/posts") {
      const posts = (await env.POSTS.get("index", "json")) || [];
      if (!posts.some((p) => p.id === "tehran"))
        posts.push({ id: "tehran", name: "یک روز در تهران", date: 0 });
      return json(posts);
    }
    if (path === "/api/post") {
      const id = url.searchParams.get("id") || "tehran";
      if (!valid(id)) return json({}, 400);
      const item = await env.POSTS.get("posts/" + id);
      if (item)
        return new Response(item, {
          headers: {
            ...headers,
            "content-type": "application/json; charset=utf-8",
          },
        });
      if (id !== "tehran") return json({}, 404);
    }
    if(path==='/api/preview.jpg'){
      const id=url.searchParams.get("post")
      if(!valid(id))return json({},400)
      const raw=await env.POSTS.get('poster/'+id,'arrayBuffer')
      if(!raw)return json({},404)
      return new Response(raw,{headers:{...headers,'Content-Type':'image/jpeg','Cache-Control':'public, max-age=120'}})
    }
    // Assets are packaged with the Cloudflare release.
    const file = path === "/" ? "index.html" : path.slice(1);
    if (!/^(?:vendor\/|art\/)?[a-zA-Z0-9_.-]+$/.test(file))
      return json({}, 404);
    const types = {
      jpg:"image/jpeg",html: "text/html",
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
    const result=new Response(assets[file])
    if(file==="index.html"&&url.searchParams.has("post")){
      const id=url.searchParams.get("post")
      if(!valid(id))return json({},404)
      const posts=await env.POSTS.get("index","json")||[]
      const entry=posts.find(item=>item.id===id)||(id==="tehran"?{id,name:"یک روز در تهران",date:0}:null)
      if(!entry)return new Response("این پست پیدا نشد.",{status:404,headers:{"Content-Type":"text/plain;charset=utf-8"}})
      const text=entry.name.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")
      const link=url.origin+"/?post="+id
      const pic=url.origin+(entry.height?"/api/preview.jpg?post="+id+"&amp;v="+entry.date:"/poster.jpg")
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
  this.sql=ctx.storage.sql
  this.sql.exec("CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY, name TEXT, username TEXT, started INTEGER, visited INTEGER)")
 }
 async fetch(req){
  const {type,user,time}=await req.json()
  if(type==="list")return json(this.sql.exec("SELECT * FROM people ORDER BY max(coalesce(started,0),coalesce(visited,0)) DESC").toArray())
  if(!['started','visited'].includes(type)||!Number.isSafeInteger(user?.id)||!Number.isSafeInteger(time))return json({},400)
  const name=[user.first_name,user.last_name].filter(Boolean).join(" ").slice(0,200)
  this.sql.exec("INSERT INTO people(id,name,username,"+type+") VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,username=excluded.username,"+type+"=max(coalesce("+type+",0),excluded."+type+")",String(user.id),name,String(user.username||'').slice(0,64),time)
  return json({ok:true})
 }
}
