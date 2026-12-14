// Durable admission for NEW invoices only. Hashes are short-lived rate-limit
// signals, not analytics. Accept the upstream client header only on a directly
// Cloudflare-proxied public Worker with no untrusted upstream Workers.
const span=900000;
const enc=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const limit=(x,ceiling)=>{const raw=String(x??'');return /^[1-9]\d{0,3}$/.test(raw)&&Number(raw)<=ceiling?Number(raw):null;};
const atom=(db,sql,...args)=>db.prepare(sql).bind(...args);
export async function qpayAdmission(e,req,input,orderHash,now=Date.now(),transport=fetch){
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
