// GENERATED: isolated hosted QPay QA ONLY. Never publish to production.
// Checkout and server use one version of the disclosure, but only the server
// creates the invoice and validates the plan/price.
const QPAY_CONSENT_VERSION='qpay-cloud-photo-2026-12-14-v2';
const QPAY_BANK_LABEL='БАТУ МАЙНД';
const QPAY_PREMIUM_PLANS=Object.freeze({
 days7:Object.freeze({amount:134910,days:7,label:'7 хоногийн линк'}),
 days30:Object.freeze({amount:149900,days:30,label:'30 хоногийн линк'}),
 lifetime:Object.freeze({amount:174900,days:null,label:'Насан туршийн линк + зураг солих эрх'}),
});

// Optional QPay storage adapter for the existing private delivery bucket.
// Only its own QPay namespace can be read, written or deleted.
const qpayKey=/^qpay\/QMG-[a-f0-9]{32}\/(?:v[1-9]\d{0,8}\/)?[a-f0-9]{64}$/;
const maxEncrypted=4800000;
const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
function qpaySupabaseStore(env,request=fetch){
 if(env.QPAY_GIFT_STORAGE!=='supabase'||!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY)return null;
 let u;
 try{u=new URL(env.SUPABASE_URL);}catch{return null}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||u.pathname!=='/'||
    !/^[a-z0-9]+\.supabase\.co$/.test(u.hostname))return null;
 const bucket=u.origin+'/storage/v1/object/garden-delivery';
 const auth={apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY};
 const url=key=>bucket+'/'+key.split('/').map(encodeURIComponent).join('/')+'.mgarden';
 async function missing(r){
  if(r.status===404)return true;
  if(r.status!==400)return false;
  return String((await r.json().catch(()=>({})))?.statusCode)==='404';
 }
 return {
  async put(key,data){
   if(!qpayKey.test(key)||!(data instanceof Uint8Array)||data.length>maxEncrypted||
      await sha(data)!==key.split('/').at(-1))throw Error('Invalid QPay storage object');
   const result=await request(url(key),{method:'POST',redirect:'manual',headers:{...auth,'Content-Type':'application/octet-stream','x-upsert':'false','cache-control':'no-store'},body:data});
   if(result.ok)return;
   if(result.status===400||result.status===409){
    const existing=await request(url(key),{method:'GET',redirect:'manual',headers:auth});
    if(existing.ok){
     const saved=await existing.arrayBuffer();
     if(saved.byteLength===data.length&&await sha(saved)===key.split('/').at(-1))return;
    }
   }
   throw Error('QPay storage write failed');
  },
  async get(key){
   if(!qpayKey.test(key))return null;
   const r=await request(url(key),{method:'GET',redirect:'manual',headers:auth});
   if(!r.ok){if(await missing(r))return null;throw Error('QPay storage read failed');}
   return {body:r.body};
  },
  async delete(key){
   if(!qpayKey.test(key))throw Error('Invalid QPay storage object');
   const r=await request(bucket,{method:'DELETE',redirect:'manual',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({prefixes:[key+'.mgarden']})});
   if(!r.ok&&!(await missing(r)))throw Error('QPay storage delete failed');
  }
 };
}

const prices=[39900,79900,149900], max=4800000,recoveryLimit=120000;
const capacityBytes=e=>{const v=String(e.QPAY_CAPACITY_BYTES??'');if(!/^[1-9]\d{0,9}$/.test(v))return null;const n=Number(v);return n>=max*2&&n<=1000000000?n:null;};
const HEX=/^[a-f0-9]{64}$/;
const magic=new TextEncoder().encode('MGGIFT01');
const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof v==='string'?new TextEncoder().encode(v):v)),x=>x.toString(16).padStart(2,'0')).join('');
const match=x=>typeof x==='string'&&HEX.test(x);
const objectKey=r=>'qpay/'+r.code+'/'+(r.asset_revision?'v'+r.asset_revision+'/':'')+r.payload_hash;
const planKey=b=>b.tier===2?(b.plan===undefined?'days30':typeof b.plan==='string'&&Object.hasOwn(QPAY_PREMIUM_PLANS,b.plan)?b.plan:false):b.plan===undefined?null:false;
const giftUntil=r=>r.ready_at&&r.gift_plan&&QPAY_PREMIUM_PLANS[r.gift_plan]?.days?r.ready_at+QPAY_PREMIUM_PLANS[r.gift_plan].days*86400000:null;
const reservedSlots="COALESCE(SUM(CASE WHEN gift_plan='lifetime' THEN 3 ELSE 2 END),0)";

