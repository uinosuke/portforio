// Pages advanced mode. This file serves both the existing management routes and the journal.
// Pages Functions. Public pages never receive the upstream tokens.
const name="__Host-imalog", ttl=365*86400, enc=new TextEncoder();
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
    // The desktop credential can publish articles only. Do not retain its upstream token.
    await db.prepare("INSERT INTO manager_sessions VALUES(?,?,?)").bind(key,now+ttl,await seal(e,key,data.client==="aivis"?"":token)).run();
    return send(200,{expires:now+ttl},id);
  }
  const session=digest&&await db.prepare("SELECT expires,sealed FROM manager_sessions WHERE digest=? AND expires>?").bind(digest,now).first();
  if(!session)return send(401);
  const token=await unseal(e,digest,session.sealed);
  if(path==="/session"&&req.method==="GET"){
    const renew=session.expires<=now+ttl-86400;
    if(renew){
      const live=await db.prepare("UPDATE manager_sessions SET expires=? WHERE digest=? AND expires>? RETURNING expires").bind(now+ttl,digest,now).first();
      if(!live)return send(401);
    }
    return send(200,{expires:renew?now+ttl:session.expires},renew?sid:undefined);
  }
  if(!token&&!(path==="/articles"&&req.method==="POST"))return send(403);
  if(path==="/analytics"&&req.method==="GET")return analytics(e.ARTICLES);
  if(path==="/articles"||path.startsWith("/articles/"))return articles(req,e,true);
  if(!((path==="/upload"&&req.method==="POST")||
     (["/about","/works-info"].includes(path)&&req.method==="PUT")||
     (/^\/works\/[a-zA-Z0-9_-]{1,150}$/.test(path)&&["PUT","DELETE"].includes(req.method))))return send(404);
  const headers=new Headers({Authorization:"Bearer "+token,"X-Works-Gate":e.WORKS_GATE});
  if(req.headers.has("Content-Type"))headers.set("Content-Type",req.headers.get("Content-Type"));
  const init={method:req.method,headers,body:req.body,redirect:"manual",duplex:"half"};
  const res=await works(path,init);
  if(res.status===401){await drop();return send(401,{},"")}
  if(!res.ok)return send(res.status===409?409:502);
  return send(200);
}
async function onRequest(context){
  try{return await handle(context)}catch{return send(503)}
}

