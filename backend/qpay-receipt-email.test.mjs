
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {qpayPreview} from './qpay-preview.mjs';
import {QPAY_CONSENT_VERSION} from '../qpay-terms.mjs';
const origin='https://isolated.test',start=1800000000000;
const addr='buyer@example.invalid', consent={receiptEmail:addr,receiptEmailConfirmed:addr,receiptEmailConsent:'receipt-email-v1'};
function rig({ack,vat=0,emailStatus='SENT'}={}){
 const sql=new DatabaseSync(':memory:');
 for(const name of ['qpay-preview','qpay-ebarimt','qpay-receipt-email'])sql.exec(readFileSync(new URL('./'+name+'.sql',import.meta.url),'utf8'));
 const d1={prepare(q){const s=sql.prepare(q);return{bind(...p){return{async first(){return s.get(...p)||null},async run(){return{meta:s.run(...p)}},async all(){return{results:s.all(...p)}}}}}}};
 let now=start, paid=false,invoices=0, receipts=0, emails=0;const events=[];
 const mock={receipt:async(_e,key,body)=>{receipts++;events.push({key,body});
 return {http:201,body:{ddtd:'1'.repeat(33),status:'ISSUED',amount:39900,vat,lottery:'QA 12345678',qrData:'1234567',date:'2027-01-15 12:00:00'}};},
 email:async(_e,key,body)=>{emails++;events.push({key,body});if(ack==='lost')throw Error('no ack');return{http:202,body:{status:'QUEUED',requestId:'test-email-001'}};},
 status:async()=>emailStatus};
 const w=qpayPreview({now:()=>now,receiptEmailTransports:mock,admit:async()=>true,telegram:async()=>{},getProvider:()=>({
 create:(_c,amount)=>{invoices++;return {invoiceId:'test-invoice-'+invoices,amount,expiresAt:new Date(start+86400000).toISOString()};},
 check:id=>({invoiceId:id,status:paid?'PAID':'OPEN',amount:39900,paidAt:new Date(start+10000).toISOString()})})});
 const e={GARDEN_DB:d1,QPAY_PREVIEW:'enabled',QPAY_ORIGIN:origin,QPAY_NEW_SALES:'enabled',QPAY_CAPACITY_BYTES:'96000000',QPAY_GIFTS:{},QPAY_EBARIMT_ENABLED:'enabled',QPAY_RECEIPT_EMAIL_REQUIRED:'enabled',QPAY_RECEIPT_EMAIL_PREVIEW:'synthetic_only',QPAY_RECEIPT_EMAIL_KEY:'a'.repeat(64)};
 const body={tier:0,token:'b'.repeat(64),share:'c'.repeat(64),consent:true,consentVersion:QPAY_CONSENT_VERSION,...consent};
 return {e,body,post:async (route,b)=>w.fetch(new Request(origin+'/garden/qpay/'+route,{method:'POST',headers:{Origin:origin,'content-type':'application/json'},body:JSON.stringify(b)}),e),
  step:async ({pay=paid,add=300001}={})=>{paid=pay;now+=add;return w.scheduled(e);},counts:()=>[invoices,receipts,emails],db:sql,events};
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
test('lost email acknowledgement, bounce or incompatible fractional VAT cannot create a second receipt or email',async()=>{
 for(const options of [{ack:'lost'},{emailStatus:'FAILED'},{vat:1.24}]){
  const t=rig(options);await t.post('begin',t.body);await t.step({pay:true});await t.step();await t.step();
  assert.deepEqual(t.counts(),[1,1,options.vat?0:1]);
  const row=t.db.prepare('SELECT * FROM qpay_receipt_email').get();
  assert.equal(row.state,'support_required');assert.equal(row.cipher,null);assert.equal(row.ddtd,'1'.repeat(33));
 }
});
