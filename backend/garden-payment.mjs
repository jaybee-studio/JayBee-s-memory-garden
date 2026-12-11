// Mount these routes on the existing Telegram Worker; leave portfolio routes intact.
const prices=[39900,79900,149900],names=['Нандин дурсамж','Хайрын музей','Мөнхийн цэцэрлэг'];
const origin='https://dursamj.online';
const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'POST,OPTIONS'}});
async function tg(env,method,body){const r=await fetch('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json();if(!r.ok||!j.ok)throw Error('Telegram failed');return j.result}
export async function gardenPayment(request,env){
const path=new URL(request.url).pathname;
if(!['/garden/order','/garden/status','/garden/telegram'].includes(path))return null;
if(!env.GARDEN_DB||!env.TELEGRAM_BOT_TOKEN||!env.GARDEN_CHAT_ID||!env.GARDEN_ADMIN_IDS||!env.GARDEN_WEBHOOK_SECRET)return json({ok:false},503);
if(request.method==='OPTIONS')return json({});
if(request.method!=='POST')return json({ok:false},405);
if(path==='/garden/telegram'&&request.headers.get('X-Telegram-Bot-Api-Secret-Token')!==env.GARDEN_WEBHOOK_SECRET)return json({ok:false},403);
let b;try{b=await request.json()}catch{return json({ok:false},400)}
const db=env.GARDEN_DB;
if(path==='/garden/telegram'){
const q=b.callback_query,code=q?.data?.match(/^mgpaid:(MG-[A-F0-9]{16})$/)?.[1];
if(!code)return json({ok:true});
if(String(q.message?.chat?.id)!==String(env.GARDEN_CHAT_ID)||!env.GARDEN_ADMIN_IDS.split(',').map(s=>s.trim()).includes(String(q.from?.id))){await tg(env,'answerCallbackQuery',{callback_query_id:q.id,text:'Зөвшөөрөлгүй',show_alert:true});return json({ok:true});}
const r=await db.prepare("UPDATE garden_orders SET status='paid', paid_at=?, paid_by=? WHERE code=? AND status='pending' AND expires_at>? AND telegram_message=? RETURNING code").bind(Date.now(),String(q.from.id),code,Date.now(),String(q.message.message_id)).first();
await tg(env,'answerCallbackQuery',{callback_query_id:q.id,text:r?'Төлбөр баталгаажлаа':'Аль хэдийн баталгаажсан эсвэл хугацаа дууссан'});
if(r)await tg(env,'editMessageReplyMarkup',{chat_id:env.GARDEN_CHAT_ID,message_id:q.message.message_id,reply_markup:{inline_keyboard:[]}});
return json({ok:true});
}
if(request.headers.get('Origin')!==origin)return json({ok:false},403);
if(!/^[a-f0-9]{64}$/.test(b.token||''))return json({ok:false},400);
const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(b.token))),n=>n.toString(16).padStart(2,'0')).join('');
if(path==='/garden/status'){const r=await db.prepare('SELECT code,amount,status,expires_at FROM garden_orders WHERE token_hash=?').bind(hash).first();return r?json({ok:true,...r,status:r.status==='pending'&&r.expires_at<=Date.now()?'expired':r.status}):json({ok:false},404)}
if(!Number.isInteger(b.tier)||!prices[b.tier]||b.website||b.consent!==true||typeof b.name!=='string'||!b.name.trim()||typeof b.facebook!=='string'||!b.facebook.trim())return json({ok:false},400);
const code='MG-'+crypto.randomUUID().replaceAll('-','').slice(0,16).toUpperCase(),expires=Date.now()+7200000;
const inserted=await db.prepare("INSERT INTO garden_orders(code,token_hash,amount,status,expires_at) VALUES(?,?,?,'pending',?) ON CONFLICT(token_hash) DO NOTHING RETURNING code").bind(code,hash,prices[b.tier],expires).first();
if(!inserted){const row=await db.prepare('SELECT code,amount,status,expires_at,telegram_message FROM garden_orders WHERE token_hash=?').bind(hash).first();return json({ok:!!row.telegram_message,code:row.code,amount:row.amount,status:row.status,expires_at:row.expires_at},row.telegram_message?200:409)}
const clean=(v,n)=>String(v||'').slice(0,n);
try{const m=await tg(env,'sendMessage',{chat_id:env.GARDEN_CHAT_ID,text:['ДУРСАМЖИЙН ЦЭЦЭРЛЭГ — ШИНЭ ЗАХИАЛГА','Гүйлгээний утга: '+code,'Багц: '+names[b.tier],'Дүн: '+prices[b.tier]+'₮','Нэр: '+clean(b.name,100),'Facebook: '+clean(b.facebook,240),'Утас: '+clean(b.phone,30),'Танилцсан: '+clean(b.met,20),'Хүлээн авах: '+clean(b.delivery,20),'Хүсэлт: '+clean(b.notes,1000),'Банкны орлогыг шалгасны дараа баталгаажуулна.'].join('\n'),reply_markup:{inline_keyboard:[[{text:'✅ Төлбөр орсон',callback_data:'mgpaid:'+code}]]}});
await db.prepare('UPDATE garden_orders SET telegram_message=? WHERE code=?').bind(String(m.message_id),code).run();return json({ok:true,code,amount:prices[b.tier],status:'pending',expires_at:expires})}catch{return json({ok:false,code},502)}
}
}