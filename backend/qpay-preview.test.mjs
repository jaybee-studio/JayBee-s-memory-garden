import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {seal,unseal} from '../gift-crypto.mjs';
import {provider,qpayPreview} from './qpay-preview.mjs';
import {QPAY_CONSENT_VERSION} from '../qpay-terms.mjs';
const origin='https://isolated.example', token='a'.repeat(64), share='b'.repeat(64), then=1760000000000;
function rig() {
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('./qpay-preview.sql',import.meta.url),'utf8'));
 const d1={prepare(sql){const stmt=db.prepare(sql);return {bind(...a){return {async first(){return stmt.get(...a)||null},async run(){return {meta:stmt.run(...a)}},async all(){return {results:stmt.all(...a)}}}}}}};
 let now=then,paid=false,amount=79900,telegrams=0,creates=0,failNotice=false,failUpload=false;
 const r2=new Map(), env={QPAY_PREVIEW:'enabled',QPAY_CAPACITY_BYTES:'48000000',QPAY_ORIGIN:origin,GARDEN_DB:d1,QPAY_GIFTS:{async put(k,v){if(failUpload){failUpload=false;throw Error('storage transient')}r2.set(k,v);},async get(k){return r2.has(k)?{body:r2.get(k)}:null}}};
 const provider={create(){creates++;return {invoiceId:'invoice-test-01',amount,expiresAt:new Date(then+86400000).toISOString(),qrImage:'A'.repeat(64)}},check(){return {invoiceId:'invoice-test-01',amount,status:paid?'PAID':now>=then+86400000?'EXPIRED':'OPEN',paidAt:paid?new Date(now).toISOString():null}}};
 const worker=qpayPreview({now:()=>now,getProvider:()=>provider,telegram:async()=>{telegrams++;if(failNotice)throw Error('not sent')}});
 const post=async(route,data,o=origin)=>await worker.fetch(new Request(origin+'/garden/qpay/'+route,{method:'POST',headers:{Origin:o,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
 return {post,env,worker,db,r2,counts:()=>[creates,telegrams],change:newState=>{({now=now,paid=paid,amount=amount,failNotice=failNotice,failUpload=failUpload}=newState)}};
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
 const t=rig();t.env.QPAY_CAPACITY_BYTES='4800000';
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