const envelope=(s,limit)=>{
 if(typeof s!=='string'||s.length<48||s.length>limit||! /^(?:[A-Za-z0-9+/]+={0,2})$/.test(s))return null;
 try{const b=Uint8Array.from(atob(s),x=>x.charCodeAt(0));return b.length>=36&&magic.every((v,i)=>v===b[i])?b:null}catch{return null}
};
const call=(e,sql,...args)=>e.GARDEN_DB.prepare(sql).bind(...args);
const find=(e,h)=>call(e,'SELECT * FROM qpay_orders WHERE token_hash=?',h).first();
const json=(v,s=200,h={})=>Response.json(v,{status:s,headers:{...h,'Cache-Control':'no-store'}});
const usefulUrls=x=>Array.isArray(x)?x.filter(v=>v&&typeof v.name==='string'&&typeof v.link==='string'&&/^[a-z][a-z0-9+-]{1,25}:\/\//i.test(v.link)&&! /^(javascript|data|file|blob|chrome|intent|ftp):/i.test(v.link)).slice(0,24).map(v=>({name:v.name.slice(0,60),link:v.link.slice(0,2500)})):[];
function qpayPreview({now,getProvider,telegram,admit}){
 async function notify(e,row){
  if(!row.paid||row.tg_state!==0)return;
  const claimed=await call(e,'UPDATE qpay_orders SET tg_state=1 WHERE token_hash=? AND tg_state=0 AND paid IS NOT NULL',row.token_hash).run();
  if(claimed.meta.changes!==1)return;
  try{await telegram(e,row);await call(e,'UPDATE qpay_orders SET tg_state=2 WHERE token_hash=? AND tg_state=1',row.token_hash).run();}
  catch{await call(e,'UPDATE qpay_orders SET tg_state=3 WHERE token_hash=? AND tg_state=1',row.token_hash).run();}
 }
 // 1=unconfirmed send (e.g. interrupted request), 3=failed; inspect manually, never blindly duplicate.
 async function verify(e,row){
  if(!row.invoice||row.paid)return row;
  const p=await getProvider(e).check(row.invoice),paid=Date.parse(p.paidAt);
  if(p.invoiceId!==row.invoice||p.amount!==row.amount||!['OPEN','PAID','EXPIRED'].includes(p.status))throw Error('invoice mismatch');
  if(p.status==='PAID'){
   if(!Number.isFinite(paid)||paid<row.created-1000||paid>row.expires||paid>now()+60000)throw Error('timestamp mismatch');
   await call(e,'UPDATE qpay_orders SET paid=? WHERE token_hash=? AND invoice=? AND amount=? AND paid IS NULL',paid,row.token_hash,row.invoice,row.amount).run();
   return find(e,row.token_hash);
  }
  return row;
 }
 const show=(r,includeRecovery=false)=>({
  ok:true,code:r.code,tier:r.tier,amount:r.amount,plan:r.gift_plan,revision:r.asset_revision,
  giftExpiresAt:giftUntil(r),giftExpired:giftUntil(r)!=null&&giftUntil(r)<=now(),
  canReplace:r.tier===2&&r.gift_plan==='lifetime'&&!!r.ready&&!!r.paid&&r.storage_released_at==null,
  retirementPending:!!r.retired_hash,
  status:r.paid?'paid':r.expires<=now()?'expired':'pending',ready:!!r.ready,expiresAt:r.expires,
  qr:r.paid||r.expires<=now()?null:r.qr,urls:r.paid||r.expires<=now()?[]:JSON.parse(r.urls||'[]'),
  ...(includeRecovery&&r.paid&&!r.ready&&r.recovery_cipher?{recovery:r.recovery_cipher}:{})
 });
 async function retire(e,store,row){
  if(!row.retired_hash||!store.delete||row.retired_revision==null||row.retired_revision>=row.asset_revision)return row;
  try{
   await store.delete(objectKey({...row,asset_revision:row.retired_revision,payload_hash:row.retired_hash}));
   await call(e,'UPDATE qpay_orders SET retired_hash=NULL,retired_revision=NULL WHERE token_hash=? AND retired_hash=? AND retired_revision=? AND asset_revision>?',row.token_hash,row.retired_hash,row.retired_revision,row.retired_revision).run();
   return await find(e,row.token_hash);
  }catch{return row}
 }
 return {
 async fetch(req,e,ctx={}){
  const p=new URL(req.url).pathname;
  if(!p.startsWith('/garden/qpay/'))return null;
  if(!['/garden/qpay/begin','/garden/qpay/status','/garden/qpay/upload','/garden/qpay/replace','/garden/qpay/gift'].includes(p))return json({ok:false},404);
  const o=req.headers.get('Origin'),h={'Access-Control-Allow-Origin':o&&o===e.QPAY_ORIGIN?o:'null','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'};
  const reply=(v,s)=>json(v,s,h);
  if(e.QPAY_PREVIEW!=='enabled'||!e.QPAY_ORIGIN||!e.GARDEN_DB)return reply({ok:false},404);
  const store=e.QPAY_GIFT_STORAGE==='supabase'?qpaySupabaseStore(e):e.QPAY_GIFTS;
  if(!store)return reply({ok:false},404);
  if(o!==e.QPAY_ORIGIN)return reply({ok:false},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:h});
  if(req.method!=='POST'||!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return reply({ok:false},405);
  if(!req.body)return reply({ok:false},400);
  try{
   let size=0,parts=[];const lim=(p.endsWith('/upload')||p.endsWith('/replace'))?6450000:p.endsWith('/begin')?recoveryLimit+2048:4096;
   const reader=req.body.getReader();while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>lim){await reader.cancel();return reply({ok:false},413);}parts.push(value);}
   const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
   const b=JSON.parse(new TextDecoder().decode(bytes));
   if(p.endsWith('/gift')){
    if(!match(b.share))return reply({ok:false},400);
    const shareHash=await digest(b.share);
    const readGift=()=>call(e,'SELECT code,payload_hash,asset_revision,gift_plan,ready_at FROM qpay_orders WHERE share_hash=? AND paid IS NOT NULL AND ready=1 AND storage_released_at IS NULL',shareHash).first();
    let r=await readGift();
    if(!r)return reply({ok:false},404);
    if(giftUntil(r)!=null&&giftUntil(r)<=now())return reply({ok:false,reason:'gift_expired'},410);
    let object=await store.get(objectKey(r));
    if(!object&&r.asset_revision===0)object=await store.get(r.code);
    if(!object){const next=await readGift();if(next&&next.asset_revision>r.asset_revision)object=await store.get(objectKey(next));}
    return object?new Response(object.body,{headers:{...h,'Cache-Control':'no-store','Content-Type':'application/octet-stream'}}):reply({ok:false},503);
   }
   if(!match(b.token))return reply({ok:false},400);
   const th=await digest(b.token);let row=await find(e,th);
   if(p.endsWith('/begin')){
    if(!match(b.share)||!Number.isInteger(b.tier)||!prices[b.tier])return reply({ok:false},400);
    if(!row&&b.share===b.token)return reply({ok:false},400);
    const plan=planKey(b);if(plan===false)return reply({ok:false,reason:'invalid_plan'},400);
    const amount=plan?QPAY_PREMIUM_PLANS[plan].amount:prices[b.tier];
    if(b.recovery!==undefined&&!envelope(b.recovery,recoveryLimit))return reply({ok:false},400);
    const sh=await digest(b.share);
    if(row?.storage_released_at!=null)return reply({ok:false,reason:'order_reconciled'},409);
    if(!row?.invoice&&(b.consent!==true||b.consentVersion!==QPAY_CONSENT_VERSION))return reply({ok:false,reason:'consent_required'},400);
    if(!row?.invoice){
     const capacity=capacityBytes(e);
     if(capacity==null||capacity<max*(plan==='lifetime'?3:2))return reply({ok:false,reason:row?'capacity_reserved':'capacity_unreserved'},503);
     if(!await admit(e,req,b,th,now()))return reply({ok:false,reason:'admission_required'},429);
    }
    if(!row){
     const budget=capacityBytes(e);
     if(budget==null)return reply({ok:false,reason:'capacity_unreserved'},503);
     // D1 serializes this one SQL write. A separate SELECT followed by INSERT
     // could allow two buyers to take the same final reservation.
     await call(e,`INSERT INTO qpay_orders(token_hash,code,share_hash,amount,tier,created,recovery_cipher,consent_version,gift_plan)
       SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT ${reservedSlots} FROM qpay_orders WHERE storage_released_at IS NULL) + ? <= ?
       ON CONFLICT(token_hash) DO NOTHING`,th,'QMG-'+crypto.randomUUID().replaceAll('-',''),sh,amount,b.tier,now(),b.recovery??null,QPAY_CONSENT_VERSION,plan,plan==='lifetime'?3:2,Math.floor(budget/max)).run();
     row=await find(e,th);
     if(!row)return reply({ok:false,reason:'capacity_unreserved'},503);
    }
    if(row.share_hash!==sh||row.tier!==b.tier||((row.gift_plan??null)!==plan&&!(row.invoice&&row.gift_plan==null&&b.plan===undefined))||(b.recovery!==undefined&&row.recovery_cipher!==b.recovery&&!row.ready))return reply({ok:false},409);
    if(!row.invoice){
     const budget=capacityBytes(e);
     if(budget==null)return reply({ok:false,reason:'capacity_reserved'},503);
     const reserved=await call(e,`SELECT ${reservedSlots} AS n FROM qpay_orders WHERE storage_released_at IS NULL`).first();
     if(!reserved||reserved.n>Math.floor(budget/max))return reply({ok:false,reason:'capacity_reserved'},503);
     if(!row.consent_version)await call(e,'UPDATE qpay_orders SET consent_version=? WHERE token_hash=? AND consent_version IS NULL',QPAY_CONSENT_VERSION,th).run();
     const inv=await getProvider(e).create(row.code,row.amount), exp=Date.parse(inv.expiresAt);
     if(typeof inv.invoiceId!=='string'||! /^[A-Za-z0-9_-]{8,128}$/.test(inv.invoiceId)||inv.amount!==row.amount||!Number.isFinite(exp)||exp<=now()||exp>now()+25*3600000)throw Error('invalid invoice');
     const qr=typeof inv.qrImage==='string'&&/^[A-Za-z0-9+/=]{64,300000}$/.test(inv.qrImage)?inv.qrImage:null;
     await call(e,'UPDATE qpay_orders SET invoice=?,expires=?,qr=?,urls=? WHERE token_hash=? AND invoice IS NULL',inv.invoiceId,exp,qr,JSON.stringify(usefulUrls(inv.urls)),th).run();
     row=await find(e,th);if(row.invoice!==inv.invoiceId)throw Error('invoice conflict');
    }
   }
   if(!row?.invoice)return reply({ok:false},404);
   if(p.endsWith('/begin')||p.endsWith('/status')){
    row=await verify(e,row);if(ctx.waitUntil)ctx.waitUntil(notify(e,row));else await notify(e,row);
    return reply(show(row,p.endsWith('/status')));
   }
   if(p.endsWith('/replace')){
    if(!row.paid||!row.ready||row.storage_released_at!=null||row.tier!==2||row.gift_plan!=='lifetime'||!store.delete)return reply({ok:false},403);
    if(!match(b.share)||row.share_hash!==await digest(b.share))return reply({ok:false},403);
    if(b.consentVersion!==QPAY_CONSENT_VERSION||b.consent!==true)return reply({ok:false,reason:'consent_required'},400);
    if(!Number.isSafeInteger(b.revision)||b.revision<0||b.revision>=999999999)return reply({ok:false},400);
    const data=envelope(b.cipher,6400000);if(!data||data.length>max)return reply({ok:false},400);
    const sha=await digest(data);
    if(row.asset_revision===b.revision+1&&row.payload_hash===sha)return reply(show(await retire(e,store,row)));
    if(row.asset_revision!==b.revision)return reply({ok:false,reason:'stale_revision'},409);
    if(row.payload_hash===sha)return reply(show(await retire(e,store,row)));
    if(row.retired_hash){row=await retire(e,store,row);if(row.retired_hash)return reply({ok:false,reason:'retirement_pending'},503);}
    // A single staged hash per revision keeps failed/uncertain writes within the
    // reserved extra slot; another payload cannot overwrite or escape it.
    await call(e,'UPDATE qpay_orders SET staged_hash=? WHERE token_hash=? AND asset_revision=? AND staged_hash IS NULL AND retired_hash IS NULL AND storage_released_at IS NULL',sha,th,b.revision).run();
    row=await find(e,th);
    if(row.asset_revision===b.revision+1&&row.payload_hash===sha)return reply(show(await retire(e,store,row)));
    if(row.asset_revision!==b.revision)return reply({ok:false,reason:'stale_revision'},409);
    if(row.staged_hash!==sha)return reply({ok:false,reason:'replacement_pending'},409);
    await store.put(objectKey({...row,asset_revision:b.revision+1,payload_hash:sha}),data,{httpMetadata:{contentType:'application/octet-stream'}});
    await call(e,'UPDATE qpay_orders SET retired_hash=payload_hash,retired_revision=asset_revision,payload_hash=?,asset_revision=asset_revision+1,staged_hash=NULL WHERE token_hash=? AND asset_revision=? AND staged_hash=? AND retired_hash IS NULL AND paid IS NOT NULL AND ready=1 AND gift_plan=\'lifetime\' AND storage_released_at IS NULL',sha,th,b.revision,sha).run();
    row=await find(e,th);
    if(row.asset_revision!==b.revision+1||row.payload_hash!==sha)return reply({ok:false,reason:'stale_revision'},409);
    return reply(show(await retire(e,store,row)));
   }
   if(!p.endsWith('/upload'))return reply({ok:false},404);
   if(!row.paid||row.storage_released_at!=null)return reply({ok:false},403);
   if(!match(b.share)||row.share_hash!==await digest(b.share))return reply({ok:false},400);
   const data=envelope(b.cipher,6400000);
   if(!data||data.length>max)return reply({ok:false},400);
   const sha=await digest(data);
   if(row.ready)return row.payload_hash===sha?reply(show(row)):reply({ok:false},409);
   // At most two immutable candidates (original and one recovery). We
   // reserve both up front, including storage whose write ACK was lost.
   await call(e,'UPDATE qpay_orders SET initial_first_hash=? WHERE token_hash=? AND paid IS NOT NULL AND ready=0 AND initial_first_hash IS NULL',sha,th).run();
   row=await find(e,th);
   if(row.ready)return row.payload_hash===sha?reply(show(row)):reply({ok:false},409);
   async function publish(candidate){
    await call(e,'UPDATE qpay_orders SET ready=1,payload_hash=?,recovery_cipher=NULL,ready_at=? WHERE token_hash=? AND paid IS NOT NULL AND ready=0 AND (initial_first_hash=? OR initial_alt_hash=?)',candidate,now(),th,candidate,candidate).run();
    return await find(e,th);
   }
   if(row.initial_first_hash!==sha){
    const original=await store.get(objectKey({...row,payload_hash:row.initial_first_hash}));
    if(original){row=await publish(row.initial_first_hash);return reply(show(row));}
    await call(e,'UPDATE qpay_orders SET initial_alt_hash=? WHERE token_hash=? AND paid IS NOT NULL AND ready=0 AND initial_alt_hash IS NULL',sha,th).run();
    row=await find(e,th);
    if(row.ready)return row.payload_hash===sha?reply(show(row)):reply({ok:false},409);
    if(row.initial_alt_hash!==sha){
     const alternate=await store.get(objectKey({...row,payload_hash:row.initial_alt_hash}));
     if(alternate){row=await publish(row.initial_alt_hash);return reply(show(row));}
     return reply({ok:false,reason:'initial_recovery_pending'},409);
    }
   }
   const key=objectKey({...row,payload_hash:sha});
   await store.put(key,data,{httpMetadata:{contentType:'application/octet-stream'}});
   row=await publish(sha);
   if(row.payload_hash!==sha){
    if(store.delete)await store.delete(key).catch(()=>{});
    return reply({ok:false},409);
   }
   return reply(show(await find(e,th)));
  }catch{return reply({ok:false},502);}
 },
 async scheduled(e){
  if(e.QPAY_PREVIEW!=='enabled'||!e.GARDEN_DB)return;
  const {results}=await call(e,'SELECT * FROM qpay_orders WHERE (paid IS NULL AND invoice IS NOT NULL AND expires>=?) OR (paid IS NOT NULL AND tg_state=0) ORDER BY created LIMIT 30',now()-86400000).all();
  for(const row of results)try{await notify(e,await verify(e,row));}catch{}
 }
 };
}

