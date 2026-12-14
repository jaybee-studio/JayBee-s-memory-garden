import {qpayEmailStatus,stageQpayEmail,qpayEmailJob,validQpayEmail,liveQpayReceiptTransports,qpayReceiptAdmissionHealthy} from './qpay-receipt-email.mjs';
import {issueQpayReceipt,qpayReceiptEnabled,qpayReceiptTransport} from './qpay-ebarimt.mjs';
import {qpayAdmission} from './qpay-admission.mjs';
import {qpaySupabaseStore} from './qpay-supabase-store.mjs';
import {QPAY_CONSENT_VERSION,QPAY_PREMIUM_PLANS} from '../qpay-terms.mjs';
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
export function provider(key,request=fetch){
 const call=async(suffix,opt={})=>{
  if(!key)throw Error('missing Verify secret');
  const r=await request('https://api.verify.mn/qpay/invoices'+suffix,{...opt,redirect:'manual',headers:{...opt.headers,Authorization:'Bearer '+key}});
  if(!r.ok)throw Error('provider unavailable');return r.json();
 };
 return {create:(code,amount)=>call('',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':code},body:JSON.stringify({amount,description:'JayBee Studio · '+code})}),check:id=>call('/'+encodeURIComponent(id))};
}
export function qpayPreview({now=Date.now,allowLegacyCheckoutWithoutReceiptEmail=false,receiptEmailTransports=liveQpayReceiptTransports(),receiptTransport=qpayReceiptTransport,admit=qpayAdmission,getProvider=e=>provider(e.VERIFY_API_KEY),telegram=async(e,r)=>{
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
export default qpayPreview();
