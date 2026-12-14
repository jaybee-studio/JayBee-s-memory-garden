import {strict as a} from 'node:assert';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {DatabaseSync} from 'node:sqlite';
const run='1234567890abcdef',secret='b'.repeat(64);
const src=(await readFile('backend/hosted-qa/worker.bundle.mjs','utf8')).replace('REPLACE_WITH_16_LOWERCASE_HEX',run).replace('REPLACE_WITH_64_LOWERCASE_SHA256_HEX',createHash('sha256').update(secret).digest('hex'));
const {default:w}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const db=new DatabaseSync(':memory:');
const d1={prepare(sql){const stmt=db.prepare(sql);const wrap=args=>({run:async()=>({meta:stmt.run(...args)}),first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)})});return {...wrap([]),bind(...args){return wrap(args);}};}};
const files=new Map();let calls=0;
globalThis.fetch=async (u,opts)=>{
 calls++;u=new URL(u);
 a.equal(u.origin,'https://qasynthetic.supabase.co');
 a.equal(opts.headers.Authorization,'Bearer fake-qa-service');
 if(opts.method==='DELETE'){for(const key of JSON.parse(opts.body).prefixes){a.match(key,/^__qa_qpay_1234567890abcdef\/(run7|run30|runlife|runlarge)\/qpay\//);files.delete(key);}return Response.json({});}
 const key=u.pathname.split('garden-delivery/')[1];a.match(key,/^__qa_qpay_1234567890abcdef\/(run7|run30|runlife|runlarge)\/qpay\//);
 if(opts.method==='GET')return files.has(key)?new Response(files.get(key)):Response.json({statusCode:'404'},{status:400});
 if(files.has(key))return Response.json({}, {status:409});files.set(key,new Uint8Array(opts.body));return Response.json({});
};
const env={GARDEN_DB:d1,SUPABASE_URL:'https://qasynthetic.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fake-qa-service'};
const get=(lane,token=secret,action='run')=>w.fetch(new Request('https://worker.example/__qpay_qa_'+run+'/'+lane+'/'+token+'/'+action),env);
a.equal((await get('run7','e'.repeat(64))).status,404);a.equal(calls,0);
for(const [lane,price] of [['run7',134910],['run30',149900],['runlife',174900],['runlarge',149900]]){
 const jobs=[];
 const req=()=>new Request('https://worker.example/__qpay_qa_'+run+'/'+lane+'/'+secret+'/run');
 const go=()=>w.fetch(req(),env,{waitUntil(p){jobs.push(p);}});
 const two=await Promise.all([go(),go()]);
 assertStatus(two[0],202);assertStatus(two[1],202);a.equal(jobs.length,1);
 await Promise.all(jobs);
 const rr=await get(lane,secret,'result'),j=await rr.json();console.log(lane,j);a.equal(rr.status,200);a.equal(j.result.amount,price);a.equal(j.result.mockPaid,1);if(lane==='runlarge')a.ok(j.result.testCiphertextBytes>=4450000&&j.result.testCiphertextBytes<=4550000);a.equal(j.cleanup.ok,true);a.equal(files.size,0);
 a.equal((await go()).status,200);a.equal(jobs.length,1);
 a.equal((await get(lane,secret,'cleanup')).status,200);
 a.equal((await get(lane,secret,'result')).status,404);
}
function assertStatus(r,n){a.equal(r.status,n);}
a.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table'").get().n,0);
