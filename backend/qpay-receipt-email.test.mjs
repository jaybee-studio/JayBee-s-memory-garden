
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {liveQpayReceiptTransports} from './qpay-receipt-email.mjs';
import {qpayPreview} from './qpay-preview.mjs';
import {seal,unseal} from '../gift-crypto.mjs';
import {QPAY_CONSENT_VERSION} from '../qpay-terms.mjs';
const origin='https://isolated.test',start=1800000000000;
const addr='buyer@example.invalid', consent={receiptEmail:addr,receiptEmailConfirmed:addr,receiptEmailConsent:'receipt-email-v1'};
function rig({ack,vat=0,emailStatus='SENT',wire=false,paidAtOffset=10000}={}){
 const sql=new DatabaseSync(':memory:');
 for(const name of ['qpay-preview','qpay-ebarimt','qpay-receipt-email'])sql.exec(readFileSync(new URL('./'+name+'.sql',import.meta.url),'utf8'));
 const d1={prepare(q){const s=sql.prepare(q);return{bind(...p){return{async first(){return s.get(...p)||null},async run(){return{meta:s.run(...p)}},async all(){return{results:s.all(...p)}}}}}}};
 let now=start, paid=false,invoices=0, receipts=0, emails=0;const events=[];
 const mock={receipt:async(_e,key,body)=>{receipts++;events.push({key,body});
 return {http:201,body:{ddtd:'1'.repeat(33),status:'ISSUED',amount:39900,vat,lottery:'QA 12345678',qrData:'1234567',date:'2027-01-15 12:00:00'}};},
 email:async(_e,key,body)=>{emails++;events.push({key,body});if(ack==='lost')throw Error('no ack');return{http:202,body:{status:'QUEUED',requestId:'test-email-001'}};},
 status:async()=>emailStatus};
 const calls=[];
 const wireTransport=liveQpayReceiptTransports(async(url,opt)=>{
  const u=new URL(url);assert.equal(u.origin,'https://api.verify.mn');assert.equal(opt.redirect,'error');assert.equal(opt.cache,'no-store');
  const body=opt.body&&JSON.parse(opt.body);calls.push({p:u.pathname,method:opt.method,key:opt.headers['Idempotency-Key'],body});
  if(u.pathname==='/ebarimt/receipts'){assert.equal(opt.headers.Authorization,'Bearer vrf_TEST_receipt_only_opaque');const r=await mock.receipt(null,opt.headers['Idempotency-Key'],body);return Response.json(r.body,{status:r.http});}
  if(u.pathname==='/email'){assert.equal(opt.headers.Authorization,'Bearer vrf_TEST_email_only_opaque');const r=await mock.email(null,opt.headers['Idempotency-Key'],body);return Response.json(r.body,{status:r.http});}
  if(u.pathname==='/email/test-email-001'){assert.equal(opt.headers.Authorization,'Bearer vrf_TEST_email_only_opaque');return Response.json({requestId:'test-email-001',status:await mock.status()});}
  throw Error('Unexpected request');
 });
 const w=qpayPreview({now:()=>now,receiptEmailTransports:wire?wireTransport:mock,admit:async()=>true,telegram:async()=>{},getProvider:()=>({
 create:(_c,amount)=>{invoices++;return {invoiceId:'test-invoice-'+invoices,amount,expiresAt:new Date(start+86400000).toISOString()};},
 check:id=>({invoiceId:id,status:paid?'PAID':'OPEN',amount:39900,paidAt:new Date(start+paidAtOffset).toISOString()})})});
 const objects=new Map();
 const e={GARDEN_DB:d1,QPAY_PREVIEW:'enabled',QPAY_ORIGIN:origin,QPAY_NEW_SALES:'enabled',QPAY_CAPACITY_BYTES:'96000000',QPAY_GIFTS:{async put(k,v){objects.set(k,v);},async get(k){return objects.has(k)?{body:objects.get(k)}:null;}},QPAY_EBARIMT_ENABLED:'enabled',QPAY_RECEIPT_EMAIL_REQUIRED:'enabled',QPAY_RECEIPT_EMAIL_PREVIEW:'synthetic_only',QPAY_RECEIPT_EMAIL_KEY:'a'.repeat(64)};
 if(wire)Object.assign(e,{QPAY_RECEIPT_EMAIL_MODE:'verify_live',QPAY_EMAIL_API_KEY:'vrf_TEST_email_only_opaque',QPAY_EBARIMT_API_KEY:'vrf_TEST_receipt_only_opaque',QPAY_RECEIPT_BALANCE_CHECKED_AT:String(start),QPAY_RECEIPT_BALANCE_MNT:'90'});
 const body={tier:0,token:'b'.repeat(64),share:'c'.repeat(64),consent:true,consentVersion:QPAY_CONSENT_VERSION,...consent};
 return {e,body,post:async (route,b)=>w.fetch(new Request(origin+'/garden/qpay/'+route,{method:'POST',headers:{Origin:origin,'content-type':'application/json'},body:JSON.stringify(b)}),e),
  step:async ({pay=paid,add=300001}={})=>{paid=pay;now+=add;return w.scheduled(e);},counts:()=>[invoices,receipts,emails],db:sql,events,calls,objects};
}
test('cron alone validates paid invoice and sends one eBarimt email without a buyer return',async()=>{
 const t=rig();const begin=await t.post('begin',t.body);assert.equal(begin.status,200);assert.equal((await begin.json()).amount,39900);
 const row=t.db.prepare('SELECT * FROM qpay_receipt_email').get();assert.ok(row.cipher.length>20);assert.ok(!JSON.stringify(row).includes(addr));
 await t.step();assert.deepEqual(t.counts(),[1,0,0]);
 await t.step({pay:true});assert.deepEqual(t.counts(),[1,1,1]);
 assert.equal(t.events[0].key,row.code+'-EBARIMT-v1');assert.equal(t.events[1].key,row.code+'-EBARIMT-EMAIL-v1');
 assert.equal(t.events[1].body.to,addr);assert.equal(t.events[1].body.type,'receipt.ebarimt');assert.equal(t.events[1].body.data.vat,0);assert.equal(t.events[1].body.data.date,'2027-01-15');
 await t.step();await t.step();assert.deepEqual(t.counts(),[1,1,1]);
 const clean=t.db.prepare('SELECT * FROM qpay_receipt_email').get();
 assert.equal(clean.state,'sent');assert.equal(clean.cipher,null);assert.ok(!JSON.stringify(clean).includes('QA 12345678'));
 assert.equal((await (await t.post('receipt',{token:t.body.token})).json()).reason,'receipt_email_managed');
});
test('misconfigured email or mismatched address blocks before reserving capacity or billing',async()=>{
 const t=rig();let a=await t.post('begin',{...t.body,receiptEmailConfirmed:'nope@example.invalid'});assert.equal(a.status,400);assert.deepEqual(t.counts(),[0,0,0]);
 assert.equal(t.db.prepare('SELECT count(*) AS n FROM qpay_orders').get().n,0);
 delete t.e.QPAY_RECEIPT_EMAIL_KEY;a=await t.post('begin',t.body);assert.equal(a.status,503);assert.deepEqual(t.counts(),[0,0,0]);
});
test('lost email acknowledgement, bounce or malformed VAT cannot create a second receipt or email',async()=>{
 for(const options of [{ack:'lost'},{emailStatus:'FAILED'},{vat:-1}]){
  const t=rig(options);await t.post('begin',t.body);await t.step({pay:true});await t.step();await t.step();
  assert.deepEqual(t.counts(),[1,1,options.vat?0:1]);
  const row=t.db.prepare('SELECT * FROM qpay_receipt_email').get();
  assert.equal(row.state,'support_required');assert.equal(row.cipher,null);assert.equal(row.ddtd,'1'.repeat(33));
 }
});

