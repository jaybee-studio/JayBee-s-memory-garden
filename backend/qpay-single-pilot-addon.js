const wrappedDursamjPilot=(()=>{
const amount=100;
const api='https://api.verify.mn/qpay/invoices';
const safeId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
const enc=new TextEncoder();
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const equal=(x,y)=>typeof x==='string'&&typeof y==='string'&&x.length===64&&y.length===64&&Array.from(x).reduce((n,c,i)=>n|(c.charCodeAt(0)^y.charCodeAt(i)),0)===0;
const str=b=>Array.from(b,x=>String.fromCharCode(x)).join('');
const code64=b=>btoa(str(b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const read=e=>e.PILOT_DB.prepare('SELECT * FROM pilot_test WHERE slot=1').first();
const db=(e,q,...a)=>e.PILOT_DB.prepare(q).bind(...a).run();
const safeLinks=links=>Array.isArray(links)?links.filter(x=>typeof x?.link==='string'&&/^[a-z][a-z0-9+-]{1,25}:[/][/]/i.test(x.link)&&!/^(data|javascript|file|blob|intent|ftp|chrome):/i.test(x.link)).slice(0,20).map(x=>({name:String(x.name).slice(0,50),link:x.link.slice(0,2500)})):[];
const err=(label,status=409)=>Response.json({ok:false,error:label},{status,headers:{'Cache-Control':'no-store'}});
const result=j=>Response.json({ok:true,...j},{headers:{'Cache-Control':'no-store'}});
const status=r=>!r.invoice?'empty':r.paid?'paid':r.expires<=Date.now()?'expired':'pending';
async function sampleGift(){
 const magic=enc.encode('MGGIFT01'), key=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));
 const k=await crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt']);
 const model={tier:0,names:'ТУРШИЛТ • Дурсамжийн цэцэрлэг',letter:'100₮-ийн туршилтын захиалга',since:'2026-12-14',memories:[{imageUrl:'data:image/jpeg;base64,AA=='}]};
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic},k,enc.encode(JSON.stringify(model))));
 return {key:code64(key),data:btoa(str(new Uint8Array([...magic,...iv,...cipher])))};
}
const page='<!doctype html><html lang="mn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Дурсамжийн цэцэрлэг · 100₮ туршилт</title><style>body{background:#17251e;color:#f6efdf;max-width:36rem;margin:3rem auto;padding:1rem;font:17px system-ui}button,a{display:inline-block;padding:.7rem;margin:.2rem;background:#e5c58b;color:#192820;border-radius:.6rem}img{display:block;width:180px;max-width:100%}[hidden]{display:none}</style><h1>100₮ · Нэг удаагийн туршилт</h1><p>Энэ нь нийтийн захиалга биш. Зөвхөн нэг нэхэмжлэх. Дахин төлөхгүй.</p><button id="make" hidden>100₮-ийн нэхэмжлэх үүсгэх</button><button id="check" hidden>Төлөв шалгах</button><p id="message" aria-live="polite"></p><div id="links"></div><script type="module" src="/qpay-pilot/app.js"></script></html>';
const js=`
const token=location.hash.slice(1), q=x=>document.getElementById(x), note=q('message'), links=q('links');
const call=async(route)=>{const r=await fetch('/qpay-pilot/api/'+route,{method:'POST',headers:{Authorization:'Bearer '+token}}),j=await r.json();if(!r.ok)throw Error(j.error);return j};
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));let busy=false;
async function view(j){
 q('make').hidden=j.state!=='empty';q('check').hidden=j.state==='empty';links.replaceChildren();
 note.textContent=j.state==='empty'?'Сервер бэлэн.':j.state==='expired'?'Хугацаа дууссан. Дахин төлөхгүй.':j.state==='paid'?'Төлбөр батлагдсан. Telegram: '+j.telegram:'100₮ · төлбөр хүлээгдэж байна. Дахин төлөхгүй.';
 if(j.state==='pending'){
  if(j.qr){const i=document.createElement('img');i.src='data:image/png;base64,'+j.qr;i.alt='QPay 100 төгрөгийн QR';links.append(i);}
  for(const u of j.urls||[]){const a=document.createElement('a');a.href=u.link;a.textContent=u.name;a.rel='noreferrer';links.append(a);}
 }
 if(j.state==='paid'&&j.gift){
  const a=decode(j.gift.data),k=await crypto.subtle.importKey('raw',decode(j.gift.key.replaceAll('-','+').replaceAll('_','/')+'='),'AES-GCM',false,['decrypt']);
  const data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:a.slice(8,20),additionalData:a.slice(0,8)},k,a.slice(20))));
  const b=document.createElement('p');b.textContent='Жишээ бэлэг нээгдлээ: '+data.names;links.append(b);
 }
}
async function run(route){if(busy)return;busy=true;try{await view(await call(route))}catch{note.textContent='Төлөвийг баталгаажуулж чадсангүй. Дахин бүү төл. «Төлөв шалгах» товчоор шалгана уу.';q('check').hidden=false;}finally{busy=false;}}
q('make').onclick=()=>run('start');q('check').onclick=()=>run('status');await run('status');
`;
function pilot({transport=fetch}={}){
 async function remote(url,opts){
  const r=await transport(url,{...opts,redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error('upstream rejected');return r.json();
 }
 const verify=(e,path,opts={})=>remote(api+path,{...opts,headers:{...opts.headers,Authorization:'Bearer '+e.VERIFY_API_KEY}});
 const tg=(e,method,body)=>remote('https://api.telegram.org/bot'+e.BOT_TOKEN+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const chargeKey=e=>'dursamj-pilot-'+e.PILOT_RUN_ID; // set once; never change during this test
 async function current(e){
  let row=await read(e);if(!row?.invoice)return {state:'empty'};
  if(!row.paid){
   const p=await verify(e,'/'+encodeURIComponent(row.invoice));
   if(p.invoiceId!==row.invoice||p.amount!==amount||!['OPEN','PAID','EXPIRED'].includes(p.status))throw Error('mismatched invoice');
   const t=Date.parse(p.paidAt);
   if(p.status==='PAID'){
    if(!Number.isFinite(t)||t>row.expires||t<row.expires-25*3600000||t>Date.now()+60000)throw Error('mismatched time');
    const gift=JSON.stringify(await sampleGift());
    await db(e,'UPDATE pilot_test SET paid=?,gift=? WHERE slot=1 AND invoice=? AND paid IS NULL',t,gift,row.invoice);row=await read(e);
   }else if(p.status==='EXPIRED'){return {state:'expired'};}
  }
  if(row.paid&&row.tg===0){
   const r=await db(e,'UPDATE pilot_test SET tg=1 WHERE slot=1 AND paid IS NOT NULL AND tg=0');
   if(r.meta.changes===1){
    try{const j=await tg(e,'sendMessage',{chat_id:e.CHAT_ID,text:'ТУРШИЛТ · Дурсамжийн цэцэрлэг\nQPay · 100₮ төлөгдсөн ✅\nКод: '+e.PILOT_RUN_ID});if(j.ok!==true||String(j.result?.chat?.id)!==String(e.CHAT_ID))throw Error('not acknowledged');await db(e,'UPDATE pilot_test SET tg=2 WHERE slot=1 AND tg=1');}
    catch{await db(e,'UPDATE pilot_test SET tg=3 WHERE slot=1 AND tg=1');}
   }
   row=await read(e);
  }
  return {state:status(row),telegram:row.tg===2?'илгээгдсэн':row.tg===3?'алдаатай':row.tg===1?'баталгаажаагүй':'хүлээгдэж байна',gift:row.paid?JSON.parse(row.gift):null};
 }
 return {async fetch(req,e){
  const path=new URL(req.url).pathname;
  const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'unsafe-inline'; frame-ancestors 'none'"};
  if(req.method==='GET'&&(path==='/'||path==='/app.js'))return new Response(path==='/'?page:js,{headers:{...headers,'Content-Type':path==='/'?'text/html;charset=utf-8':'text/javascript;charset=utf-8'}});
  const token=(req.headers.get('Authorization')||'').slice(7);
  if(req.method!=='POST'||!/^[a-f0-9]{64}$/.test(token)||!equal(await hash(token),e.PILOT_TOKEN_HASH))return err('not found',404);
  if(e.PILOT_ENABLED!=='once'||!e.VERIFY_API_KEY||!e.BOT_TOKEN||!e.CHAT_ID||!safeId(e.PILOT_RUN_ID)||!e.PILOT_DB)return err('pilot configuration not ready',503);
  try{
   if(path==='/api/ready'){
    await e.PILOT_DB.prepare('CREATE TABLE IF NOT EXISTS pilot_test (slot INTEGER PRIMARY KEY CHECK(slot=1), invoice TEXT UNIQUE, expires INTEGER, checkout TEXT, paid INTEGER, gift TEXT, tg INTEGER NOT NULL DEFAULT 0)').run();
    await e.PILOT_DB.prepare('INSERT OR IGNORE INTO pilot_test(slot) VALUES(1)').run();
   }
   if(!await read(e))return err('migration missing',503);
   if(path==='/api/ready'){
    const probe=await transport(api+'/dursamj-pilot-readiness-nonexistent',{method:'GET',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+e.VERIFY_API_KEY}});
    if(probe.status!==404)return err('Verify not ready',503);
    const chat=await tg(e,'getChat',{chat_id:e.CHAT_ID});
    if(chat.ok!==true||String(chat.result?.id)!==String(e.CHAT_ID)||!['group','supergroup'].includes(chat.result?.type))return err('Telegram destination not ready',503);
    const bot=await tg(e,'getMe',{}),member=await tg(e,'getChatMember',{chat_id:e.CHAT_ID,user_id:bot.result?.id});
    if(bot.ok!==true||member.ok!==true||!['administrator','member','creator'].includes(member.result?.status))return err('Telegram bot not ready',503);
    return result({ready:true,chatTitle:chat.result.title,bot:bot.result.username,amount});
   }
   if(path==='/api/status'){
    const c=await current(e),r=await read(e);
    return result(c.state==='pending'?{...c,...JSON.parse(r.checkout||'{}')}:c);
   }
   if(path!=='/api/start')return err('not found',404);
   const row=await read(e);
   if(row.invoice){const c=await current(e);return result(c.state==='pending'?{...c,...JSON.parse(row.checkout||'{}')}:c);}
   const j=await verify(e,'',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':chargeKey(e)},body:JSON.stringify({amount,description:'Dursamj TURSHILT '+e.PILOT_RUN_ID})}), expires=Date.parse(j.expiresAt);
   const qr=typeof j.qrImage==='string'&&/^[A-Za-z0-9+/=]{64,300000}$/.test(j.qrImage)?j.qrImage:null, urls=safeLinks(j.urls);
   if(!safeId(j.invoiceId)||j.amount!==amount||!Number.isFinite(expires)||expires<=Date.now()||(!qr&&!urls.length))throw Error('unexpected invoice');
   await db(e,'UPDATE pilot_test SET invoice=?,expires=?,checkout=? WHERE slot=1 AND invoice IS NULL',j.invoiceId,expires,JSON.stringify({qr,urls}));
   if((await read(e)).invoice!==j.invoiceId)throw Error('invoice conflict');
   return result({...await current(e),qr,urls});
  }catch{return err('cannot verify; do not pay again',502);}
 }};
}
return pilot();

})();
