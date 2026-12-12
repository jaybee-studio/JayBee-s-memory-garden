const amounts=[39900,79900,149900,7900],names=['Нандин дурсамж','Хайрын музей','Мөнхийн цэцэрлэг','Бидний түүх'];
const TTL=7200000,MAX=4800000;
export function paymentCode(){const a=new Uint32Array(1);do{crypto.getRandomValues(a)}while(a[0]>=4294000000);return 'MG'+String(a[0]%1000000).padStart(6,'0')}
export async function reserveOrder(e,th,sh,amount,now,generate=paymentCode){for(let i=0;i<12;i++){const code=generate();try{await e.GARDEN_DB.batch([q(e,"INSERT INTO garden_orders(code,token_hash,amount,status,expires_at) VALUES(?,?,?,'pending',?)",code,th,amount,now+TTL),q(e,"INSERT INTO garden_assets(code,share_hash,state,updated_at) VALUES(?,?,'uploading',?)",code,sh,now)]);return code}catch(err){const existing=await q(e,'SELECT code FROM garden_orders WHERE code=?',code).first();const token=await q(e,'SELECT code FROM garden_orders WHERE token_hash=?',th).first();if(token||!existing)throw err}}throw Error('Payment code allocation exhausted')}
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const q=(e,s,...a)=>e.GARDEN_DB.prepare(s).bind(...a);
const tg=async(e,m,b)=>{const r=await fetch('https://api.telegram.org/bot'+e.BOT_TOKEN+'/'+m,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});const j=await r.json();if(!r.ok||!j.ok)throw Error('telegram');return j.result};
const storage=(e,path,method='GET',body,ct='application/json')=>fetch(e.SUPABASE_URL+'/storage/v1/'+path,{method,headers:{apikey:e.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+e.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':ct},body});
const draft=c=>'object/garden-drafts/'+c+'.mgarden';
const delivery=c=>'object/garden-delivery/'+c+'.mgarden';
async function promote(e,c){const row=await q(e,"SELECT g.code FROM garden_orders g JOIN garden_assets a ON a.code=g.code WHERE g.code=? AND g.status='paid' AND a.state='ready'",c).first();if(!row)return false;
let r=await storage(e,'object/move','POST',JSON.stringify({bucketId:'garden-drafts',sourceKey:c+'.mgarden',destinationBucket:'garden-delivery',destinationKey:c+'.mgarden'}));if(!r.ok){const check=await storage(e,delivery(c),'HEAD');if(!check.ok)return false}
await q(e,"UPDATE garden_assets SET state='delivered' WHERE code=? AND state='ready'",c).run();return true}
export async function cleanup(e,now=Date.now()){
const {results}=await q(e,"SELECT a.code FROM garden_assets a JOIN garden_orders g ON g.code=a.code WHERE g.status='pending' AND g.expires_at<=? AND a.state!='deleted' AND a.updated_at<=? LIMIT 20",now,now-120000).all();
for(const {code} of results){try{const r=await storage(e,draft(code),'DELETE');if(r.ok||r.status===404)await q(e,"UPDATE garden_assets SET state='deleted' WHERE code=? AND EXISTS(SELECT 1 FROM garden_orders WHERE code=? AND status='pending' AND expires_at<=?)",code,code,now).run()}catch{}}
const paid=await q(e,"SELECT a.code FROM garden_assets a JOIN garden_orders g ON g.code=a.code WHERE g.status='paid' AND a.state='ready' LIMIT 10").all();for(const {code} of paid.results)try{await promote(e,code)}catch{}
}
export default {async scheduled(c,e){await cleanup(e)},async fetch(req,e){
const u=new URL(req.url),p=u.pathname,o=req.headers.get('Origin'),allowed=new Set(['https://jackprost247.github.io','https://jaybee-studio.github.io','https://dursamj.online','https://www.dursamj.online',e.ALLOWED_ORIGIN].filter(Boolean)),h={'Access-Control-Allow-Origin':allowed.has(o)?o:'null','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin','Cache-Control':'no-store'};
const reply=(b,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...h,'Content-Type':'application/json'}});
try{
if(p==='/telegram/webhook'){
if(req.method!=='POST'||!e.GARDEN_WEBHOOK_SECRET||req.headers.get('X-Telegram-Bot-Api-Secret-Token')!==e.GARDEN_WEBHOOK_SECRET)return reply({ok:false},403);
const cb=(await req.json()).callback_query;if(!cb)return reply({ok:true});
const code=/^(?:garden_paid|mgpaid):(MG\d{6}|MG-[a-fA-F0-9]{32}|MG-[a-fA-F0-9]{16})$/.exec(cb.data||'')?.[1];if(!code)return reply({ok:true});
if(!String(e.GARDEN_ADMIN_IDS||'').split(',').map(v=>v.trim()).includes(String(cb.from?.id))||String(cb.message?.chat?.id)!==String(e.CHAT_ID)){await tg(e,'answerCallbackQuery',{callback_query_id:cb.id,text:'Эрхгүй',show_alert:true});return reply({ok:true})}
const r=await q(e,"UPDATE garden_orders SET status='paid',paid_at=?,paid_by=? WHERE code=? AND status='pending' AND expires_at>? AND telegram_message=? AND (NOT EXISTS(SELECT 1 FROM garden_assets WHERE code=?) OR EXISTS(SELECT 1 FROM garden_assets WHERE code=? AND state='ready'))",Date.now(),String(cb.from.id),code,Date.now(),String(cb.message.message_id),code,code).run();
const row=await q(e,'SELECT status FROM garden_orders WHERE code=?',code).first();
await tg(e,'answerCallbackQuery',{callback_query_id:cb.id,text:r.meta.changes?'Төлбөр баталгаажлаа':row?.status==='paid'?'Өмнө баталгаажсан':'Хугацаа дууссан эсвэл бэлэн биш',show_alert:true});
if(row?.status==='paid'){try{await promote(e,code)}catch{};await tg(e,'editMessageReplyMarkup',{chat_id:e.CHAT_ID,message_id:cb.message.message_id,reply_markup:{inline_keyboard:[]}}).catch(()=>{})}return reply({ok:true});
}
if(!allowed.has(o))return reply({ok:false},403);if(req.method==='OPTIONS')return new Response(null,{status:204,headers:h});if(req.method!=='POST')return reply({ok:false},405);
if(Number(req.headers.get('Content-Length')||0)>6600000)return reply({ok:false},413);
const b=await req.json();
if(p==='/'){if(b.website)return reply({ok:true});const t=String(b.text||'').trim().slice(0,3500);if(t.length<20)return reply({ok:false},400);await tg(e,'sendMessage',{chat_id:e.CHAT_ID,text:t,disable_web_page_preview:true});return reply({ok:true})}
if(p==='/garden/gift'){if(!valid(b.share))return reply({ok:false},400);const row=await q(e,"SELECT a.code FROM garden_assets a JOIN garden_orders g ON g.code=a.code WHERE a.share_hash=? AND a.state='delivered' AND g.status='paid'",await hash(b.share)).first();if(!row)return reply({ok:false},404);const r=await storage(e,delivery(row.code));if(!r.ok)return reply({ok:false},502);return new Response(r.body,{headers:{...h,'Content-Type':'application/octet-stream'}})}
if(!valid(b.token))return reply({ok:false},400);const th=await hash(b.token);
if(p==='/garden/status'){const row=await q(e,"SELECT g.code,g.amount,g.status,g.expires_at,g.telegram_message,a.state FROM garden_orders g LEFT JOIN garden_assets a ON a.code=g.code WHERE g.token_hash=?",th).first();if(!row)return reply({ok:false},404);return reply({ok:true,code:row.code,amount:row.amount,status:row.status==='pending'&&row.expires_at<=Date.now()?'expired':row.status,ready:row.state==='delivered',notified:!!row.telegram_message,expires_at:row.expires_at})}
if(p!=='/garden/order')return reply({ok:false},404);
if(!Number.isInteger(b.tier)||!amounts[b.tier]||!valid(b.share)||b.website||b.consent!==true||typeof b.name!=='string'||!b.name.trim()||typeof b.facebook!=='string'||!b.facebook.trim()||typeof b.cipher!=='string'||b.cipher.length>6400000)return reply({ok:false},400);
let bytes;try{bytes=Uint8Array.from(atob(b.cipher),c=>c.charCodeAt(0))}catch{return reply({ok:false},400)}if(bytes.length<36||bytes.length>MAX||new TextDecoder().decode(bytes.slice(0,8))!=='MGGIFT01')return reply({ok:false},400);
const sh=await hash(b.share),now=Date.now();
const old=await q(e,"SELECT g.code,g.amount,g.status,g.expires_at,g.telegram_message,a.share_hash FROM garden_orders g LEFT JOIN garden_assets a ON a.code=g.code WHERE g.token_hash=?",th).first();
if(old)return reply({ok:!!old.telegram_message&&old.share_hash===sh&&old.amount===amounts[b.tier]&&old.expires_at>now,code:old.code,amount:old.amount,status:old.status,expires_at:old.expires_at},old.telegram_message&&old.share_hash===sh&&old.amount===amounts[b.tier]&&old.expires_at>now?200:409);
const code=await reserveOrder(e,th,sh,amounts[b.tier],now);
const upload=await storage(e,draft(code),'POST',bytes,'application/octet-stream');if(!upload.ok)return reply({ok:false,code},502);
await q(e,"UPDATE garden_assets SET state='ready',updated_at=? WHERE code=? AND state='uploading'",Date.now(),code).run();
const clean=(v,n)=>String(v||'').slice(0,n);
const msg=await tg(e,'sendMessage',{chat_id:e.CHAT_ID,text:['ДУРСАМЖИЙН ЦЭЦЭРЛЭГ — ШИНЭ ЗАХИАЛГА','Гүйлгээний утга: '+code,'Багц: '+names[b.tier],'Дүн: '+amounts[b.tier]+'₮','Нэр: '+clean(b.name,100),'Facebook: '+clean(b.facebook,240),'Утас: '+clean(b.phone,30),'Огноо: '+clean(b.met,20),'Хүлээн авах: '+clean(b.delivery,20),'Хүсэлт: '+clean(b.notes,800),'Төлбөрөө банкнаас шалгасны дараа баталгаажуулна.'].join('\n'),reply_markup:{inline_keyboard:[[{text:'✅ Төлбөр орсон',callback_data:'garden_paid:'+code}]]}});
await q(e,'UPDATE garden_orders SET telegram_message=? WHERE code=?',String(msg.message_id),code).run();return reply({ok:true,code,amount:amounts[b.tier],status:'pending',expires_at:now+TTL});
}catch{return reply({ok:false},502)}
}};