test('production transport with mock wire: asynchronous settlement, immutable keys and exact template',async()=>{
 const t=rig({wire:true,vat:16363.64});
 const begin=await t.post('begin',t.body);assert.equal(begin.status,200);
 t.e.QPAY_NEW_SALES=''; // rollback must keep outstanding obligations running
 await t.step();assert.equal(t.calls.length,0);
 await t.step({pay:true});assert.equal(t.calls.length,2);
 assert.equal(t.db.prepare('SELECT state FROM qpay_receipt_email').get().state,'queued');
 assert.deepEqual(t.calls.map(c=>[c.p,c.method]),[['/ebarimt/receipts','POST'],['/email','POST']]);
 assert.equal(t.calls[0].body.paymentCode,'BANK_TRANSFER_QPAY');
 assert.deepEqual(t.calls[1].body,{to:addr,type:'receipt.ebarimt',data:{amount:39900,vat:16364,lottery:'QA 12345678',ddtd:'1'.repeat(33),qrData:'1234567',date:'2027-01-15'}});
 assert.match(t.calls[0].key,/^QMG-[0-9a-f]{32}-EBARIMT-v1$/);
 assert.equal(t.calls[1].key,t.calls[0].key.replace('-v1','-EMAIL-v1'));
 await t.step();assert.equal(t.calls[2].p,'/email/test-email-001');assert.equal(t.db.prepare('SELECT state,cipher FROM qpay_receipt_email').get().state,'sent');assert.deepEqual(t.counts(),[1,1,1]);
});
test('live-mode activation gate refuses stale or insufficient balance with no provider requests',async()=>{
 for(const vars of [{QPAY_RECEIPT_BALANCE_MNT:'89'},{QPAY_RECEIPT_BALANCE_CHECKED_AT:String(start-86400001)},{QPAY_RECEIPT_EMAIL_MODE:''}]){
  const t=rig({wire:true});Object.assign(t.e,vars);const res=await t.post('begin',t.body);assert.equal(res.status,503);
  assert.deepEqual(t.counts(),[0,0,0]);assert.equal(t.calls.length,0);
 }
});
test('live adapter lost receipt-email ACK is never regenerated or billed by a new request',async()=>{
 const t=rig({wire:true,ack:'lost'});await t.post('begin',t.body);await t.step({pay:true});await t.step();await t.step();
 assert.deepEqual(t.counts(),[1,1,1]);assert.deepEqual(t.calls.map(c=>[c.p,c.method]),[['/ebarimt/receipts','POST'],['/email','POST']]);
 assert.equal(t.db.prepare('SELECT state FROM qpay_receipt_email').get().state,'support_required');
 const retried=await t.post('begin',{...t.body,token:'d'.repeat(64),share:'e'.repeat(64)});assert.equal(retried.status,503);assert.deepEqual(t.counts(),[1,1,1]);
});

