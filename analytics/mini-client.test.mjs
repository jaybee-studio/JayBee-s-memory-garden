import assert from 'node:assert/strict';
import {miniAnalytics} from '../belen/mini-analytics.mjs';
const tick=()=>new Promise(r=>setImmediate(r));
let sent=[], values=new Map();
const input={loc:new URL('https://dursamj.online/belen/?gift=sarfree&utm_source=facebook'),nav:{},doc:{visibilityState:'visible',referrer:'https://facebook.com/sensitive/path'},storage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},post:(url,options)=>{sent.push({url,...options});return Promise.resolve({ok:true})}};
const m=miniAnalytics(input);m.view('sarfree');m.view('sarfree');m.track('preview','sarfree');m.track('preview_complete','sarfree');m.track('free_link','sarfree');m.track('free_link','sarfree');m.track('checkout','sarfree');m.track('paid','sarfree');m.track('preview','catalog');m.track('visit','__proto__');
await tick();assert.equal(sent.length,5);for(const s of sent){assert.deepEqual(Object.keys(JSON.parse(s.body)).sort(),['event','product','source']);assert.equal(JSON.parse(s.body).product,'mini_sarfree');assert.equal(JSON.parse(s.body).source,'facebook');assert.equal(s.credentials,'omit');assert.equal(s.referrerPolicy,'no-referrer');assert(!s.body.includes('sensitive'))}
miniAnalytics(input).view('sarfree');await tick();assert.equal(sent.length,6);assert.equal(JSON.parse(sent[5].body).event,'pageview');
const before=sent.length;
for(const [k,v] of [['loc',new URL('https://dursamj.online/belen/#free=PRIVATE')],['loc',new URL('https://dursamj.online/belen/#invite=PRIVATE')],['loc',new URL('https://dursamj.online/belen/?gift=sar&name=PRIVATE')],['loc',new URL('https://not-live.test/belen/?gift=sar')],['loc',new URL('https://dursamj.online/belen/?gift=__proto__')],['nav',{globalPrivacyControl:true}],['nav',{doNotTrack:'1'}],['doc',{visibilityState:'hidden',referrer:''}]]){
 const q=miniAnalytics({...input,[k]:v});q.view('sar');q.track('checkout','sar');
}
assert.equal(sent.length,before);
const q=miniAnalytics({...input,loc:new URL('https://dursamj.online/belen/?gift=sar&fbclid=PRIVATE')});q.view('sar');q.track('free_link','sar');q.track('checkout','sar');await tick();assert.equal(sent.length,before+3);assert(!sent.some(s=>s.body.includes('PRIVATE')));
console.log('PASS: anonymous product funnel, de-duplication, source, privacy exclusions, checkout/free separation.');
