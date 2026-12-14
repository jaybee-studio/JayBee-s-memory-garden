// Verify receipt dispatch. Default disabled; mock transports remain injectable.
const emailEncoder=new TextEncoder();
const emailDecoder=new TextDecoder();
const EMAIL_CONSENT='receipt-email-v1';
const emailTtl=72*3600000;
const qpayVerifyKey=(e,scope)=>scope==='email'?(e.QPAY_EMAIL_API_KEY||e.VERIFY_API_KEY):(e.QPAY_EBARIMT_API_KEY||e.VERIFY_API_KEY);
const qpayVerifyReceiptKeyPresent=(e,scope)=>typeof qpayVerifyKey(e,scope)==='string'&&qpayVerifyKey(e,scope).startsWith('vrf_')&&qpayVerifyKey(e,scope).length>=16;
export function liveQpayReceiptTransports(request=fetch){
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
export async function qpayReceiptAdmissionHealthy(e,transports,now){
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
export const qpayEmailCapable=(e,transports)=>(transports?.live?(e.QPAY_RECEIPT_EMAIL_MODE==='verify_live'&&qpayVerifyReceiptKeyPresent(e,'email')&&qpayVerifyReceiptKeyPresent(e,'receipt')):e.QPAY_RECEIPT_EMAIL_PREVIEW==='synthetic_only')&&e.QPAY_EBARIMT_ENABLED==='enabled'&&/^[a-f0-9]{64}$/.test(e.QPAY_RECEIPT_EMAIL_KEY||'')&&typeof transports?.receipt==='function'&&typeof transports?.email==='function'&&typeof transports?.status==='function';
export function qpayEmailStatus(e,transports){
 return e.QPAY_RECEIPT_EMAIL_REQUIRED==='enabled'?(qpayEmailCapable(e,transports)?'enabled':'blocked'):'off';
}
export const validQpayEmail=b=>b.receiptEmailConfirmed===b.receiptEmail&&b.receiptEmailConsent===EMAIL_CONSENT&&mailAddress(b.receiptEmail);
export async function stageQpayEmail(e,row,b,now){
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
export async function qpayEmailJob(e,t,verify,now){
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