// Only the public reader or the authenticated Pages handler can reach this module.
const reply=(data,status=200)=>Response.json(data,{status,headers:{
  "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"
}});
const fail=status=>reply({},status);
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const join=" FROM posts p JOIN editions e ON e.post_id=p.id ";
const excerpt="COALESCE(NULLIF(e.summary,''),substr(p.body,1,130) || CASE WHEN length(p.body)>130 THEN '…' ELSE '' END)";
const fields="p.id,p.title,p.created,p.visible,p.revision,e.category,e.tags,e.ai,"+excerpt+" AS summary,length(e.image)>0 AS hasImage";
const site="imarogu";
// One counter per day and destination. Never store visitor identifiers or raw URLs.
const japanDay=ms=>new Date(ms+9*3600000).toISOString().slice(0,10);
async function withViews(db,query){
  try{return await query()}catch(error){
    // Existing journal databases predate analytics.
    if(!/no such table: (?:main\.)?site_views\b/i.test(String(error)))throw error;
    await db.prepare("CREATE TABLE IF NOT EXISTS site_views (day TEXT NOT NULL, page TEXT NOT NULL, article TEXT NOT NULL, views INTEGER NOT NULL, PRIMARY KEY(day,page,article)) WITHOUT ROWID").run();
    return query();
  }
}
async function recordView(request,env,route){
  if(request.headers.get("Origin")!==env.SITE_ORIGIN||request.headers.get("X-Imalog")!=="view")return fail(403);
  if(new URL(request.url).search||Number(request.headers.get("Content-Length"))>0)return fail(400);
  const [, ,page,article=""]=route.split("/");
  if(page==="article"?!uuid.test(article):!["home","journal","recent","gallery","about","info","work"].includes(page)||article)return fail(400);
  if(route!=="/view/"+page+(article?"/"+article:""))return fail(400);
  const done=()=>new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
  if(/(?:^|;\s*)__Host-imalog=/.test(request.headers.get("Cookie")||""))return done();
  const db=env.ARTICLES,params=[japanDay(Date.now()),page,article];
  let sql="INSERT INTO site_views(day,page,article,views) SELECT ?,?,?,1";
  if(article){
    sql+=" WHERE EXISTS(SELECT 1"+join+" WHERE p.site=? AND p.id=? AND p.visible=1)";
    params.push(site,article);
  }
  await withViews(db,()=>db.prepare(sql+" ON CONFLICT(day,page,article) DO UPDATE SET views=views+1").bind(...params).run());
  return done();
}
async function analytics(db){
  const now=Date.now(),today=japanDay(now);
  const rows=await withViews(db,()=>db.prepare(
    "SELECT v.day,v.page,v.views,p.id,p.title FROM site_views v "+
    "LEFT JOIN posts p ON p.id=v.article AND p.site=? "+
    "WHERE v.day BETWEEN ? AND ? ORDER BY v.day"
  ).bind(site,japanDay(now-29*86400000),today).all());
  return reply({today,rows:rows.results});
}
function values(v){
  if(!v || typeof v!=="object")return;
  const {title,body,category="Stories",summary="",tags="",html="",image="",source=""}=v;
  if(![title,body,category,summary,tags,html,image,source].every(x=>typeof x==="string") ||
    !title.trim()||!body.trim()||!category.trim()||title.length>200||body.length>10000||
    category.length>64||summary.length>500||tags.length>200||html.length>75000||image.length>950000||
    source.length>1700 || (v.site!==undefined&&v.site!==site))return;
  if(source){
    try{const u=new URL(source);if(!/^https:\/\/\S+$/.test(source)||u.username||u.password)return}catch{return}
  }
  if(image){
    if(!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(image))return;
    try{atob(image.split(",")[1])}catch{return}
  }
  return {title,body,source,category,summary,tags,html,image,ai:v.ai?1:0};
}
async function articles(request,env,admin=false){
  const url=new URL(request.url),path=url.pathname,db=env.ARTICLES;
  if(!db || url.origin!==env.SITE_ORIGIN)return fail(503);
  const prefix=admin?"/manage/articles":"/journal-api";
  if(path!==prefix&&!path.startsWith(prefix+"/"))return fail(404);
  const route=path.slice(prefix.length),method=request.method;
  if(!admin&&method==="POST"&&route.startsWith("/view/"))return recordView(request,env,route);
  const clause=" WHERE p.site=?"+(admin?"":" AND p.visible=1");
  const stmt=(sql,...params)=>db.prepare(sql).bind(...params);
  const link=id=>reply({id,url:env.SITE_ORIGIN+"/#journal/"+id});
  if(method==="GET"){
    if(route===(admin?"":"/feed")){
      const rows=await stmt("SELECT "+fields+join+clause+" ORDER BY p.rowid DESC",site).all();
      return reply(rows.results);
    }
    const id=route.split("/").at(-1);
    if(!uuid.test(id))return fail(404);
    const byId=join+clause+" AND p.id=?";
    if(!admin&&route==="/images/"+id){
      const row=await stmt("SELECT e.image"+byId,site,id).first();
      if(!row?.image)return fail(404);
      const bytes=Uint8Array.from(atob(row.image.split(",")[1]),c=>c.charCodeAt(0));
      return new Response(bytes,{headers:{"Content-Type":"image/jpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
    }
    if(route!==(admin?"/":"/feed/")+id)return fail(404);
    const row=await stmt("SELECT "+fields+",p.body,p.source,e.html"+(admin?",e.image,e.summary AS originalSummary":"")+byId,site,id).first();
    if(!row)return fail(404);
    if(row.source.startsWith("local:"))row.source="";
    if(admin)row.summary=row.originalSummary;
    return reply(row);
  }
  if(!admin)return fail(404);
  if(!request.headers.get("Content-Type")?.startsWith("application/json")||Number(request.headers.get("Content-Length"))>1500000)return fail(400);
  const v=await request.json().catch(()=>null);
  if(!v||typeof v!=="object")return fail(400);
  if(method==="DELETE"){
    const id=route.slice(1);
    if(!uuid.test(id)||!Number.isSafeInteger(v.revision)||v.confirm!==id)return fail(400);
    // Both statements run in one D1 transaction. A stale page cannot remove a newer revision.
    const where="id=? AND site=? AND revision=? AND visible=0";
    const [,removed]=await db.batch([
      stmt("DELETE FROM editions WHERE post_id IN (SELECT id FROM posts WHERE "+where+")",id,site,v.revision),
      stmt("DELETE FROM posts WHERE "+where,id,site,v.revision)
    ]);
    return removed.meta.changes===1?reply({deleted:id}):fail(409);
  }
  if(method==="PATCH"&&uuid.test(route.slice(1))&&typeof v.visible==="boolean"&&Number.isSafeInteger(v.revision)){
    const row=await stmt("UPDATE posts SET visible=?,revision=revision+1 WHERE id=? AND site=? AND revision=? RETURNING id",+v.visible,route.slice(1),site,v.revision).first();
    return row?link(row.id):fail(409);
  }
  const article=values(v);
  if(!article)return fail(400);
  const {title,body,category,summary,tags,html,image,ai}=article;
  const details=[category,summary,tags,html,image,ai];
  if(method==="PUT"&&uuid.test(route.slice(1))&&Number.isSafeInteger(v.revision)){
    const id=route.slice(1);
    const current=await stmt("SELECT source FROM posts WHERE site=? AND id=? AND revision=?",site,id,v.revision).first();
    if(!current)return fail(409);
    const source=article.source||(current.source.startsWith("local:")?current.source:"local:"+id);
    try{
      const [,update]=await db.batch([
        stmt("UPDATE editions SET category=?,summary=?,tags=?,html=?,image=?,ai=? WHERE post_id=? AND EXISTS(SELECT 1 FROM posts WHERE id=? AND site=? AND revision=?)",...details,id,id,site,v.revision),
        stmt("UPDATE posts SET title=?,body=?,source=?,revision=revision+1 WHERE id=? AND site=? AND revision=?",title,body,source,id,site,v.revision)
      ]);
      return update.meta.changes===1?link(id):fail(409);
    }catch(e){if(String(e).includes("UNIQUE"))return fail(409);throw e}
  }
  if(method!=="POST"||route!=="")return fail(404);
  if(!article.source&&!uuid.test(v.id))return fail(400);
  const source=article.source||"local:"+v.id,id=crypto.randomUUID();
  await db.batch([
    stmt("INSERT INTO posts(id,title,body,source,site) VALUES(?,?,?,?,?) ON CONFLICT(source) DO NOTHING",id,title,body,source,site),
    stmt("INSERT INTO editions SELECT id,?,?,?,?,?,? FROM posts WHERE id=?",...details,id)
  ]);
  const saved=await stmt("SELECT p.id,p.visible,p.title,p.body,e.category,e.summary,e.tags,e.html,e.image,e.ai"+join+"WHERE p.site=? AND p.source=?",site,source).first();
  if(!saved?.visible || Object.entries(article).some(([k,x])=>k!=="source"&&saved[k]!==x))return fail(409);
  return link(saved.id);
}

export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(path.startsWith('/manage/'))return onRequest({request,env});
    if(path.startsWith('/journal-api/')){
      try{return await articles(request,env)}catch{return fail(503)}
    }
    return env.ASSETS.fetch(request);
  }
};
