import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

// Local test key only. Never replace the production key on disk.
const pair = await crypto.subtle.generateKey("Ed25519", true, [
  "sign",
  "verify",
]);
const hex = Buffer.from(
  await crypto.subtle.exportKey("raw", pair.publicKey),
).toString("hex");
const source = readFileSync("worker.mjs", "utf8").replace(
  /"[0-9a-f]{64}"/,
  JSON.stringify(hex),
);
const { default: worker } = await import(
  "data:text/javascript;base64," + Buffer.from(source).toString("base64")
);
const db = new Map();
const env = {
  OWNER_ID: "123",
  BOT_ID: "987",
  POSTS: {
    async get(k, fmt) {
      const value = db.get(k) || null;
      return fmt === "json" ? JSON.parse(value) : value;
    },
    async put(k, v) {
      db.set(k, v);
    },
  },
};
async function launch(id, age = 0) {
  const user = JSON.stringify({ id }),
    time = Math.floor(Date.now() / 1000) - age;
  const data = ["987:WebAppData", "auth_date=" + time, "user=" + user].join(
    "\n",
  );
  const sig = await crypto.subtle.sign(
    "Ed25519",
    pair.privateKey,
    Buffer.from(data),
  );
  return new URLSearchParams({
    user,
    auth_date: time,
    hash: "unused",
    signature: Buffer.from(sig).toString("base64url"),
  }).toString();
}
const post = {
  id: "tehran",
  name: "Test",
  stops: JSON.parse(readFileSync("docs/trip.json")),
};
const send = (token) =>
  worker.fetch(
    new Request("https://example.org/api/publish", {
      method: "POST",
      headers: { "X-Telegram-Init-Data": token },
      body: JSON.stringify(post),
    }),
    env,
  );
test("anonymous, different user, expired and modified identities cannot publish", async () => {
  for (const token of [
    "",
    await launch(124),
    await launch(123, 4000),
    (await launch(456)).replace("456", "123"),
  ]) {
    assert.equal((await send(token)).status, 403);
  }
  assert.equal(db.size, 0);
});
test("verified owner publishes and anonymous viewers can read all six legs", async () => {
  assert.equal((await send(await launch(123))).status, 200);
  const get = async (path) =>
    (
      await worker.fetch(new Request("https://example.org/api/" + path), env)
    ).json();
  assert.equal((await get("posts"))[0].name, "Test");
  const data = await get("post?id=tehran");
  assert.equal(data.length, 6);
  assert.ok(data.every((s) => s.path.length > 10));
});
test("landmarks and fares survive publishing and malformed values fail", async () => {
  const s = post.stops[1];
  s.cost = 45000;
  s.spots = [
    {
      title: "Bookstore",
      lat: 35.72,
      lng: 51.42,
      notes: "Small shop",
      photos: [],
    },
  ];
  const auth = await launch(123);
  assert.equal((await send(auth)).status, 200);
  const data = JSON.parse(db.get("posts/tehran"));
  assert.equal(data[1].cost, 45000);
  assert.deepEqual(data[1].spots, s.spots);
  s.cost = -1;
  assert.equal((await send(auth)).status, 400);
  s.cost = null;
  s.spots[0].photos = ["javascript:void(0)"];
  assert.equal((await send(auth)).status, 400);
});

