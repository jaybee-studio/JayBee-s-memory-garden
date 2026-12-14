
// Replace the existing default export with a named DursamjLegacyRuntime,
// preserving all handlers and bodies before appending this fragment.
const DursamjProductionQpay=(()=>{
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

// Durable admission for NEW invoices only. Hashes are short-lived rate-limit
// signals, not analytics. Accept the upstream client header only on a directly
// Cloudflare-proxied public Worker with no untrusted upstream Workers.
const span=900000;
const enc=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const limit=(x,ceiling)=>{const raw=String(x??'');return /^[1-9]\d{0,3}$/.test(raw)&&Number(raw)<=ceiling?Number(raw):null;};
const atom=(db,sql,...args)=>db.prepare(sql).bind(...args);
async function qpayAdmission(e,req,input,orderHash,now=Date.now(),transport=fetch){
 const total=limit(e.QPAY_NEW_INVOICES_PER_15M,300);
 const per=limit(e.QPAY_NEW_INVOICES_PER_CLIENT_15M,30);
 const secret=e.QPAY_TURNSTILE_SECRET_KEY,rateKey=e.QPAY_ADMISSION_RATE_KEY,db=e.GARDEN_DB;
 if(!total||!per||per>total||!db||typeof secret!=='string'||secret.length<16||typeof rateKey!=='string'||rateKey.length<32)return false;
 let hostname;try{const u=new URL(e.QPAY_ORIGIN);if(u.protocol!=='https:'||u.origin!==e.QPAY_ORIGIN)return false;hostname=u.hostname;}catch{return false}
 if(!/^[a-f0-9]{64}$/.test(orderHash))return false;
 const clock=Number(now);if(!Number.isSafeInteger(clock)||clock<1)return false;
 const windowId=Math.floor(clock/span);
 // Replaying the already admitted opaque order can only hit the same provider
 // idempotency key. No fresh challenge or rate slot is consumed.
 if(await atom(db,'SELECT 1 AS ok FROM qpay_invoice_admission WHERE order_hash=?',orderHash).first())return true;
 const address=req.headers.get('CF-Connecting-IP'),response=input?.challenge;
 if(!address||!/^[a-fA-F0-9:.]{3,45}$/.test(address)||typeof response!=='string'||!response||response.length>2048)return false;
 let proof;try{
  const res=await transport('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
   method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret,response}),
  });if(!res.ok)return false;proof=await res.json();
 }catch{return false}
 if(proof?.success!==true||proof.hostname!==hostname||proof.action!=='qpay_begin')return false;
 const signer=await crypto.subtle.importKey('raw',enc.encode(rateKey),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const clientHash=hex(await crypto.subtle.sign('HMAC',signer,enc.encode(windowId+':'+address.toLowerCase())));
 const proofHash=hex(await crypto.subtle.digest('SHA-256',enc.encode(response)));
 // An atomic conditional insert bounds distinct allowed order IDs across
 // concurrent clients and debounces even repeated Turnstile validation ACKs.
 await atom(db,`INSERT INTO qpay_invoice_admission(order_hash,window_id,client_hash,proof_hash)
 SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM qpay_invoice_admission WHERE window_id=?) < ?
 AND (SELECT COUNT(*) FROM qpay_invoice_admission WHERE window_id=? AND client_hash=?) < ?
 ON CONFLICT DO NOTHING`,orderHash,windowId,clientHash,proofHash,windowId,total,windowId,clientHash,per).run();
 return !!await atom(db,'SELECT 1 AS ok FROM qpay_invoice_admission WHERE order_hash=?',orderHash).first();
}