const qaGift=(()=>{
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const LIMIT=45*1024*1024;
const magic=enc.encode('MGGIFT01');
const toCode=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
function fromCode(s){s=s.trim();if(!/^[A-Za-z0-9_-]{43}$/.test(s))throw Error('Код буруу байна.');return Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0))}
async function seal(model,existingCode){const raw=enc.encode(JSON.stringify(model));if(raw.length>LIMIT-40)throw Error('Зургийн нийт хэмжээ хэтэрсэн.');const key=existingCode?fromCode(existingCode):crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));const k=await crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt']);const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic},k,raw);return {bytes:new Blob([magic,iv,cipher],{type:'application/octet-stream'}),code:toCode(key)}}
async function unseal(bytes,code){if(bytes.byteLength<36||bytes.byteLength>LIMIT)throw Error('Файлын хэмжээ буруу.');const a=new Uint8Array(bytes);if(!magic.every((b,i)=>a[i]===b))throw Error('Файлын төрөл буруу.');const k=await crypto.subtle.importKey('raw',fromCode(code),'AES-GCM',false,['decrypt']);const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:a.slice(8,20),additionalData:magic},k,a.slice(20));const m=JSON.parse(dec.decode(raw));if(!Number.isInteger(m.tier)||m.tier<0||m.tier>2||typeof m.names!=='string'||m.names.length>80||typeof m.letter!=='string'||m.letter.length>2000||(m.letters!==undefined&&(!Array.isArray(m.letters)||m.letters.length>[5,8,10][m.tier]||m.letters.some(x=>typeof x!=='string'||!x.trim()||x.length>2000)))||!/^\d{4}-\d{2}-\d{2}$/.test(m.since)||!Array.isArray(m.memories)||!m.memories.length||m.memories.length>[20,50,100][m.tier]||m.memories.some(x=>typeof x.imageUrl!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.imageUrl)))throw Error('Цэцэрлэгийн өгөгдөл буруу.');return m}
function giftUrl(signed){const u=new URL(signed);if(u.origin!=='https://vsvmjwgkkkpocteoiaup.supabase.co'||!u.pathname.startsWith('/storage/v1/object/sign/garden-delivery/')||!u.searchParams.get('token'))throw Error('garden-delivery сангийн Signed URL оруулна уу.');return 'https://dursamj.online/#gift='+encodeURIComponent(u.href)}

