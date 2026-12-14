import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {qpaySupabaseStore} from './qpay-supabase-store.mjs';

const env={QPAY_GIFT_STORAGE:'supabase',SUPABASE_URL:'https://exampleproject.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'placeholder-for-test'};
const bytes=new TextEncoder().encode('encrypted synthetic payload');
const hash=createHash('sha256').update(bytes).digest('hex');
const key='qpay/QMG-'+'b'.repeat(32)+'/'+hash;
test('uses the existing private bucket without replacing files, retries only matching ciphertext',async()=>{
 const paths=[];
 const bucket=new Map();
 const storage=qpaySupabaseStore(env,async(url,opts)=>{
  assert.equal(opts.redirect,'manual');assert.equal(opts.headers.Authorization,'Bearer placeholder-for-test');
  const path=new URL(url).pathname;paths.push(path);
  if(opts.method==='POST'){
   assert.equal(opts.headers['x-upsert'],'false');
   if(bucket.has(path))return Response.json({}, {status:409});
   bucket.set(path,opts.body);return Response.json({});
  }
  if(opts.method==='GET')return bucket.has(path)?new Response(bucket.get(path)):Response.json({statusCode:'404'}, {status:400});
  if(opts.method==='DELETE'){
   assert.deepEqual(JSON.parse(opts.body),{prefixes:[key+'.mgarden']});
   bucket.delete(path+'/'+key+'.mgarden');return Response.json([]);
  }
 });
 await storage.put(key,bytes);await storage.put(key,bytes);
 assert.equal(new TextDecoder().decode(await new Response((await storage.get(key)).body).arrayBuffer()),'encrypted synthetic payload');
 await assert.rejects(storage.put(key,new Uint8Array([7])));
 await assert.rejects(storage.delete('../customer-order'));
 await storage.delete(key);assert.equal(await storage.get(key),null);
 assert.ok(paths.every(p=>p.startsWith('/storage/v1/object/garden-delivery')));
});
test('no accidental enablement or outgoing credentials to another host',()=>{
 assert.equal(qpaySupabaseStore({...env,QPAY_GIFT_STORAGE:'off'}),null);
 assert.equal(qpaySupabaseStore({...env,SUPABASE_URL:'https://example.net'}),null);
 assert.equal(qpaySupabaseStore({...env,SUPABASE_URL:'http://exampleproject.supabase.co'}),null);
});
test('replacement v1 writes and reads its own object key with immutable storage',async()=>{
 const paths=[], versioned=key.slice(0,key.lastIndexOf('/'))+'/v1/'+hash;
 const storage=qpaySupabaseStore(env,async(url,opts)=>{paths.push(new URL(url).pathname);if(opts.method==='GET')return new Response(bytes);if(opts.method==='DELETE')assert.deepEqual(JSON.parse(opts.body),{prefixes:[versioned+'.mgarden']});return Response.json({});});
 await storage.put(versioned,bytes);
 assert.deepEqual(new Uint8Array(await new Response((await storage.get(versioned)).body).arrayBuffer()),bytes);
 await storage.delete(versioned);
 assert.ok(paths.slice(0,2).every(p=>p.endsWith('/v1/'+hash+'.mgarden')));
 await assert.rejects(storage.delete(versioned.replace('/v1/','/v0/')));
});
