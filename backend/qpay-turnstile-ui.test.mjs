import {test} from 'node:test';import assert from 'node:assert/strict';import {createQpayChallenge} from '../qpay-turnstile.mjs';
function harness(){
 let requests=[],renders=[],removed=[];
 function el(){return {style:{},isConnected:true,classList:{add(){}},children:[],append(...x){this.children.push(...x);},setAttribute(){},replaceChildren(){this.children=[];},remove(){}};}
 const world={turnstile:{render(node,config){assert.ok(node);renders.push(config);return 'mock';},remove(id){removed.push(id);}}};
 const dom={createElement:el,head:{append(s){requests.push(s.src);queueMicrotask(()=>s.onload());}}};
 return {world,dom,el,requests,renders,removed};
}
test('Turnstile absent with QPay disabled or site key blank; lazy with both set',async()=>{
 const f=harness(),sdk=f.world.turnstile;delete f.world.turnstile;
 assert.equal(createQpayChallenge('mock-site-key123','',f.dom,f.world),null);
 assert.equal(createQpayChallenge('','https://purchase.example',f.dom,f.world),null);
 const optional=createQpayChallenge('mock-site-key123','https://purchase.example',f.dom,f.world);
 assert.equal(optional.visible,false);assert.deepEqual(f.requests,[]);
 optional.show(f.el(),()=>{});
 f.world.turnstile=sdk;await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(f.requests,['https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit']);
 assert.equal(f.renders[0].action,'qpay_begin');
 optional.hide();
});
test('closing and re-opening discards stale proof; proof is delivered only once',async()=>{
 const f=harness(),w=createQpayChallenge('mock-site-key123','https://purchase.example',f.dom,f.world);
 const got=[];w.show(f.el(),x=>got.push(x));await new Promise(resolve=>setImmediate(resolve));
 const stale=f.renders[0];w.hide();stale.callback('wrong-old-proof');assert.deepEqual(got,[]);
 w.show(f.el(),x=>got.push(x));await new Promise(resolve=>setImmediate(resolve));
 const current=f.renders[1];current.callback('valid-synthetic-proof');current.callback('already-consumed');assert.deepEqual(got,['valid-synthetic-proof']);assert.equal(w.visible,false);
});