return {seal,unseal};})();
const QA_SCHEMA="CREATE TABLE IF NOT EXISTS qpay_orders (\n token_hash TEXT PRIMARY KEY,\n code TEXT NOT NULL UNIQUE,\n share_hash TEXT NOT NULL UNIQUE,\n amount INTEGER NOT NULL,\n tier INTEGER NOT NULL,\n created INTEGER NOT NULL,\n invoice TEXT UNIQUE,\n expires INTEGER,\n paid INTEGER,\n qr TEXT,\n urls TEXT,\n recovery_cipher TEXT,\n consent_version TEXT,\n gift_plan TEXT,\n ready_at INTEGER,\n initial_first_hash TEXT,\n initial_alt_hash TEXT,\n asset_revision INTEGER NOT NULL DEFAULT 0,\n staged_hash TEXT,\n retired_hash TEXT,\n retired_revision INTEGER,\n storage_released_at INTEGER,\n payload_hash TEXT,\n ready INTEGER NOT NULL DEFAULT 0,\n tg_state INTEGER NOT NULL DEFAULT 0\n);\nCREATE INDEX IF NOT EXISTS qpay_capacity_held ON qpay_orders(token_hash) WHERE storage_released_at IS NULL;\n";
// Bundle-only source. All provider effects are in-memory/D1 mocks.
const QA_RUN='REPLACE_WITH_16_LOWERCASE_HEX';
const QA_AUTH_SHA256='REPLACE_WITH_64_LOWERCASE_SHA256_HEX';
const QA_ORIGIN='https://isolated-qpay-qa.invalid';
const qaNoStore={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'};
const qaJson=(x,code=200)=>Response.json(x,{status:code,headers:qaNoStore});
const qaHash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('');
const qaEqual=(a,b)=>a.length===b.length&&[...a].reduce((n,c,i)=>n|(c.charCodeAt(0)^b.charCodeAt(i)),0)===0;
const qaKeys=/^qpay\/QMG-[a-f0-9]{32}\/(?:v[1-9][0-9]{0,8}\/)?[a-f0-9]{64}$/;
const qaHex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),i=>i.toString(16).padStart(2,'0')).join('');
function qaBind(db,sql,...args){return db.prepare(sql).bind(...args);}
const qaExpect=(x,msg)=>{if(!x)throw Error(msg);};
const qaDay=86400000;
const qaFile64=async result=>{
 const bytes=new Uint8Array(await result.bytes.arrayBuffer());
 let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(str);
};
// Genuine 1×1 synthetic JPEG; opaque comment segments make the complete
// image a valid, deterministic multi-megabyte upload without real photos.
function qaLargeImage(){
 const base=Uint8Array.from(atob('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABELDA8MChEPDg8TEhEUGSobGRcXGTMkJh4qPDU/Pjs1OjlDS2BRQ0daSDk6U3FUWmNma2xrQFB2fnRofWBpa2f/2wBDARITExkWGTEbGzFnRTpFZ2dnZ2dnZ2dnZ2dnZ2dnZ2dnZ2dnZ2dnZ2dnZ2dnZ2dnZ2dnZ2dnZ2dnZ2dnZ2dnZ2f/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCWAenv/9k='),x=>x.charCodeAt());
 const target=3373400, out=new Uint8Array(target);let pos=20;
 out.set(base.subarray(0,20));
 while(target-pos-(base.length-20)>0){
  const remaining=target-pos-(base.length-20);
  const n=Math.min(65000,remaining);if(n<4)throw Error('qa_synthetic_jpeg_marker');
  out.set([255,254,(n-2)>>8,(n-2)&255],pos);
  out.fill(81,pos+4,pos+n);
  pos+=n;
 }
 out.set(base.subarray(20),pos);
 let packed='';for(let i=0;i<out.length;i+=8192)packed+=String.fromCharCode(...out.subarray(i,i+8192));
 return 'data:image/jpeg;base64,'+btoa(packed);
}
function qaEnv(e,lane){
 const primary=e.GARDEN_DB||e.PILOT_DB;
 // Fixed audited identifier; no request data is interpolated except an allowlisted lane.
 const root='qa_qpay_'+QA_RUN+'_'+lane;
 const tab=root+'_orders', ledger=root+'_objects', guard=root+'_guard', report=root+'_result';
 const keyPrefix='__qa_qpay_'+QA_RUN+'/'+lane+'/';
 const qs=(sql,...p)=>qaBind(primary,sql,...p);
 const isolatedDb={prepare(sql){return primary.prepare(sql.replace(/\bqpay_orders\b/g,tab));}};
 const ready=!!primary&&!!e.SUPABASE_URL&&!!e.SUPABASE_SERVICE_ROLE_KEY;
 if(!ready)return null;
 const supOrigin=new URL(e.SUPABASE_URL).origin;
 const buck='/storage/v1/object/garden-delivery';
 const qaRequest=async (input,opts)=>{
  const u=new URL(input);
  if(u.origin!==supOrigin||u.search||u.hash)throw Error('storage_scope');
  if(opts.method==='DELETE'){
   if(u.pathname!==buck)throw Error('delete_scope');
   const {prefixes}=JSON.parse(opts.body);
   if(!Array.isArray(prefixes)||prefixes.length!==1||!prefixes[0].endsWith('.mgarden')||!qaKeys.test(prefixes[0].slice(0,-8)))throw Error('delete_key');
   return fetch(u,{...opts,body:JSON.stringify({prefixes:[keyPrefix+prefixes[0]]})});
  }
  if(!['POST','GET'].includes(opts.method)||!u.pathname.startsWith(buck+'/'))throw Error('object_scope');
  const key=decodeURIComponent(u.pathname.slice(buck.length+1));
  if(!key.endsWith('.mgarden')||!qaKeys.test(key.slice(0,-8)))throw Error('object_key');
  u.pathname=buck+'/'+keyPrefix+key;
  return fetch(u,opts);
 };
 const adapter=qpaySupabaseStore({...e,QPAY_GIFT_STORAGE:'supabase'},qaRequest);
 if(!adapter)return null;
 let writes=0,deletions=0;
 const store={
  async put(key,data,opts){
   if(!qaKeys.test(key))throw Error('unsafe_put');
   // Record before writing, including writes whose response is lost.
   await qs('INSERT OR IGNORE INTO '+ledger+'(id) VALUES(?)',key).run();
   await adapter.put(key,data,opts);writes++;
  },
  async get(key){if(!qaKeys.test(key))return null;return adapter.get(key);},
  async delete(key){if(!qaKeys.test(key))throw Error('unsafe_delete');await adapter.delete(key);deletions++;}
 };
 async function init(cleanupOnly){
  await qs('CREATE TABLE IF NOT EXISTS '+guard+' (slot INTEGER PRIMARY KEY CHECK(slot=1), busy INTEGER NOT NULL DEFAULT 0,started_at INTEGER)').run();
  await qs('INSERT OR IGNORE INTO '+guard+'(slot) VALUES (1)').run();
  const ms=Date.now();const claimed=await qs('UPDATE '+guard+' SET busy=1,started_at=? WHERE slot=1 AND (busy=0 OR (?=1 AND started_at<?))',ms,cleanupOnly?1:0,ms-300000).run();
  return claimed.meta.changes===1;
 }
 async function create(){
  await qs('CREATE TABLE IF NOT EXISTS '+ledger+' (id TEXT PRIMARY KEY)').run();
  const stmts=QA_SCHEMA.split(';').map(x=>x.trim()).filter(Boolean);
  for(const sql of stmts)await isolatedDb.prepare(sql.replace(/\bqpay_capacity_held\b/g,root+'_capacity')).run();
 }
 async function drop(){
  // Exact ledger from this run only. No prefix-list/batch sweep of live bucket.
  let keys=[];
  try{({results:keys}=await qs('SELECT id FROM '+ledger).all());}catch(err){if(!String(err).includes('no such table'))throw err}
  for(const {id} of keys){
   if(!qaKeys.test(id))throw Error('bad_ledger_key');
   await adapter.delete(id);
   if(await adapter.get(id)!==null)throw Error('cleanup_object_still_present');
  }
  for(const table of [tab,ledger,guard])await qs('DROP TABLE IF EXISTS '+table).run();
  const left=await qs('SELECT COUNT(*) AS count FROM sqlite_master WHERE type=\'table\' AND name IN (?,?,?)',tab,ledger,guard).first();
  qaExpect(left?.count===0,'cleanup_tables_still_present');
  return keys.length;
 }
 async function claimRun(){
  await qs('CREATE TABLE IF NOT EXISTS '+report+' (slot INTEGER PRIMARY KEY CHECK(slot=1), started_at INTEGER NOT NULL, result_json TEXT)').run();
  return (await qs('INSERT OR IGNORE INTO '+report+'(slot,started_at) VALUES (1,?)',Date.now()).run()).meta.changes===1;
 }
 async function result(){
  try{return await qs('SELECT started_at,result_json FROM '+report+' WHERE slot=1').first();}
  catch(err){if(String(err).includes('no such table'))return null;throw err}
 }
 async function saveResult(body){
  await qs('UPDATE '+report+' SET result_json=? WHERE slot=1',JSON.stringify(body)).run();
 }
 async function purgeResult(){
  await qs('DROP TABLE IF EXISTS '+report).run();
  return !(await qs('SELECT 1 AS found FROM sqlite_master WHERE type=\'table\' AND name=?',report).first());
 }
 return {init,create,drop,claimRun,result,saveResult,purgeResult,store,isolatedDb,stats:()=>({writes,deletions})};
}
async function qaRun(iso,lane){
 let ts=Date.now(),pays=0;const invoices=new Map(), notices=new Map();
 const mock={create(code,amount){
  if(!invoices.has(code))invoices.set(code,{amount,time:ts,paid:null,id:'mock_'+code.slice(4)});
  const a=invoices.get(code);qaExpect(a.amount===amount,'mock_idempotency_collision');
  return {invoiceId:a.id,amount,expiresAt:new Date(a.time+qaDay).toISOString(),qrImage:'A'.repeat(64),urls:[]};
 },check(id){const a=[...invoices.values()].find(x=>x.id===id);qaExpect(a,'mock_no_invoice');
  return {invoiceId:id,amount:a.amount,status:a.paid?'PAID':ts>=a.time+qaDay?'EXPIRED':'OPEN',paidAt:a.paid?new Date(a.paid).toISOString():null};}};
 const engine=qpayPreview({now:()=>ts,getProvider:()=>mock,telegram:async(_,r)=>{notices.set(r.code,1+(notices.get(r.code)||0));},admit:async()=>true});
 const cfg={QPAY_ORIGIN:QA_ORIGIN,QPAY_PREVIEW:'enabled',QPAY_CAPACITY_BYTES:'14400000',GARDEN_DB:iso.isolatedDb,QPAY_GIFTS:iso.store};
 const post=(route,p)=>engine.fetch(new Request(QA_ORIGIN+'/garden/qpay/'+route,{method:'POST',headers:{Origin:QA_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify(p)}),cfg);
 const token=qaHex(32), share=qaHex(32), role={token,share};
 const plan=lane==='run7'?'days7':(lane==='run30'||lane==='runlarge')?'days30':'lifetime';
 const days=plan==='days7'?7:30;
 const sample={tier:2,names:'SYNTHETIC QA',letter:'No real customer data',since:'2026-01-01',memories:[{imageUrl:'data:image/jpeg;base64,AA==',title:'test-old'}]};
 const large=lane==='runlarge';
 const shipped=large?{...sample,memories:[{...sample.memories[0],imageUrl:qaLargeImage()}]}:sample;
 const initial=await qaGift.seal(shipped), backup=await qaFile64(initial);
 if(large)qaExpect(initial.bytes.size>=4450000&&initial.bytes.size<=4550000,'qa_large_fixture_out_of_range');
 const metadata=large?await qaFile64(await qaGift.seal(sample,initial.code)):backup;
 const terms={consent:true,consentVersion:QPAY_CONSENT_VERSION};
 const entry={...role,tier:2,plan,...terms,recovery:metadata};
 const created=await (await post('begin',entry)).json();
 qaExpect(created.ok&&created.status==='pending'&&created.amount===QPAY_PREMIUM_PLANS[plan].amount,'plan_or_price');
 const dup=await (await post('begin',entry)).json();
 qaExpect(dup.ok&&dup.code===created.code&&invoices.size===1,'duplicate_invoice');
 qaExpect((await post('upload',{...role,cipher:backup})).status===403,'unpaid_upload_was_allowed');
 qaExpect((await post('gift',{share})).status===404,'unpaid_gift_visible');
 if(plan==='lifetime'){
  const out=await post('begin',{...entry,token:qaHex(32),share:qaHex(32)});
  qaExpect(out.status===503&&invoices.size===1,'capacity_not_held');
 }
 invoices.get(created.code).paid=ts;pays++;
 const settled=await (await post('status',{token})).json();
 qaExpect(settled.ok&&settled.status==='paid'&&!settled.ready&&settled.recovery===metadata,'settlement_or_recovery');
 qaExpect((await post('gift',{share})).status===404,'unfinished_gift_visible');
 ts+=2*qaDay;
 const upload=await (await post('upload',{...role,cipher:backup})).json();
 qaExpect(upload.ok&&upload.ready,'storage_or_ready');
 const view=async()=>qaGift.unseal(await (await post('gift',{share})).arrayBuffer(),initial.code);
 qaExpect((await view()).memories[0].title==='test-old','private_storage_roundtrip');
 if(plan==='lifetime'){
  ts+=365*qaDay;
  const changed=await qaGift.seal({...sample,memories:[{...sample.memories[0],title:'test-new'}]},initial.code);
  const replace={...role,revision:0,cipher:await qaFile64(changed),...terms};
  qaExpect((await post('replace',{...replace,token:share})).status===404,'recipient_can_edit');
  const updated=await (await post('replace',replace)).json();
  qaExpect(updated.ok&&updated.revision===1&&!updated.retirementPending&&updated.giftExpiresAt===null,'swap_or_retire');
  qaExpect((await view()).memories[0].title==='test-new','same_link_replacement');
  const again=await (await post('replace',replace)).json();qaExpect(again.ok&&again.revision===1,'duplicate_replacement');
 }else{
  const readyNow=ts;
  qaExpect(upload.giftExpiresAt===readyNow+days*qaDay,'wrong_expiry_anchor');
  ts=upload.giftExpiresAt-1;qaExpect((await post('gift',{share})).status===200,'early_expiry');
  ts+=1;qaExpect((await post('gift',{share})).status===410,'late_expiry');
 }
 qaExpect(notices.get(created.code)===1&&invoices.size===1&&pays===1,'duplicate_paid_side_effect');
 return {plan,amount:created.amount,mockInvoices:invoices.size,mockPaid:pays,mockNotices:notices.size,expiryFromReady:plan!=='lifetime',ownerReplacement:plan==='lifetime',privateStorageRoundtrip:true,testCiphertextBytes:initial.bytes.size,...iso.stats()};
}
export default {async fetch(req,e,ctx){
 if(!/^[a-f0-9]{16}$/.test(QA_RUN)||! /^[a-f0-9]{64}$/.test(QA_AUTH_SHA256))return qaJson({ok:false},404);
 const path=new URL(req.url).pathname.split('/');
 if(req.method!=='GET'||path.length!==5||path[1]!=='__qpay_qa_'+QA_RUN||!['run7','run30','runlife','runlarge'].includes(path[2])||! /^[a-f0-9]{64}$/.test(path[3])||!['run','result','cleanup'].includes(path[4])||!qaEqual(await qaHash(path[3]),QA_AUTH_SHA256))return qaJson({ok:false},404);
 const lane=path[2],action=path[4];
 try{
  const iso=qaEnv(e,lane);if(!iso)return qaJson({ok:false,error:'staging_bindings_missing'},503);
  const outcome=async()=>{
   const row=await iso.result();
   if(!row)return qaJson({ok:false,error:'not_started'},404);
   if(!row.result_json)return qaJson({ok:false,state:'running',read:'result'},202);
   const body=JSON.parse(row.result_json);
   return qaJson(body,body.ok?200:502);
  };
  if(action==='result')return outcome();
  if(action==='cleanup'){
   const row=await iso.result();
   if(row&&!row.result_json&&row.started_at>Date.now()-300000)return qaJson({ok:false,error:'still_running'},409);
   if(row?.result_json){
    const body=JSON.parse(row.result_json);
    if(body.cleanup?.ok===true){
     const cleared=await iso.purgeResult();
     return qaJson({ok:cleared,cleanupVerified:cleared,resultPurged:cleared},cleared?200:502);
    }
   }
   if(!await iso.init(true))return qaJson({ok:false,error:'run_busy_or_previous_failed'},409);
   const orphanKeysProcessed=await iso.drop();
   const cleared=await iso.purgeResult();
   return qaJson({ok:cleared,orphanKeysProcessed,cleanupVerified:cleared,resultPurged:cleared},cleared?200:502);
  }
  if(!await iso.claimRun())return outcome();
  const work=async()=>{
   let result,error,cleanup;let own=false;
   try{
    own=await iso.init(false);
    if(!own)throw Error('scope_already_used');
    await iso.create();result=await qaRun(iso,lane);
   }catch(err){const m=String(err?.message);error=/^[a-z_]{3,60}$/.test(m)?m:'hosted_check_failed';}
   try{cleanup=own?{ok:true,orphanKeysProcessed:await iso.drop()}:{ok:false,useCleanupRoute:true};}
   catch{cleanup={ok:false,useCleanupRoute:true};}
   await iso.saveResult({ok:!error&&cleanup?.ok===true,result,error,cleanup,state:'complete'});
  };
  if(ctx?.waitUntil){ctx.waitUntil(work());return qaJson({ok:false,state:'running',read:'result'},202);}
  await work();return outcome();
 }catch{return qaJson({ok:false,error:'hosted_staging_error'},502);}
}};