// This integration intentionally never voids or retries an uncertain receipt.
const ebarimtDtd=/^[0-9]{33}$/;
const ebarimtNames=Object.freeze(['Нандин дурсамж','Хайрын музей','Мөнхийн цэцэрлэг']);
function qpayReceiptEnabled(env){
 return env.QPAY_EBARIMT_ENABLED==='enabled' && typeof (env.QPAY_EBARIMT_API_KEY||env.VERIFY_API_KEY)==='string' && (env.QPAY_EBARIMT_API_KEY||env.VERIFY_API_KEY).length>0;
}
async function qpayReceiptTransport(env,key,payload,request=fetch){
 const response=await request('https://api.verify.mn/ebarimt/receipts',{
  method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),
  headers:{Authorization:'Bearer '+(env.QPAY_EBARIMT_API_KEY||env.VERIFY_API_KEY),'Idempotency-Key':key,'Content-Type':'application/json'},
  body:JSON.stringify(payload)
 });
 return {http:response.status,body:await response.json()};
}
async function issueQpayReceipt(env,row,reply,now,send=qpayReceiptTransport){
 if(!qpayReceiptEnabled(env))return reply({ok:false,reason:'receipt_disabled'},503);
 if(!row?.invoice||!row.paid||row.storage_released_at!=null)return reply({ok:false,reason:'receipt_not_paid'},403);
 if(!/^QMG-[a-f0-9]{32}$/.test(row.code)||!Number.isSafeInteger(row.amount)||row.amount<1||!ebarimtNames[row.tier])return reply({ok:false,reason:'receipt_unavailable'},503);
 const st=(sql,...args)=>env.GARDEN_DB.prepare(sql).bind(...args), get=()=>st('SELECT state,ddtd,first_attempt_at,attempts,attempted_at FROM qpay_ebarimt_receipts WHERE order_code=?',row.code).first();
 const started=await st("INSERT INTO qpay_ebarimt_receipts(order_code,first_attempt_at,attempted_at,state,attempts) VALUES(?,?,?,'claimed',1) ON CONFLICT(order_code) DO NOTHING",row.code,now,now).run();
 if(started.meta.changes!==1){
  const prev=await get();
  if(prev?.state==='issued')return reply({ok:true,status:'issued',ddtd:prev.ddtd});
  if(prev?.state!=='retryable')return reply({ok:false,reason:'receipt_pending'},409);
  if(now-prev.first_attempt_at>=23*3600000||prev.attempts>=2)return reply({ok:false,reason:'receipt_pending'},409);
  if(now-prev.attempted_at<30000)return reply({ok:false,reason:'receipt_retry'},503);
  const retry=await st("UPDATE qpay_ebarimt_receipts SET state='claimed',attempts=attempts+1,attempted_at=? WHERE order_code=? AND state='retryable' AND attempts=1 AND attempted_at=?",now,row.code,prev.attempted_at).run();
  if(retry.meta.changes!==1)return reply({ok:false,reason:'receipt_pending'},409);
 }
 // Exact same key AND serialized field order for the only allowed retry.
 const key=row.code+'-EBARIMT-v1';
 const payload={amount:row.amount,name:'Дурсамжийн цэцэрлэг · '+ebarimtNames[row.tier],paymentCode:'BANK_TRANSFER_QPAY'};
 let result;
 try{result=await send(env,key,payload);}catch{return reply({ok:false,reason:'receipt_pending'},409);}
 const {http,body}=result||{};
 if(http===424&&body?.code==='THIRD_PARTY'){
  const next=await st("UPDATE qpay_ebarimt_receipts SET state=CASE WHEN attempts<2 THEN 'retryable' ELSE 'held' END WHERE order_code=? AND state='claimed'",row.code).run();
  const prev=next.meta.changes?await get():null;
  return reply({ok:false,reason:prev?.state==='retryable'?'receipt_retry':'receipt_pending'},503);
 }
 const ddtd=typeof body?.ddtd==='string'&&ebarimtDtd.test(body.ddtd)?body.ddtd:null;
 if([200,201].includes(http)&&body?.status==='ISSUED'&&body?.amount===row.amount&&ddtd){
  // The durable claim already prevents another issue even if this reference write fails.
  await st("UPDATE qpay_ebarimt_receipts SET ddtd=?,state='issued' WHERE order_code=? AND state='claimed'",ddtd,row.code).run().catch(()=>{});
  const lottery=typeof body.lottery==='string'&&/^[A-Z0-9 -]{5,32}$/.test(body.lottery)?body.lottery:null;
  const qrData=typeof body.qrData==='string'&&/^[\x20-\x7e]{1,2400}$/.test(body.qrData)?body.qrData:null;
  return reply({ok:true,status:'issued',ddtd,lottery,qrData});
 }
 // No new key, no void, no request replay after uncertain ACK / conflict.
 if(http===422&&body?.code==='IDEMPOTENCY_CONFLICT'&&ddtd){
  await st("UPDATE qpay_ebarimt_receipts SET ddtd=?,state='issued' WHERE order_code=? AND state='claimed'",ddtd,row.code).run().catch(()=>{});
  return reply({ok:true,status:'issued',ddtd});
 }
 return reply({ok:false,reason:[401,402,403,409].includes(http)&&body?.code!=='IDEMPOTENCY_IN_PROGRESS'?'receipt_unavailable':'receipt_pending'},503);
}

