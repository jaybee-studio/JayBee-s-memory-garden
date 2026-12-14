// This integration intentionally never voids or retries an uncertain receipt.
const ebarimtDtd=/^[0-9]{33}$/;
const ebarimtNames=Object.freeze(['Нандин дурсамж','Хайрын музей','Мөнхийн цэцэрлэг']);
export function qpayReceiptEnabled(env){
 return env.QPAY_EBARIMT_ENABLED==='enabled' && typeof (env.QPAY_EBARIMT_API_KEY||env.VERIFY_API_KEY)==='string' && (env.QPAY_EBARIMT_API_KEY||env.VERIFY_API_KEY).length>0;
}
export async function qpayReceiptTransport(env,key,payload,request=fetch){
 const response=await request('https://api.verify.mn/ebarimt/receipts',{
  method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),
  headers:{Authorization:'Bearer '+(env.QPAY_EBARIMT_API_KEY||env.VERIFY_API_KEY),'Idempotency-Key':key,'Content-Type':'application/json'},
  body:JSON.stringify(payload)
 });
 return {http:response.status,body:await response.json()};
}
export async function issueQpayReceipt(env,row,reply,now,send=qpayReceiptTransport){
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