test("a merged leg can retain landmarks and costs from two full legs", async () => {
  const saved = post.stops[1];
  try {
    post.stops[1] = {
      ...saved,
      cost: 1999999999998,
      spots: Array.from({ length: 200 }, (_, i) => ({
        title: String(i),
        lat: 35.72,
        lng: 51.42,
        notes: "Note",
        photos: ["art/2.svg"],
      })),
    };
    assert.equal((await send(await launch(123))).status, 200);
    const merged = JSON.parse(db.get("posts/tehran"))[1];
    assert.deepEqual(merged.spots, post.stops[1].spots);
    assert.equal(merged.cost, post.stops[1].cost);
  } finally {
    post.stops[1] = saved;
  }
});
test("audience reads are owner-only and private starts require webhook authentication",async()=>{
 const events=[]
 const bindings={...env,HOOK_SECRET:"test",AUDIENCE:{idFromName:n=>n,get:()=>({fetch:async(_,o)=>{
 const e=JSON.parse(o.body);events.push(e.type);return Response.json([])
 }})}}
 const submit=(path,id,secret="")=>launch(id).then(token=>worker.fetch(new Request("https://example.org/api/"+path,{method:"POST",headers:{"X-Telegram-Init-Data":token,"X-Telegram-Bot-Api-Secret-Token":secret},body:JSON.stringify({message:{from:{id},chat:{type:"private",id},text:"/start abc",date:1}})}),bindings))
 assert.equal((await submit("people",555)).status,403)
 assert.equal((await submit("bot",555)).status,403)
 assert.equal((await submit("bot",555,"test")).status,200)
 assert.equal((await (await submit("access",555)).json()).owner,false)
 assert.equal((await submit("people",123)).status,200)
 assert.deepEqual(events,["started","visited","list"])
})
test("private messages receive a Mini App button and groups get no reply", async()=>{
 const sendMessage=async type=>(await worker.fetch(new Request("https://example.org/api/bot",{method:"POST",headers:{"X-Telegram-Bot-Api-Secret-Token":"test"},body:JSON.stringify({message:{from:{id:555},chat:{type,id:555},text:"hello"}})}),{...env,HOOK_SECRET:"test"})).json()
 const reply=await sendMessage("private")
 assert.equal(reply.method,"sendMessage")
 assert.equal(reply.chat_id,555)
 assert.match(reply.reply_markup.inline_keyboard[0][0].web_app.url,/^https:\/\/parseh-journal\./)
 assert.deepEqual(await sendMessage("group"),{ok:true})
})
import {DatabaseSync} from "node:sqlite"
test("private cloud drafts roundtrip across chunks, protect conflicts and stay off public endpoints",async()=>{
 const {Audience}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"))
 const sql=new DatabaseSync(":memory:")
 const obj=new Audience({storage:{transactionSync:cb=>cb(),sql:{exec:(q,...args)=>{const rows=sql.prepare(q).all(...args.map(a=>a instanceof ArrayBuffer?new Uint8Array(a):a));return {toArray:()=>rows}}}}})
 const bindings={...env,AUDIENCE:{idFromName:x=>x,get:()=>({fetch:(url,opt)=>obj.fetch(new Request(url,opt))})}}
 const call=async(data,id=123,path="drafts")=>worker.fetch(new Request("https://example.org/api/"+path,{method:"POST",headers:{"X-Telegram-Init-Data":id?await launch(id):""},body:JSON.stringify(data)}),bindings)
 const id=crypto.randomUUID(),op=crypto.randomUUID(),stops=JSON.parse(readFileSync("docs/trip.json"))
 stops[0].notes="سلام🌿".repeat(80000)
 const data={action:"save",id,op,name:"Private",stops,base:null}
 for(const action of ["list","get","save"]){
  for(const uid of [0,456])assert.equal((await call({...data,action},uid)).status,403)
 }
 assert.equal((await call(data)).status,200)
 assert.equal((await call(data)).status,200)
 assert.equal((await (await call({action:"list"})).json())[0].revision,op)
 assert.equal((await worker.fetch(new Request("https://example.org/api/post?id="+id),bindings)).status,404)
 const loaded=await (await call({action:"get",id})).json()
 assert.ok(loaded.stops[0].notes===stops[0].notes)
 const next=crypto.randomUUID()
 assert.equal((await call({...data,op:next})).status,409)
 assert.equal((await call({...data,op:next,base:op})).status,200)
 assert.equal((await call({...post,id,stops,draftRevision:next},123,"publish")).status,200)
 assert.deepEqual(await (await call({action:"list"})).json(),[])
 sql.close()
})
test("only the owner can change default and personal Telegram menus",async()=>{
 const run=async(id,text)=>(await worker.fetch(new Request("https://example.org/api/bot",{method:"POST",headers:{"X-Telegram-Bot-Api-Secret-Token":"test"},body:JSON.stringify({message:{from:{id},chat:{id,type:"private"},text}})}),{...env,HOOK_SECRET:"test"})).json()
 const menu=await run(123,"/menu")
 assert.equal(menu.method,"setChatMenuButton")
 assert.equal(menu.chat_id,undefined)
 assert.equal(menu.menu_button.web_app.url,"https://parseh-journal.pages.dev/?v=9")
 assert.equal((await run(123,"/mymenu")).chat_id,123)
 assert.equal((await run(456,"/menu")).method,"sendMessage")
})
test("one-time Android link permits only private GPS uploads and is revocable",async()=>{
 const {Audience}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"))
 const sql=new DatabaseSync(":memory:")
 const obj=new Audience({storage:{transactionSync:cb=>cb(),sql:{exec:(q,...args)=>{const rows=sql.prepare(q).all(...args.map(a=>a instanceof ArrayBuffer?new Uint8Array(a):a));return {toArray:()=>rows}}}}})
 const bindings={...env,AUDIENCE:{idFromName:x=>x,get:()=>({fetch:(url,opt)=>obj.fetch(new Request(url,opt))})}}
 const call=async(path,data,auth="",token="")=>worker.fetch(new Request("https://example.org/api/"+path,{method:"POST",headers:{"X-Telegram-Init-Data":auth,Authorization:"Bearer "+token},body:JSON.stringify(data)}),bindings)
 const me=await launch(123)
 assert.equal((await call("device",{action:"issue"},await launch(456))).status,403)
 const {code}=await (await call("device",{action:"issue"},me)).json()
 const {token}=await (await call("phone-link",{code})).json()
 assert.ok(token)
 assert.equal((await call("phone-link",{code})).status,403)
 const id=crypto.randomUUID(),op=crypto.randomUUID()
 const body={id,op,name:"test",stops:[{title:"Start",mode:"walk",lat:35,lng:51,photos:[],notes:"",time:"10:00",spots:[{title:"♫ track",lat:35,lng:51,photos:[],notes:"10:01"}]}]}
 for(const path of ["people","publish","drafts","device"])assert.equal((await call(path,body,"",token)).status,403)
 const marker=body.stops[0].spots[0]
 marker.photos=["https://example.com/image.jpg"]
 assert.equal((await call("phone-save",body,"",token)).status,400)
 marker.photos=["data:image/jpeg;base64,/9j/2Q=="]
 marker.notes="10:01 · یادداشت"
 assert.equal((await call("phone-save",body,"",token)).status,200)
 assert.equal((await call("phone-save",body,"",token)).status,200)
 const stored=await (await call("drafts",{action:"get",id},me)).json()
 assert.deepEqual(stored.stops[0].spots[0],marker)
 assert.equal((await call("phone-save",{...body,base:op,op:crypto.randomUUID()},"",token)).status,200)
 assert.equal((await (await call("drafts",{action:"get",id},me)).json()).stops[0].spots[0].title,"♫ track")
 assert.equal((await call("device",{action:"revoke"},me)).status,200)
 assert.equal((await call("phone-save",body,"",token)).status,403)
 sql.close()
})
test("management requires opt-in and public content disappears on private/delete",async()=>{
 const {Audience}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"))
 const sql=new DatabaseSync(":memory:")
 const obj=new Audience({storage:{transactionSync:cb=>{sql.exec("BEGIN");try{const result=cb();sql.exec("COMMIT");return result}catch(e){sql.exec("ROLLBACK");throw e}},sql:{exec:(q,...args)=>{const rows=sql.prepare(q).all(...args.map(a=>a instanceof ArrayBuffer?new Uint8Array(a):a));return {toArray:()=>rows}}}}})
 const bindings={...env,POSTS:{...env.POSTS,delete:async k=>db.delete(k)},AUDIENCE:{idFromName:x=>x,get:()=>({fetch:(url,opt)=>obj.fetch(new Request(url,opt))})}}
 const call=async(path,data,auth="",token="")=>worker.fetch(new Request("https://example.org/api/"+path,{method:"POST",headers:{"X-Telegram-Init-Data":auth,...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(data)}),bindings)
 const me=await launch(123), id=crypto.randomUUID(),op=crypto.randomUUID()
 const {code}=await (await call("device",{action:"issue"},me)).json()
 const {token}=await (await call("phone-link",{code})).json()
 const manage=(action,item={})=>call("trips",{...item,action,confirm:true},"",token)
 const get=path=>worker.fetch(new Request("https://example.org/api/"+path),bindings)
 const list=async()=> (await (await manage("list")).json()).items.find(row=>row.id===id)
 assert.equal((await manage("list")).status,403)
 assert.equal((await call("device",{action:"enable"},me)).status,200)
 assert.equal((await call("drafts",{action:"save",id,op,name:"Private",stops:JSON.parse(readFileSync("docs/trip.json"))},me)).status,200)
 const item=await list()
 assert.equal(item.visible,false)
 assert.equal((await get("post?id="+id)).status,404)
 assert.equal((await manage("public",item)).status,200)
 assert.equal((await manage("delete",item)).status,409)
 assert.equal((await (await get("post?id="+id)).json()).length,6)
 assert.equal((await list()).visible,true)
 assert.equal((await manage("private",await list())).status,200)
 assert.equal((await get("post?id="+id)).status,404)
 assert.equal((await get("preview.jpg?post="+id)).status,404)
 assert.equal((await list()).visible,false)
 assert.equal((await manage("view",await list())).status,200)
 assert.equal((await manage("delete",await list())).status,200)
 assert.equal(await list(),undefined)
 const route=JSON.parse(readFileSync("docs/trip.json"))
 const d={id:crypto.randomUUID(),op:crypto.randomUUID(),name:"On phone",stops:route,action:"save"}
 assert.equal((await call("drafts",d,"",token)).status,200)
 assert.equal((await call("drafts",{...d,op:crypto.randomUUID()},"",token)).status,409)
 assert.equal((await (await call("drafts",{action:"get",id:d.id},me)).json()).name,d.name)
 assert.equal((await get("post?id="+d.id)).status,404)
 for(const path of ["device","people","access"])assert.equal((await call(path,{action:"enable"},"",token)).status,403)
 const publish={...d,poster:"data:image/jpeg;base64,/9j/AA==",height:1350,cover:0}
 assert.equal((await call("publish",publish,"",token)).status,409)
 assert.equal((await call("publish",{...publish,draftRevision:d.op},"",token)).status,200)
 assert.equal((await get("post?id="+d.id)).status,200)
 assert.equal((await get("preview.jpg?post="+d.id)).status,200)
 assert.equal((await call("device",{action:"disable"},me)).status,200)
 assert.equal((await manage("list")).status,403)
 for(const path of ["drafts","publish"])assert.equal((await call(path,d,"",token)).status,403)
 sql.close()
})