// Verify receipt dispatch. Default disabled; mock transports remain injectable.
const emailEncoder=new TextEncoder();
const emailDecoder=new TextDecoder();
const EMAIL_CONSENT='receipt-email-v1';
const emailTtl=72*3600000;
const qpayVerifyKey=(e,scope)=>scope==='email'?(e.QPAY_EMAIL_API_KEY||e.VERIFY_API_KEY):(e.QPAY_EBARIMT_API_KEY||e.VERIFY_API_KEY);
const qpayVerifyReceiptKeyPresent=(e,scope)=>typeof qpayVerifyKey(e,scope)==='string'&&qpayVerifyKey(e,scope).startsWith('vrf_')&&qpayVerifyKey(e,scope).length>=16;
function liveQpayReceiptTransports(request=fetch){
 const send=async(e,scope,path,key,payload)=>{
  if(e.QPAY_RECEIPT_EMAIL_MODE!=='verify_live'||!qpayVerifyReceiptKeyPresent(e,scope))throw Error('Receipt adapter not enabled');
  const headers={Authorization:'Bearer '+qpayVerifyKey(e,scope)};
  const opt={method:payload?'POST':'GET',headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)};
  if(payload){headers['Content-Type']='application/json';headers['Idempotency-Key']=key;opt.body=JSON.stringify(payload);}
  const response=await request('https://api.verify.mn'+path,opt);
  return {http:response.status,body:await response.json().catch(()=>null)};
 };
 return {
  live:true,
  receipt:(e,key,payload)=>send(e,'receipt','/ebarimt/receipts',key,payload),
  email:(e,key,payload)=>send(e,'email','/email',key,payload),
  async status(e,id){
   if(!/^[A-Za-z0-9_-]{8,128}$/.test(id))throw Error('Invalid email reference');
   const r=await send(e,'email','/email/'+encodeURIComponent(id));
   if(r.http!==200||r.body?.requestId!==id||!['QUEUED','SENT','FAILED'].includes(r.body.status))throw Error('Unconfirmed email status');
   return r.body.status;
  }
 };
}
// Provider balance is not guessed or refreshed by initiating a paid action.
// Short-lived operator-read balance attestation gates *new* orders only.
async function qpayReceiptAdmissionHealthy(e,transports,now){
 if(!transports?.live)return true;
 const v=String(e.QPAY_RECEIPT_BALANCE_MNT??''),time=String(e.QPAY_RECEIPT_BALANCE_CHECKED_AT??'');
 if(!/^\d{1,9}$/.test(v)||!/^\d{13}$/.test(time)||+time>now||now-+time>86400000)return false;
 const {n}=await mailSql(e,"SELECT COUNT(*) AS n FROM qpay_receipt_email WHERE state IN ('waiting','processing','queued')").first();
 if(!Number.isSafeInteger(n)||+v<(n+3)*30)return false;
 // Unresolved fulfillment since the last check pauses new admissions; in-flight recovery remains enabled.
 const blocked=await mailSql(e,"SELECT 1 AS bad FROM qpay_receipt_email WHERE state='support_required' AND due>=? LIMIT 1",+time).first();
 return !blocked;
}

