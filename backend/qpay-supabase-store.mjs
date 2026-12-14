// Optional QPay storage adapter for the existing private delivery bucket.
// Only its own QPay namespace can be read, written or deleted.
const qpayKey=/^qpay\/QMG-[a-f0-9]{32}\/(?:v[1-9]\d{0,8}\/)?[a-f0-9]{64}$/;
const maxEncrypted=4800000;
const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
export function qpaySupabaseStore(env,request=fetch){
 if(env.QPAY_GIFT_STORAGE!=='supabase'||!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY)return null;
 let u;
 try{u=new URL(env.SUPABASE_URL);}catch{return null}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||u.pathname!=='/'||
    !/^[a-z0-9]+\.supabase\.co$/.test(u.hostname))return null;
 const bucket=u.origin+'/storage/v1/object/garden-delivery';
 const auth={apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY};
 const url=key=>bucket+'/'+key.split('/').map(encodeURIComponent).join('/')+'.mgarden';
 async function missing(r){
  if(r.status===404)return true;
  if(r.status!==400)return false;
  return String((await r.json().catch(()=>({})))?.statusCode)==='404';
 }
 return {
  async put(key,data){
   if(!qpayKey.test(key)||!(data instanceof Uint8Array)||data.length>maxEncrypted||
      await sha(data)!==key.split('/').at(-1))throw Error('Invalid QPay storage object');
   const result=await request(url(key),{method:'POST',redirect:'manual',headers:{...auth,'Content-Type':'application/octet-stream','x-upsert':'false','cache-control':'no-store'},body:data});
   if(result.ok)return;
   if(result.status===400||result.status===409){
    const existing=await request(url(key),{method:'GET',redirect:'manual',headers:auth});
    if(existing.ok){
     const saved=await existing.arrayBuffer();
     if(saved.byteLength===data.length&&await sha(saved)===key.split('/').at(-1))return;
    }
   }
   throw Error('QPay storage write failed');
  },
  async get(key){
   if(!qpayKey.test(key))return null;
   const r=await request(url(key),{method:'GET',redirect:'manual',headers:auth});
   if(!r.ok){if(await missing(r))return null;throw Error('QPay storage read failed');}
   return {body:r.body};
  },
  async delete(key){
   if(!qpayKey.test(key))throw Error('Invalid QPay storage object');
   const r=await request(bucket,{method:'DELETE',redirect:'manual',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({prefixes:[key+'.mgarden']})});
   if(!r.ok&&!(await missing(r)))throw Error('QPay storage delete failed');
  }
 };
}
