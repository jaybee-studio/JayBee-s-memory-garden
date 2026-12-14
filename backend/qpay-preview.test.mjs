import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {seal,unseal} from '../gift-crypto.mjs';
import {provider,qpayPreview} from './qpay-preview.mjs';
import {QPAY_CONSENT_VERSION} from '../qpay-terms.mjs';
const origin='https://isolated.example', token='a'.repeat(64), share='b'.repeat(64), then=1760000000000;
function rig({receiptTransport}={}) {
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('./qpay-preview.sql',import.meta.url),'utf8'));
 db.exec(readFileSync(new URL('./qpay-ebarimt.sql',import.meta.url),'utf8'));
 const d1={prepare(sql){const stmt=db.prepare(sql);return {bind(...a){return {async first(){return stmt.get(...a)||null},async run(){return {meta:stmt.run(...a)}},async all(){return {results:stmt.all(...a)}}}}}}};
 let now=then,paid=false,amount=79900,telegrams=0,creates=0,failNotice=false,failUpload=false,failDelete=false;
 const r2=new Map(), env={QPAY_PREVIEW:'enabled',QPAY_NEW_SALES:'enabled',QPAY_CAPACITY_BYTES:'96000000',QPAY_ORIGIN:origin,GARDEN_DB:d1,QPAY_GIFTS:{async put(k,v){if(failUpload){failUpload=false;throw Error('storage transient')}r2.set(k,v);},async get(k){return r2.has(k)?{body:r2.get(k)}:null},async delete(k){if(failDelete)throw Error('delete pending');r2.delete(k);}}};
 const provider={create(){creates++;return {invoiceId:'invoice-test-01',amount,expiresAt:new Date(then+86400000).toISOString(),qrImage:'A'.repeat(64)}},check(){return {invoiceId:'invoice-test-01',amount,status:paid?'PAID':now>=then+86400000?'EXPIRED':'OPEN',paidAt:paid?new Date(now).toISOString():null}}};
 const worker=qpayPreview({allowLegacyCheckoutWithoutReceiptEmail:true,now:()=>now,...(receiptTransport&&{receiptTransport}),admit:async()=>true,getProvider:()=>provider,telegram:async()=>{telegrams++;if(failNotice)throw Error('not sent')}});
 const post=async(route,data,o=origin)=>await worker.fetch(new Request(origin+'/garden/qpay/'+route,{method:'POST',headers:{Origin:o,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
 return {post,env,worker,db,r2,counts:()=>[creates,telegrams],change:newState=>{({now=now,paid=paid,amount=amount,failNotice=failNotice,failUpload=failUpload,failDelete=failDelete}=newState)}};
}
const begin={token,share,tier:1,consent:true,consentVersion:QPAY_CONSENT_VERSION};
const sample={tier:1,names:'Жишээ А & Б',letter:'Туршилт',since:'2020-01-01',memories:[{imageUrl:'data:image/jpeg;base64,AA=='}]};
const encrypt=async(m=sample)=>{const r=await seal(m);return {r,cipher:Buffer.from(await r.bytes.arrayBuffer()).toString('base64')};};
test('off and wrong origin are fail closed',async()=>{const t=rig();assert.equal((await t.post('begin',begin,'https://other.example')).status,403);t.env.QPAY_PREVIEW='';assert.equal((await t.post('begin',begin)).status,404);assert.deepEqual(t.counts(),[0,0])});
test('existing Garden format, no unpaid upload, Telegram once, encrypted gift recovery',async()=>{
 const t=rig(), {r,cipher}=await encrypt();const b=await (await t.post('begin',{...begin,amount:1})).json();assert.equal(b.amount,79900);
 assert.equal((await (await t.post('begin',begin)).json()).code,b.code);assert.equal((await t.post('upload',{token,share,cipher})).status,403);
 assert.equal(t.r2.size,0);assert.deepEqual(t.counts(),[1,0]);t.change({paid:true,now:then+23*3600000});
 const settled=await Promise.all([t.post('status',{token}),t.post('status',{token})]);for(const s of settled)assert.equal((await s.json()).status,'paid');
 await t.worker.scheduled(t.env);assert.deepEqual(t.counts(),[1,1]);assert.equal((await t.post('gift',{share})).status,404);
 t.change({failUpload:true});assert.equal((await t.post('upload',{token,share,cipher})).status,502);
 assert.equal((await (await t.post('upload',{token,share,cipher})).json()).ready,true);
 assert.equal((await (await t.post('upload',{token,share,cipher})).json()).ready,true);
 const other=await encrypt({...sample,letter:'New'});assert.equal((await t.post('upload',{token,share,cipher:other.cipher})).status,409);
 const result=await t.post('gift',{share});assert.deepEqual(await unseal(await result.arrayBuffer(),r.code),sample);
 assert.equal(t.r2.size,1);assert.deepEqual(t.counts(),[1,1]);
});
test('incorrect invoice amount does not upload or notify',async()=>{
 const t=rig();await t.post('begin',begin);t.change({amount:1,paid:true});
 assert.equal((await t.post('status',{token})).status,502);assert.deepEqual(t.counts(),[1,0]);assert.equal(t.r2.size,0);
});
test('a Telegram failure does not undo payment or block delivery',async()=>{
 const t=rig(),{cipher}=await encrypt();await t.post('begin',begin);t.change({paid:true,failNotice:true});
 assert.equal((await (await t.post('status',{token})).json()).status,'paid');assert.equal(t.db.prepare('select tg_state from qpay_orders').get().tg_state,3);
 assert.equal((await (await t.post('upload',{token,share,cipher})).json()).ready,true);assert.deepEqual(t.counts(),[1,1]);
});
test('encrypted text survives a lost photo draft; available only when paid, then removed',async()=>{
 const t=rig();const {cipher:recovery,r}=await encrypt();
 const b=await (await t.post('begin',{...begin,recovery})).json();
 assert.equal(b.recovery,undefined);
 assert.equal((await (await t.post('status',{token})).json()).recovery,undefined);
 assert.equal((await t.post('begin',{...begin,recovery:'not an encrypted envelope'})).status,400);
 assert.equal((await t.post('status',{token:'c'.repeat(64)})).status,404);
 t.change({paid:true});
 const restored=await (await t.post('status',{token})).json();
 assert.equal(restored.recovery,recovery);
 assert.deepEqual(await unseal(Uint8Array.from(Buffer.from(restored.recovery,'base64')).buffer,r.code),sample);
 const updated={...sample,memories:[{imageUrl:'data:image/jpeg;base64,AQ==',title:'Дахин сонгосон зураг'}]};
 const newSeal=await seal(updated,r.code);
 const cipher=Buffer.from(await newSeal.bytes.arrayBuffer()).toString('base64');
 assert.equal(newSeal.code,r.code);
 t.change({failUpload:true});
 assert.equal((await t.post('upload',{token,share,cipher:recovery})).status,502);
 assert.equal((await (await t.post('upload',{token,share,cipher})).json()).ready,true);
 assert.equal((await t.post('upload',{token,share,cipher:recovery})).status,409);
 const f=await t.post('gift',{share});assert.deepEqual(await unseal(await f.arrayBuffer(),r.code),updated);
 assert.equal(t.db.prepare('SELECT recovery_cipher from qpay_orders').get().recovery_cipher,null);
 assert.deepEqual(t.counts(),[1,1]);
});
test('greenlight after late payment, no new invoice and no bank link after expiry',async()=>{
 const t=rig(),{cipher}=await encrypt();await t.post('begin',{...begin,recovery:cipher});
 t.change({now:then+86400000});const old=await (await t.post('status',{token})).json();
 assert.equal(old.status,'expired');assert.equal(old.qr,null);assert.deepEqual(old.urls,[]);
 assert.equal(t.db.prepare('SELECT recovery_cipher from qpay_orders').get().recovery_cipher,cipher);
 t.change({paid:true});const paid=await (await t.post('status',{token})).json();assert.equal(paid.status,'paid');assert.equal(paid.recovery,cipher);
 assert.deepEqual(t.counts(),[1,1]);
});
test('first invoice fails closed with missing, malformed, or undersized capacity',async()=>{
 const t=rig();
 for(const bad of [undefined,'0','4800000e0','4799999','1000000001','NaN']){
  t.env.QPAY_CAPACITY_BYTES=bad;
  const res=await t.post('begin',begin);
  assert.equal(res.status,503);
  assert.equal((await res.json()).reason,'capacity_unreserved');
 }
 assert.deepEqual(t.counts(),[0,0]);
 assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM qpay_orders').get().n,0);
});
test('the last reservation is atomic and is not released by apparent expiry',async()=>{
 const t=rig();t.env.QPAY_CAPACITY_BYTES='9600000';
 const other={...begin,token:'c'.repeat(64),share:'d'.repeat(64)};
 const both=await Promise.all([t.post('begin',begin),t.post('begin',other)]);
 assert.deepEqual(both.map(r=>r.status).sort(),[200,503]);
 assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM qpay_orders').get().n,1);
 const winner=both[0].ok?begin:other, loser=both[0].ok?other:begin;
 t.change({now:then+86400000});
 assert.equal((await (await t.post('status',{token:winner.token})).json()).status,'expired');
 assert.equal((await t.post('begin',loser)).status,503);
 t.change({paid:true});
 assert.equal((await (await t.post('status',{token:winner.token})).json()).status,'paid');
 assert.equal((await t.post('begin',loser)).status,503);
 assert.deepEqual(t.counts(),[1,1]);
});
test('already paid recovery keeps working if new sales capacity is disabled',async()=>{
 const t=rig(),{cipher}=await encrypt();await t.post('begin',begin);t.change({paid:true});
 delete t.env.QPAY_CAPACITY_BYTES;
 const order=await (await t.post('status',{token})).json();
 assert.equal(order.status,'paid');
 assert.equal((await (await t.post('upload',{token,share,cipher})).json()).ready,true);
 assert.equal((await t.post('gift',{share})).status,200);
 assert.equal((await t.post('begin',{...begin,token:'c'.repeat(64),share:'d'.repeat(64)})).status,503);
 assert.deepEqual(t.counts(),[1,1]);
});
test('fresh QPay purchase requires disclosed consent version',async()=>{
 const t=rig();const b={...begin,consentVersion:'old'};
 const denied=await t.post('begin',b);
 assert.equal(denied.status,400);assert.equal((await denied.json()).reason,'consent_required');
 assert.deepEqual(t.counts(),[0,0]);
 assert.equal((await t.post('begin',begin)).status,200);
 assert.equal(t.db.prepare('SELECT consent_version FROM qpay_orders').get().consent_version,QPAY_CONSENT_VERSION);
});
test('Verify provider descriptions include brand and the same idempotency key',async()=>{
 const p=provider('mock-not-secret',async(url,req)=>{
  assert.equal(new URL(url).hostname,'api.verify.mn');
  assert.equal(req.headers['Idempotency-Key'],'QMG-code');
  assert.deepEqual(JSON.parse(req.body),{amount:79900,description:'JayBee Studio · QMG-code'});
  return Response.json({invoiceId:'mock-0000'});
 });
 assert.equal((await p.create('QMG-code',79900)).invoiceId,'mock-0000');
});
const day=86400000;
const premium=(plan)=>({...begin,tier:2,...(plan?{plan}:{})});
test('server prices each premium plan, defaults to 30 days, rejects invalid and nonpremium retention',async()=>{
 for(const [requested,actual,amount] of [[undefined,'days30',149900],['days7','days7',134910],['days30','days30',149900],['lifetime','lifetime',174900]]){
  const t=rig();t.change({amount});
  const j=await (await t.post('begin',{...premium(requested),amount:100})).json();
  assert.equal(j.amount,amount);assert.equal(j.plan,actual);
  const otherPlan=actual==='days7'?'days30':'days7';
  assert.equal((await t.post('begin',premium(otherPlan))).status,409);
  assert.equal((await t.post('begin',premium(requested))).status,200);
  assert.deepEqual(t.counts(),[1,0]);
 }
 const t=rig();
 assert.equal((await t.post('begin',premium('toString'))).status,400);
 assert.equal((await t.post('begin',{...begin,plan:'lifetime'})).status,400);
 assert.deepEqual(t.counts(),[0,0]);
});
test('seven- and thirty-day links expire exactly at ready + duration, not checkout/payment',async()=>{
 for(const [plan,days,amount] of [['days7',7,134910],['days30',30,149900]]){
  const t=rig(),{cipher}=await encrypt({...sample,tier:2});
  t.change({amount});await t.post('begin',premium(plan));
  t.change({now:then+3600000,paid:true});await t.post('status',{token});
  const readyAt=then+2*day;t.change({now:readyAt});
  const finished=await (await t.post('upload',{token,share,cipher})).json();
  assert.equal(finished.giftExpiresAt,readyAt+days*day);
  assert.equal((await t.post('replace',{token,share,cipher,revision:0,consent:true,consentVersion:QPAY_CONSENT_VERSION})).status,403);
  t.change({now:readyAt+days*day-1});assert.equal((await t.post('gift',{share})).status,200);
  t.change({now:readyAt+days*day});assert.equal((await t.post('gift',{share})).status,410);
  const owner=await (await t.post('status',{token})).json();assert.equal(owner.giftExpired,true);assert.equal(owner.status,'paid');
  assert.equal(t.r2.size,1,'expiry does not delete any object');
  assert.deepEqual(t.counts(),[1,1]);
 }
});
test('existing old premium links and other tiers do not receive a new expiry',async()=>{
 const t=rig();const {cipher}=await encrypt({...sample,tier:2});
 t.change({amount:149900});await t.post('begin',premium());t.change({paid:true});await t.post('status',{token});
 t.db.exec('UPDATE qpay_orders SET gift_plan=NULL'); // Simulate the additive migration's legacy row.
 await t.post('upload',{token,share,cipher});t.change({now:then+1000*day});
 assert.equal((await t.post('gift',{share})).status,200);
 assert.equal((await (await t.post('status',{token})).json()).giftExpiresAt,null);
 const another=rig();await another.post('begin',begin);another.change({paid:true});await another.post('status',{token});await another.post('upload',{token,share,cipher});another.change({now:then+1000*day});
 assert.equal((await another.post('gift',{share})).status,200);
});
test('lifetime reserves initial/recovery/replacement slots and only the owner can atomically replace',async()=>{
 const t=rig();t.env.QPAY_CAPACITY_BYTES='9600000';t.change({amount:174900});
 assert.equal((await t.post('begin',premium('lifetime'))).status,503);
 t.env.QPAY_CAPACITY_BYTES='14400000';assert.equal((await t.post('begin',premium('lifetime'))).status,200);
 assert.equal((await t.post('begin',{...begin,token:'c'.repeat(64),share:'d'.repeat(64)})).status,503);
 const original={...sample,tier:2}, first=await encrypt(original);
 const changed={...original,memories:[{imageUrl:'data:image/jpeg;base64,AQ==',title:'Шинэ зураг'}]};
 const sameKey=await seal(changed,first.r.code);const updated=Buffer.from(await sameKey.bytes.arrayBuffer()).toString('base64');
 const swap={token,share,revision:0,cipher:updated,consent:true,consentVersion:QPAY_CONSENT_VERSION};
 assert.equal((await t.post('replace',swap)).status,403);
 t.change({paid:true});await t.post('status',{token});await t.post('upload',{token,share,cipher:first.cipher});
 t.change({now:then+1000*day});
 assert.equal((await t.post('replace',{...swap,token:share})).status,404);
 assert.equal((await t.post('replace',{...swap,share:'e'.repeat(64)})).status,403);
 assert.equal((await t.post('replace',{...swap,consent:false})).status,400);
 t.change({failUpload:true});
 assert.equal((await t.post('replace',swap)).status,502);
 assert.deepEqual(await unseal(await (await t.post('gift',{share})).arrayBuffer(),first.r.code),original);
 const unrelated=await seal({...changed,letter:'Other'},first.r.code);
 assert.equal((await t.post('replace',{...swap,cipher:Buffer.from(await unrelated.bytes.arrayBuffer()).toString('base64')})).status,409);
 t.change({failDelete:true});
 const swapped=await (await t.post('replace',swap)).json();assert.equal(swapped.revision,1);assert.equal(swapped.retirementPending,true);
 assert.equal(t.r2.size,2);assert.deepEqual(await unseal(await (await t.post('gift',{share})).arrayBuffer(),first.r.code),changed);
 t.change({failDelete:false});
 const again=await (await t.post('replace',swap)).json();assert.equal(again.revision,1);assert.equal(again.retirementPending,false);assert.equal(t.r2.size,1);
 assert.equal((await t.post('replace',{...swap,cipher:first.cipher})).status,409);
 assert.deepEqual(await unseal(await (await t.post('gift',{share})).arrayBuffer(),first.r.code),changed);
 assert.deepEqual(t.counts(),[1,1]);
});
test('paid first upload accepts at most two unique candidate objects under racing requests',async()=>{
 const t=rig();await t.post('begin',begin);t.change({paid:true});await t.post('status',{token});
 const drafts=await Promise.all(Array.from({length:12},(_,i)=>encrypt({...sample,letter:'candidate '+i})));
 const written=new Set();const release=[];const store=t.env.QPAY_GIFTS,put=store.put.bind(store);
 let first=true;store.put=async(k,b)=>{written.add(k);if(first){first=false;await new Promise(r=>release.push(r));}await put(k,b);};
 const uploads=drafts.map(x=>t.post('upload',{token,share,cipher:x.cipher}));
 // Wait for a second contender or a concurrently finished response, then let
 // the intentionally stalled first storage write finish.
 await Promise.race([Promise.any(uploads),new Promise(r=>setTimeout(r,100))]);
 release.splice(0).forEach(fn=>fn());
 const results=await Promise.all(uploads);
 assert.ok(results.some(r=>r.ok));assert.ok(written.size<=2);
 const r=t.db.prepare('SELECT initial_first_hash,initial_alt_hash,payload_hash FROM qpay_orders').get();
 assert.ok(r.payload_hash===r.initial_first_hash||r.payload_hash===r.initial_alt_hash);
 assert.deepEqual(t.counts(),[1,1]);assert.equal((await t.post('gift',{share})).status,200);
});

test('pause blocks fresh invoice but preserves an existing invoice, paid upload and recipient delivery',async()=>{
 const t=rig(),{cipher,r}=await encrypt();
 delete t.env.QPAY_NEW_SALES;
 const refused=await t.post('begin',begin);assert.equal(refused.status,503);
 assert.equal((await refused.json()).reason,'new_sales_paused');assert.deepEqual(t.counts(),[0,0]);
 assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM qpay_orders').get().n,0);
 t.env.QPAY_NEW_SALES='enabled';const issued=await (await t.post('begin',begin)).json();
 t.env.QPAY_NEW_SALES='off';assert.equal((await (await t.post('begin',begin)).json()).code,issued.code);
 const refused2=await t.post('begin',{...begin,token:'c'.repeat(64),share:'d'.repeat(64)});assert.equal(refused2.status,503);
 t.change({paid:true});
 assert.equal((await (await t.post('status',{token})).json()).status,'paid');
 assert.equal((await (await t.post('upload',{token,share,cipher})).json()).ready,true);
 assert.deepEqual(await unseal(await (await t.post('gift',{share})).arrayBuffer(),r.code),sample);
 assert.deepEqual(t.counts(),[1,1]);
});

test('buyer-only receipt: separate flag, confirmed payment, fixed provider body, one claim, no stored lottery/QR',async()=>{
 const requests=[],ddtd='0'.repeat(32)+'1';
 const t=rig({receiptTransport:async (_e,k,p)=>{requests.push([k,p]);return {http:201,body:{status:'ISSUED',amount:79900,ddtd,lottery:'QA 12345678',qrData:'synthetic receipt only'}};}});
 await t.post('begin',begin);assert.equal((await t.post('receipt',{token})).status,503);
 t.env.QPAY_EBARIMT_ENABLED='enabled';t.env.VERIFY_API_KEY='test-only';
 assert.equal((await t.post('receipt',{token})).status,403);
 t.change({paid:true});const s=await (await t.post('status',{token})).json();assert.equal(s.status,'paid');assert.equal(s.receiptAvailable,true);
 assert.equal((await t.post('receipt',{token:share})).status,403);
 const requestsConcurrent=await Promise.all(Array.from({length:8},()=>t.post('receipt',{token,amount:1,name:'untrusted',customerRegNo:'1234567',consumerNo:'87654321'})));
 const bodies=await Promise.all(requestsConcurrent.map(x=>x.json()));
 assert.equal(requestsConcurrent[0].headers.get('cache-control'),'no-store');
 assert.equal(bodies.filter(x=>x.qrData).length,1);assert.equal(bodies.filter(x=>x.lottery).length,1);
 assert.deepEqual(requests,[[s.code+'-EBARIMT-v1',{amount:79900,name:'Дурсамжийн цэцэрлэг · Хайрын музей',paymentCode:'BANK_TRANSFER_QPAY'}]]);
 assert.deepEqual(await (await t.post('receipt',{token})).json(),{ok:true,status:'issued',ddtd});
 const row=t.db.prepare('SELECT * FROM qpay_ebarimt_receipts').get();
 assert.deepEqual({...row},{order_code:s.code,first_attempt_at:then,attempted_at:then,state:'issued',attempts:1,ddtd});
});
test('lost, unknown, or malformed provider response cannot retry, return, or charge again',async()=>{
 for(const respond of [
  async()=>{throw Error('no acknowledgement')},
  async()=>({http:424,body:{code:'RESULT_UNKNOWN'}}),
  async()=>({http:201,body:{status:'ISSUED',amount:1,ddtd:'1'.repeat(33),qrData:'no'}})
 ]){
  let n=0;const t=rig({receiptTransport:async()=>{n++;return respond();}});Object.assign(t.env,{QPAY_EBARIMT_ENABLED:'enabled',VERIFY_API_KEY:'test-only'});
  await t.post('begin',begin);t.change({paid:true});await t.post('status',{token});
  const a=await (await t.post('receipt',{token})).json();assert.equal(a.reason,'receipt_pending');
  t.change({now:then+200000000});const b=await (await t.post('receipt',{token})).json();assert.equal(b.reason,'receipt_pending');assert.equal(n,1);
 }
});
test('explicit refunded upstream failure can repeat exactly once, identical key/body, never first 30 seconds',async()=>{
 let attempts=[];const t=rig({receiptTransport:async(_e,k,p)=>{attempts.push([k,JSON.stringify(p)]);return {http:424,body:{code:'THIRD_PARTY'}};}});
 Object.assign(t.env,{QPAY_EBARIMT_ENABLED:'enabled',QPAY_EBARIMT_API_KEY:'test-only'});await t.post('begin',begin);t.change({paid:true});await t.post('status',{token});
 assert.equal((await (await t.post('receipt',{token})).json()).reason,'receipt_retry');
 await t.post('receipt',{token});assert.equal(attempts.length,1);
 t.change({now:then+30001});await Promise.all(Array.from({length:5},()=>t.post('receipt',{token})));
 t.change({now:then+120000});await t.post('receipt',{token});assert.equal(attempts.length,2);assert.deepEqual(attempts[0],attempts[1]);
});
