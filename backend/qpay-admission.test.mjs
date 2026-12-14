import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import {qpayAdmission} from './qpay-admission.mjs';
const now=1760000000000,origin='https://preview.example.test';
function rig(){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('./qpay-admission.sql',import.meta.url),'utf8'));
 const e={GARDEN_DB:{prepare(sql){const q=db.prepare(sql);return {bind(...a){return {run:async()=>q.run(...a),first:async()=>q.get(...a)}}}}},QPAY_ORIGIN:origin,QPAY_NEW_INVOICES_PER_15M:'2',QPAY_NEW_INVOICES_PER_CLIENT_15M:'1',QPAY_TURNSTILE_SECRET_KEY:'mock-secret-for-tests-only',QPAY_ADMISSION_RATE_KEY:'different-mock-rate-key-for-tests-only'};
 let requests=0;const mock=async(url,opts)=>{
  requests++;assert.equal(new URL(url).hostname,'challenges.cloudflare.com');assert.equal(opts.redirect,'error');
  const {response,remoteip}=JSON.parse(opts.body);assert.equal(remoteip,undefined);
  // This mock deliberately permits the same valid proof twice, just as eventual
  // propagation may permit repeated upstream responses; D1 still admits once.
  return Response.json({success:response!=='invalid',hostname:response==='wrong-domain'?'other.example.test':'preview.example.test',action:response==='wrong-action'?'other':'qpay_begin'});
 };
 const pass=(ch,order,ip='203.0.113.10',clock=now)=>qpayAdmission(e,new Request(origin,{headers:{'CF-Connecting-IP':ip}}),{challenge:ch},order.repeat(64),clock,mock);
 return {pass,e,db,requests:()=>requests};
}
test('admission fails closed on missing limits, wrong host/action, and invalid proof',async()=>{
 const t=rig();const old=t.e.QPAY_NEW_INVOICES_PER_15M;delete t.e.QPAY_NEW_INVOICES_PER_15M;
 assert.equal(await t.pass('ok','a'),false);assert.equal(t.requests(),0);
 t.e.QPAY_NEW_INVOICES_PER_15M=old;
 for(const bad of ['invalid','wrong-domain','wrong-action',''])assert.equal(await t.pass(bad,'a'),false);
 assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM qpay_invoice_admission').get().n,0);
});
test('global, per-client and challenge replay limits are atomic while the same order is reusable',async()=>{
 const t=rig();const dupe=await Promise.all([t.pass('same-proof','a'),t.pass('same-proof','b','203.0.113.11')]);
 assert.equal(dupe.filter(Boolean).length,1);
 const winner=dupe[0]?'a':'b',ip=dupe[0]?'203.0.113.10':'203.0.113.11';
 assert.equal(await t.pass('',''+winner,'203.0.113.99'),true);
 assert.equal(await t.pass('third-proof','c',ip),false);
 assert.equal(await t.pass('fourth-proof','d','203.0.113.12'),true);
 assert.equal(await t.pass('fifth-proof','e','203.0.113.13'),false);
 assert.equal(await t.pass('sixth-proof','f','203.0.113.13',now+900000),true);
 const rows=t.db.prepare('SELECT * FROM qpay_invoice_admission').all();
 assert.equal(rows.length,3);assert.ok(rows.every(r=>/^[a-f0-9]{64}$/.test(r.client_hash)&&/^[a-f0-9]{64}$/.test(r.proof_hash)&&!JSON.stringify(r).includes('203.0.113.')));
});
