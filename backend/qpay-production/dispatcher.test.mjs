import test from 'node:test';
import assert from 'node:assert/strict';
import {composeQpayWorker} from './dispatcher.mjs';
test('only exact QPay paths change; related URLs and original argument/schedule remain intact',async()=>{
 const calls=[],jobs=[],ctx={waitUntil(p){jobs.push(p);}},event={cron:'0 * * * *'},env={QPAY_PREVIEW:'enabled'};
 const legacy={fetch(...args){assert.equal(this,legacy);calls.push(['legacy',...args]);return 'legacy';},scheduled(...args){assert.equal(this,legacy);calls.push(['scheduled',...args]);return 'legacy schedule';}};
 const qpay={fetch(...args){calls.push(['qpay',...args]);return 'qpay';},async scheduled(e){calls.push(['qpay schedule',e]);}};
 const w=composeQpayWorker(legacy,qpay);
 for(const p of ['/garden/qpay-pilot/start','/garden/qpay/pilot','/garden/qpay/status/','/garden/begin','/drafts','/']){
  const req=new Request('https://app.example'+p);
  assert.equal(w.fetch(req,env,ctx),'legacy');assert.deepEqual(calls.pop(),['legacy',req,env,ctx]);
 }
 for(const p of ['begin','status','upload','gift','replace','receipt']){
  const req=new Request('https://app.example/garden/qpay/'+p,{method:'OPTIONS'});
  assert.equal(w.fetch(req,env,ctx),'qpay');assert.deepEqual(calls.pop(),['qpay',req,env,ctx]);
 }
 assert.equal(w.scheduled(event,env,ctx),'legacy schedule');await Promise.all(jobs);
 assert.deepEqual(calls,[['scheduled',event,env,ctx],['qpay schedule',env]]);
 jobs.length=0;w.scheduled(event,{},ctx);assert.equal(jobs.length,0);
});