const mailAddress=s=> typeof s==='string'&&s.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(s)&&s.split('@')[0].length<=64&&!s.split('@')[0].split('.').includes('')&&s.split('@')[1].split('.').every(x=>x.length<=63&&!x.startsWith('-')&&!x.endsWith('-'));
const mailSql=(e,q,...a)=>e.GARDEN_DB.prepare(q).bind(...a);
const mailKey=async e=>crypto.subtle.importKey('raw',Uint8Array.from(e.QPAY_RECEIPT_EMAIL_KEY.match(/../g),x=>parseInt(x,16)),'AES-GCM',false,['encrypt','decrypt']);
const mailHex=(bytes)=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const qpayEmailCapable=(e,transports)=>(transports?.live?(e.QPAY_RECEIPT_EMAIL_MODE==='verify_live'&&qpayVerifyReceiptKeyPresent(e,'email')&&qpayVerifyReceiptKeyPresent(e,'receipt')):e.QPAY_RECEIPT_EMAIL_PREVIEW==='synthetic_only')&&e.QPAY_EBARIMT_ENABLED==='enabled'&&/^[a-f0-9]{64}$/.test(e.QPAY_RECEIPT_EMAIL_KEY||'')&&typeof transports?.receipt==='function'&&typeof transports?.email==='function'&&typeof transports?.status==='function';
function qpayEmailStatus(e,transports){
 return e.QPAY_RECEIPT_EMAIL_REQUIRED==='enabled'?(qpayEmailCapable(e,transports)?'enabled':'blocked'):'off';
}
const validQpayEmail=b=>b.receiptEmailConfirmed===b.receiptEmail&&b.receiptEmailConsent===EMAIL_CONSENT&&mailAddress(b.receiptEmail);
async function stageQpayEmail(e,row,b,now){
 // Authenticated opaque order token and immutable order code already checked.
 const old=await mailSql(e,'SELECT state,cipher,purge_at FROM qpay_receipt_email WHERE code=?',row.code).first();
 if(old)return old.state==='waiting'&&!!old.cipher&&old.purge_at>=now;
 const address=b.receiptEmail;
 if(!validQpayEmail(b))return false;
 const iv=crypto.getRandomValues(new Uint8Array(12)), key=await mailKey(e);
 const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:emailEncoder.encode(row.code)},key,emailEncoder.encode(address)));
 const r=await mailSql(e,"INSERT INTO qpay_receipt_email(code,cipher,due,purge_at) VALUES(?,?,?,?) ON CONFLICT(code) DO NOTHING",row.code,mailHex(iv)+mailHex(encrypted),now,now+emailTtl).run();
 // Concurrent requests may only reuse the first persisted destination.
 return r.meta.changes===1;
}
const emailRecipient=async(e,r)=>{
 const body=Uint8Array.from(r.cipher.match(/../g),x=>parseInt(x,16));
 return emailDecoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:body.slice(0,12),additionalData:emailEncoder.encode(r.code)},await mailKey(e),body.slice(12)));
};
async function qpayEmailJob(e,t,verify,now){
 // Bounded PII maintenance, even when creation is paused (requires migrated schema).
 if(e.QPAY_RECEIPT_EMAIL_PREVIEW!=='synthetic_only'&&e.QPAY_RECEIPT_EMAIL_MODE!=='verify_live')return;
 await mailSql(e,"UPDATE qpay_receipt_email SET cipher=NULL,state=CASE WHEN state IN ('waiting','processing') THEN 'support_required' ELSE state END WHERE code IN (SELECT code FROM qpay_receipt_email WHERE cipher IS NOT NULL AND purge_at<=? ORDER BY purge_at LIMIT 50)",now).run();
 if(!qpayEmailCapable(e,t))return;
 // Next-at ordering plus advance before provider calls prevents oldest open rows starving later paid rows.
 const {results}=await mailSql(e,`SELECT m.*,o.token_hash,o.invoice,o.amount,o.tier,o.paid,o.expires,o.created,o.storage_released_at FROM qpay_receipt_email m JOIN qpay_orders o ON o.code=m.code
 WHERE ((m.state='waiting' AND o.invoice IS NOT NULL) OR m.state='queued') AND m.due<=? AND (m.state='queued' OR m.purge_at>?) ORDER BY m.due,m.code LIMIT 4`,now,now).all();
 for(const r of results){
  const next=await mailSql(e,'UPDATE qpay_receipt_email SET due=? WHERE code=? AND state=? AND due=?',now+300000,r.code,r.state,r.due).run();
  if(next.meta.changes!==1)continue;
  if(r.state==='queued'){
   if(now>=r.purge_at){await mailSql(e,"UPDATE qpay_receipt_email SET state='support_required' WHERE code=? AND state='queued'",r.code).run();continue;}
   try{const status=await t.status(e,r.email_request_id);
    if(['SENT','FAILED','REFUNDED'].includes(status))await mailSql(e,'UPDATE qpay_receipt_email SET state=? WHERE code=? AND state=\'queued\'',status==='SENT'?'sent':'support_required',r.code).run();}catch{}
   continue;
  }
  let p;
  try{p=await verify(e,r);}catch{continue;}
  if(!p.paid||p.storage_released_at!=null)continue;
  const names=['Нандин дурсамж','Хайрын музей','Мөнхийн цэцэрлэг'];
  if(!names[p.tier]||!Number.isSafeInteger(p.amount)||p.amount<1)continue;
  const claimed=await mailSql(e,"UPDATE qpay_receipt_email SET state='processing' WHERE code=? AND state='waiting' AND cipher IS NOT NULL",r.code).run();
  if(claimed.meta.changes!==1)continue;
  const hold=async()=>mailSql(e,"UPDATE qpay_receipt_email SET state='support_required',cipher=NULL WHERE code=? AND state='processing'",r.code).run();
  try{
   const to=await emailRecipient(e,r);if(!mailAddress(to)){await hold();continue;}
   // Use the existing buyer-click claim/key so toggling modes cannot issue a second receipt.
   const unique=await mailSql(e,"INSERT INTO qpay_ebarimt_receipts(order_code,first_attempt_at,attempted_at,state,attempts) VALUES(?,?,?,'claimed',1) ON CONFLICT(order_code) DO NOTHING",r.code,now,now).run();
   if(unique.meta.changes!==1){await hold();continue;}
   const result=await t.receipt(e,r.code+'-EBARIMT-v1',{amount:p.amount,name:'Дурсамжийн цэцэрлэг · '+names[p.tier],paymentCode:'BANK_TRANSFER_QPAY'});
   const b=result?.body;
   if(![200,201].includes(result?.http)||b?.status!=='ISSUED'||b.amount!==p.amount||!/^\d{33}$/.test(b.ddtd||'')){await hold();continue;}
   await mailSql(e,"UPDATE qpay_ebarimt_receipts SET state='issued',ddtd=? WHERE order_code=? AND state='claimed'",b.ddtd,r.code).run();
   await mailSql(e,'UPDATE qpay_receipt_email SET ddtd=? WHERE code=?',b.ddtd,r.code).run();
   // Never persist these one-use fields. Round VAT only for Verify's email template.
   if(typeof b.vat!=='number'||!Number.isFinite(b.vat)||b.vat<0||b.vat>b.amount||!/^[A-Z]{2} \d{8}$/.test(b.lottery||'')||!/^\d{1,512}$/.test(b.qrData||'')||!/^\d{4}-\d\d-\d\d(?:[ T].*)?$/.test(b.date||'')){await hold();continue;}
   const send=await t.email(e,r.code+'-EBARIMT-EMAIL-v1',{to,type:'receipt.ebarimt',data:{amount:b.amount,vat:Math.round(b.vat),lottery:b.lottery,ddtd:b.ddtd,qrData:b.qrData,date:b.date.slice(0,10)}});
   if(send?.http!==202||send.body?.status!=='QUEUED'||! /^[A-Za-z0-9_-]{8,128}$/.test(send.body.requestId||'')){await hold();continue;}
   await mailSql(e,"UPDATE qpay_receipt_email SET state='queued',cipher=NULL,email_request_id=?,due=? WHERE code=? AND state='processing'",send.body.requestId,now+300000,r.code).run();
  }catch{await hold();}
 }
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
function provider(key,request=fetch){
 const call=async(suffix,opt={})=>{
  if(!key)throw Error('missing Verify secret');
  const r=await request('https://api.verify.mn/qpay/invoices'+suffix,{...opt,redirect:'manual',headers:{...opt.headers,Authorization:'Bearer '+key}});
  if(!r.ok)throw Error('provider unavailable');return r.json();
 };
 return {create:(code,amount)=>call('',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':code},body:JSON.stringify({amount,description:'JayBee Studio · '+code})}),check:id=>call('/'+encodeURIComponent(id))};
}
function qpayPreview({now=Date.now,allowLegacyCheckoutWithoutReceiptEmail=false,receiptEmailTransports=liveQpayReceiptTransports(),receiptTransport=qpayReceiptTransport,admit=qpayAdmission,getProvider=e=>provider(e.VERIFY_API_KEY),telegram=async(e,r)=>{
 if(!e.BOT_TOKEN||!e.CHAT_ID)throw Error('missing Telegram configuration');
 const response=await fetch('https://api.telegram.org/bot'+e.BOT_TOKEN+'/sendMessage',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:e.CHAT_ID,text:'Дурсамжийн цэцэрлэг · QPay төлөгдсөн ✅\nЗахиалга: '+r.code+'\nДүн: '+r.amount+'₮'})});
 const j=await response.json();if(!response.ok||j.ok!==true||String(j.result?.chat?.id)!==String(e.CHAT_ID))throw Error('Telegram rejected');
}}={}){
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
  if(!['/garden/qpay/begin','/garden/qpay/status','/garden/qpay/upload','/garden/qpay/replace','/garden/qpay/gift','/garden/qpay/receipt'].includes(p))return json({ok:false},404);
  const o=req.headers.get('Origin'),h={'Access-Control-Allow-Origin':o&&o===e.QPAY_ORIGIN?o:'null','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'};
  const reply=(v,s)=>json(v.status==='paid'?{...v,receiptAvailable:qpayReceiptEnabled(e)}:v,s,h);
  if(e.QPAY_PREVIEW!=='enabled'||!e.QPAY_ORIGIN||!e.GARDEN_DB)return reply({ok:false},404);
  const store=e.QPAY_GIFT_STORAGE==='supabase'?qpaySupabaseStore(e):e.QPAY_GIFTS;
  if(!store&&!p.endsWith('/receipt'))return reply({ok:false},404);
  if(o!==e.QPAY_ORIGIN)return reply({ok:false},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:h});
  if(req.method!=='POST'||!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return reply({ok:false},405);
  if(!req.body)return reply({ok:false},400);
  try{
   let size=0,parts=[];const lim=(p.endsWith('/upload')||p.endsWith('/replace'))?6450000:p.endsWith('/begin')?recoveryLimit+2048:4096;
   const length=req.headers.get('Content-Length');
   if(length&&/^\d+$/.test(length)&&Number(length)>lim)return reply({ok:false},413);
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
   if(p.endsWith('/receipt')){
    if(e.QPAY_RECEIPT_EMAIL_REQUIRED==='enabled'&&row?.paid){
      const receipt=await call(e,'SELECT state FROM qpay_receipt_email WHERE code=?',row.code).first();
      if(receipt)return reply({ok:false,reason:'receipt_email_managed',dispatch:receipt.state},409);
     }
    return await issueQpayReceipt(e,row,reply,now(),receiptTransport);
   }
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
     if(e.QPAY_NEW_SALES!=='enabled')return reply({ok:false,reason:'new_sales_paused'},503);
     if(!allowLegacyCheckoutWithoutReceiptEmail&&(qpayEmailStatus(e,receiptEmailTransports)!=='enabled'||!await qpayReceiptAdmissionHealthy(e,receiptEmailTransports,now())))return reply({ok:false,reason:'receipt_email_unavailable'},503);
     if(!allowLegacyCheckoutWithoutReceiptEmail&&!row&&!validQpayEmail(b))return reply({ok:false,reason:'receipt_email_required'},400);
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
     if(!allowLegacyCheckoutWithoutReceiptEmail&&!await stageQpayEmail(e,row,b,now()))return reply({ok:false,reason:'receipt_email_required'},400);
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
  await qpayEmailJob(e,receiptEmailTransports,verify,now()).catch(()=>console.error('Receipt email reconciliation did not complete'));
  const {results}=await call(e,'SELECT * FROM qpay_orders WHERE (paid IS NULL AND invoice IS NOT NULL AND expires>=?) OR (paid IS NOT NULL AND tg_state=0) ORDER BY created LIMIT 30',now()-86400000).all();
  for(const row of results)try{await notify(e,await verify(e,row));}catch{}
 }
 };
}
return qpayPreview();

})();
// Stitch only with a private copy of the active legacy runtime.
function composeDursamjProductionQpayWorker(legacy, qpay) {
 if(!legacy||typeof legacy.fetch!=='function'||!qpay||typeof qpay.fetch!=='function')throw Error('Invalid runtime');
 const paths=new Set(['/garden/qpay/begin','/garden/qpay/status','/garden/qpay/upload','/garden/qpay/replace','/garden/qpay/gift','/garden/qpay/receipt']);
 return {...legacy,
  fetch(req, env, ctx) {
   if(paths.has(new URL(req.url).pathname))return qpay.fetch(req,env,ctx);
   return legacy.fetch(req,env,ctx);
  },
  scheduled(event, env, ctx) {
   const legacyWork=legacy.scheduled?.(event,env,ctx);
   if(env.QPAY_PREVIEW==='enabled')ctx.waitUntil(Promise.resolve().then(()=>qpay.scheduled(env)).catch(()=>console.error('QPay scheduled settlement did not complete')));
   return legacyWork;
  }
 };
}

export default composeDursamjProductionQpayWorker(DursamjLegacyRuntime,DursamjProductionQpay);