test('paid at hour three: retain encrypted pending order, reselect lost photos, one charge and one emailed receipt',async()=>{
 const hour=3600000, t=rig({wire:true,paidAtOffset:3*hour});
 const draft={tier:0,names:'Synthetic buyer',letter:'keep me',since:'2022-01-01',memories:[{imageUrl:'data:image/jpeg;base64,AA=='}]};
 const sealed=await seal(draft), packed=Buffer.from(await sealed.bytes.arrayBuffer()).toString('base64');
 const original=await (await t.post('begin',{...t.body,recovery:packed})).json();
 await t.step({add:2*hour+60000});
 assert.equal(t.db.prepare('SELECT recovery_cipher FROM qpay_orders').get().recovery_cipher,packed);
 assert.deepEqual(t.counts(),[1,0,0]);assert.equal(t.objects.size,0);
 await t.step({pay:true,add:hour});
 const owner=await (await t.post('status',{token:t.body.token})).json();
 assert.equal(owner.status,'paid');assert.equal(owner.recovery,packed);assert.equal(owner.code,original.code);
 const recovered=await unseal(Buffer.from(owner.recovery,'base64'),sealed.code);
 assert.equal(recovered.letter,draft.letter);
 recovered.memories[0].imageUrl='data:image/jpeg;base64,AABBCC==';
 const resealed=await seal(recovered,sealed.code);
 const first=await (await t.post('upload',{token:t.body.token,share:t.body.share,cipher:Buffer.from(await resealed.bytes.arrayBuffer()).toString('base64')})).json();
 assert.equal(first.ready,true);const gift=await t.post('gift',{share:t.body.share});assert.equal(gift.status,200);
 assert.equal((await unseal(await gift.arrayBuffer(),sealed.code)).memories[0].imageUrl,'data:image/jpeg;base64,AABBCC==');
 assert.deepEqual(t.counts(),[1,1,1]);assert.equal(t.db.prepare('SELECT recovery_cipher FROM qpay_orders').get().recovery_cipher,null);
});
