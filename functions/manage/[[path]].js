// Pages Functions. Public pages never receive the upstream tokens.
const name="__Host-imalog", ttl=1800, enc=new TextEncoder();
const send=(status,body={},cookie)=>Response.json(body,{status,headers:{
  "Cache-Control":"no-store","X-Content-Type-Options":"nosniff",
  ...(cookie===undefined?{}:{"Set-Cookie":name+"="+cookie+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+(cookie?ttl:0)})
}});
const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,"0")).join("");
const hash=async v=>hex(await crypto.subtle.digest("SHA-256",enc.encode(v)));
const keyFor=async e=>crypto.subtle.importKey("raw",await crypto.subtle.digest("SHA-256",enc.encode(e.SESSION_SECRET)),"AES-GCM",false,["encrypt","decrypt"]);
async function seal(e,digest,token){
  const iv=bytes(12);
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(digest)},await keyFor(e),enc.encode(token));
  return btoa(String.fromCharCode(...iv,...new Uint8Array(cipher)));
}
async function unseal(e,digest,blob){
  const data=Uint8Array.from(atob(blob),c=>c.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:data.slice(0,12),additionalData:enc.encode(digest)},await keyFor(e),data.slice(12)));
}
function decode32(text){
  if(!/^[A-Z2-7]{32}$/.test(text||""))throw Error();
  const bits=Array.from(text,c=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5,"0")).join("");
  return Uint8Array.from(bits.match(/.{8}/g),v=>parseInt(v,2));
}
async function matchStep(secret,code,now){
  const key=await crypto.subtle.importKey("raw",decode32(secret),{name:"HMAC",hash:"SHA-1"},false,["sign"]);
  let matched=0;
  for(const step of [Math.floor(now/30)-1,Math.floor(now/30),Math.floor(now/30)+1]){
    const b=new DataView(new ArrayBuffer(8));
    b.setUint32(4,step);
    const h=new DataView(await crypto.subtle.sign("HMAC",key,b));
    const n=(h.getUint32(h.getUint8(19)&15)&0x7fffffff)%1000000;
    if(String(n).padStart(6,"0")===code)matched=step;
  }
  return matched;
}
async function count(db,id,now,seconds){
  const row=await db.prepare("INSERT INTO login_limits VALUES(?,?,1) ON CONFLICT(name) DO UPDATE SET attempts=CASE WHEN until_sec<=? THEN 1 ELSE attempts+1 END, until_sec=CASE WHEN until_sec<=? THEN excluded.until_sec ELSE until_sec END RETURNING attempts")
    .bind(id,now+seconds,now,now).first();
  return row.attempts;
}
async function handle({request:req,env:e}){
  const url=new URL(req.url),now=Math.floor(Date.now()/1000);
  const path=url.pathname.slice("/manage".length);
  if(!e.DB||!e.WORKS||!e.SESSION_SECRET||e.SESSION_SECRET.length<32||!e.TOTP_SECRET||!e.SITE_ORIGIN||!e.WORKS_GATE||e.WORKS_GATE.length<32)return send(503);
  if(url.protocol!=="https:"||url.origin!==e.SITE_ORIGIN||url.search||!url.pathname.startsWith("/manage/"))return send(403);
  if(req.headers.get("X-Imalog")!=="manage"|| (req.method!=="GET"&&req.headers.get("Origin")!==url.origin))return send(403);
  const db=e.DB;
  const sid=req.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-imalog=([0-9a-f]{64})(?:;|$)/)?.[1];
  const digest=sid?await hash(sid):"";
  const drop=async()=>{if(digest)await db.prepare("DELETE FROM manager_sessions WHERE digest=?").bind(digest).run()};
  if(path==="/logout"&&req.method==="POST"){await drop();return send(200,{},"")}
  const works=(route,init)=>e.WORKS.fetch(new Request("https://works.internal"+route,{...init,redirect:"manual"}));
  if(path==="/login"&&req.method==="POST"){
    if(!req.headers.get("Content-Type")?.startsWith("application/json")||Number(req.headers.get("Content-Length"))>4096)return send(400);
    if(await count(db,"total",now,300)>30)return send(429);
    await db.prepare("DELETE FROM login_limits WHERE until_sec<=?").bind(now).run();
    await db.prepare("DELETE FROM manager_sessions WHERE expires<=?").bind(now).run();
    const ip=await hash(req.headers.get("CF-Connecting-IP")||"unknown");
    if(await count(db,ip,now,300)>5)return send(429);
    const data=await req.json().catch(()=>null);
    if(!data||typeof data.password!=="string"||!data.password||data.password.length>512||typeof data.code!=="string"||!/^\d{6}$/.test(data.code))return send(401);
    const step=await matchStep(e.TOTP_SECRET,data.code,now);
    if(!step)return send(401);
    const res=await works("/login",{method:"POST",headers:{"Content-Type":"application/json","X-Works-Gate":e.WORKS_GATE},body:JSON.stringify({password:data.password})});
    if(!res.ok)return send(401);
    const {token}=await res.json();
    if(typeof token!=="string"||!token||token.length>8192)return send(503);
    if(await count(db,"used-"+step,now,120)!==1)return send(401);
    await drop();
    const id=hex(bytes(32)),key=await hash(id);
    await db.prepare("INSERT INTO manager_sessions VALUES(?,?,?)").bind(key,now+ttl,await seal(e,key,token)).run();
    return send(200,{expires:now+ttl},id);
  }
  const session=digest&&await db.prepare("SELECT expires,sealed FROM manager_sessions WHERE digest=? AND expires>?").bind(digest,now).first();
  if(!session)return send(401);
  const token=await unseal(e,digest,session.sealed);
  if(path==="/session"&&req.method==="GET")return send(200,{expires:session.expires});
  const article=path==="/articles"&&req.method==="POST";
  if(!(article||(path==="/upload"&&req.method==="POST")||
     (["/about","/works-info"].includes(path)&&req.method==="PUT")||
     (/^\/works\/[a-zA-Z0-9_-]{1,150}$/.test(path)&&["PUT","DELETE"].includes(req.method))))return send(404);
  if(article&&(!e.JOURNAL||!e.PUBLISH_TOKEN||e.PUBLISH_TOKEN.length<32))return send(503);
  const headers=new Headers({Authorization:"Bearer "+(article?e.PUBLISH_TOKEN:token)});
  if(!article)headers.set("X-Works-Gate",e.WORKS_GATE);
  if(req.headers.has("Content-Type"))headers.set("Content-Type",req.headers.get("Content-Type"));
  const init={method:req.method,headers,body:req.body,redirect:"manual",duplex:"half"};
  const res=article?await e.JOURNAL.fetch(new Request("https://journal.internal/articles",init)):await works(path,init);
  if(!article&&res.status===401){await drop();return send(401,{},"")}
  if(!res.ok)return send(res.status===409?409:502);
  if(article){const {id}=await res.json();return send(200,{id})}
  return send(200);
}
export async function onRequest(context){
  try{return await handle(context)}catch{return send(503)}
}
