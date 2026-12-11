const enc=new TextEncoder();
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const caps=[20,50,100],prices=[39900,79900,149900];
function fail(status){throw {status}}
const expired=g=>g.payment_status==='pending'&&Date.parse(g.expires_at)<=Date.now();
async function purgeExpired(env){const root=env.SUPABASE_URL.replace(/\/$/,''),key=env.SUPABASE_SERVICE_ROLE_KEY;const call=async(path,opts={})=>{const r=await fetch(root+path,{...opts,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',...opts.headers}});if(!r.ok)throw Error('cleanup '+r.status);return r};const cutoff=new Date(Date.now()-5*60*1000).toISOString();const rows=await (await call('/rest/v1/garden_orders_v2?payment_status=eq.pending&expires_at=lt.'+encodeURIComponent(cutoff)+'&select=id&limit=20')).json();for(const g of rows){try{const photos=await (await call('/rest/v1/garden_photos_v2?garden_id=eq.'+g.id+'&select=id')).json();if(photos.length)await call('/storage/v1/object/garden-v2',{method:'DELETE',body:JSON.stringify({prefixes:photos.map(p=>g.id+'/'+p.id)})});await call('/rest/v1/garden_orders_v2?id=eq.'+g.id+'&payment_status=eq.pending&expires_at=lt.'+encodeURIComponent(cutoff),{method:'DELETE'})}catch{console.error('Expired draft cleanup will retry')}}}

function validImage(b,m){return m==='image/jpeg'&&b[0]===255&&b[1]===216&&b[2]===255||m==='image/png'&&[137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x)||m==='image/webp'&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP'}
export default {async scheduled(_event,env,ctx){ctx.waitUntil(purgeExpired(env))},async fetch(req,env){
 const origin=req.headers.get('Origin'), allowed=env.ALLOWED_ORIGIN;
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...(origin===allowed?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'}:{})};
 const out=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{...headers,'Content-Type':'application/json'}});
 const bearer=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
 const url=new URL(req.url),p=url.pathname.split('/').filter(Boolean),method=req.method;
 if(origin&&origin!==allowed)return out({ok:false},403);
 if(method==='OPTIONS')return new Response(null,{status:204,headers});
 if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY||!env.TURNSTILE_SECRET||!env.ADMIN_TOKEN||!allowed)return out({ok:false,error:'not configured'},503);
 const root=env.SUPABASE_URL.replace(/\/$/,'');const key=env.SUPABASE_SERVICE_ROLE_KEY;
 async function api(path,options={}){let r=await fetch(root+path,{...options,headers:{apikey:key,Authorization:'Bearer '+key,...options.headers}});if(!r.ok)fail(r.status===409?409:502);return r}
 async function db(table,query='',method='GET',body){return (await api('/rest/v1/'+table+'?'+query,{method,headers:{'Content-Type':'application/json',Prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{})})).json()}
 async function input(){if(Number(req.headers.get('Content-Length')||0)>10000)fail(413);let t=await req.text();if(t.length>10000)fail(413);try{return JSON.parse(t)}catch{fail(400)}}
 async function getGarden(id){if(!uuid.test(id))fail(404);let rows=await db('garden_orders_v2','id=eq.'+id);if(!rows.length)fail(404);return rows[0]}
 async function access(g,ownerOnly=false){if(expired(g))fail(410);if(!/^[0-9a-f]{64}$/.test(bearer))fail(404);let h=await hash(bearer);if(h===g.owner_hash)return 'owner';if(!ownerOnly&&g.payment_status==='paid'&&h===g.viewer_hash)return 'viewer';fail(404)}
 const storage=(g,id)=>'/storage/v1/object/garden-v2/'+g+'/'+id;
 try{
 if(p[0]==='drafts'&&p.length===1&&method==='POST'){
  let x=await input();if(!Number.isInteger(x.tier)||x.tier<0||x.tier>2||typeof x.names!=='string'||!x.names.trim()||x.names.length>80||typeof x.letter!=='string'||x.letter.length>2000||!/^\d{4}-\d{2}-\d{2}$/.test(x.since)||typeof x.challenge!=='string')fail(400);
  let challenge=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:x.challenge})});if(!(await challenge.json()).success)fail(403);
  let secret=token();let g=(await db('garden_orders_v2','','POST',{owner_hash:await hash(secret),tier:x.tier,names:x.names.trim(),since:x.since,letter:x.letter}))[0];
  return out({id:g.id,ownerToken:secret,price:g.price,paymentStatus:g.payment_status,expiresAt:g.expires_at},201);
 }
 if(p[0]!=='drafts'||!p[1])fail(404);let g=await getGarden(p[1]);
 if(p[2]==='confirm'&&method==='POST'){
  if(!bearer||await hash(bearer)!==await hash(env.ADMIN_TOKEN))fail(403);
  let x=await input();if(!x.orderRef||!/^MG-[0-9]{8}-[A-Z0-9]{8}$/.test(x.orderRef)||typeof x.paymentReference!=='string'||!x.paymentReference.trim()||x.paymentReference.length>120||x.amount!==prices[g.tier])fail(400);
  if(g.payment_status!=='pending')fail(409);if(expired(g))fail(410);
  let updated=await db('garden_orders_v2','id=eq.'+g.id+'&payment_status=eq.pending&expires_at=gt.'+encodeURIComponent(new Date().toISOString()),'PATCH',{order_ref:x.orderRef,payment_reference:x.paymentReference.trim(),payment_status:'paid',paid_at:new Date().toISOString()});if(updated.length!==1)fail(409);return out({ok:true,paymentStatus:'paid'});
 }
 if(p[2]==='share'&&method==='POST'){await access(g,true);if(g.payment_status!=='paid')fail(403);let secret=token();await db('garden_orders_v2','id=eq.'+g.id,'PATCH',{viewer_hash:await hash(secret)});return out({viewerToken:secret,id:g.id})}
 if(p[2]==='photos'&&method==='PUT'){
  await access(g,true);if(g.payment_status!=='pending')fail(409);
  let pos=Number(p[3]),mime=req.headers.get('Content-Type');if(!Number.isInteger(pos)||pos<0||pos>=caps[g.tier]||!['image/jpeg','image/png','image/webp'].includes(mime))fail(400);
  let size=Number(req.headers.get('Content-Length'));if(!size||size>2097152)fail(413);
  let bytes=new Uint8Array(await req.arrayBuffer());if(bytes.length!==size||!validImage(bytes,mime))fail(400);
  let id=crypto.randomUUID();await db('garden_photos_v2','','POST',{id,garden_id:g.id,position:pos,mime,bytes:size});
  try{await api(storage(g.id,id),{method:'POST',headers:{'Content-Type':mime,'x-upsert':'false'},body:bytes});await db('garden_photos_v2','id=eq.'+id,'PATCH',{ready:true});}catch(e){try{await api(storage(g.id,id),{method:'DELETE'})}catch{};await db('garden_photos_v2','id=eq.'+id,'DELETE');throw e}
  return out({ok:true,id},201);
 }
 if(p[2]==='photos'&&method==='GET'&&uuid.test(p[3]||'')){await access(g);let rows=await db('garden_photos_v2','id=eq.'+p[3]+'&garden_id=eq.'+g.id+'&ready=eq.true');if(!rows.length)fail(404);let r=await api('/storage/v1/object/authenticated/garden-v2/'+g.id+'/'+p[3]);return new Response(r.body,{headers:{...headers,'Content-Type':rows[0].mime}})}
 if(p.length===2&&method==='GET'){let role=await access(g);let photos=await db('garden_photos_v2','garden_id=eq.'+g.id+'&ready=eq.true&select=id,position,mime&order=position');return out({id:g.id,role,tier:g.tier,names:g.names,since:g.since,letter:g.letter,paymentStatus:g.payment_status,expiresAt:g.expires_at,photos})}
 fail(404);
 }catch(e){return out({ok:false,error:e.status?'request rejected':'server error'},e.status||500)}
}};
