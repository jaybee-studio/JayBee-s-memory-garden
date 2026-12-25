const ORIGIN = 'https://dursamj.online';
const E = new Set(['visit','pageview','interest','demo','preview','checkout']);
const P = new Set(['home','album','garden','museum','premium','hug','invitation']);
const S = new Set(['facebook','instagram','other','direct']);
const HEADERS = {'Access-Control-Allow-Origin':ORIGIN,'Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const resp=(v,s=200)=>Response.json(v,{status:s,headers:HEADERS});
const dayOf=t=>new Date(t+8*3600000).toISOString().slice(0,10);
const labels={home:'Нүүр',album:'Бидний түүх',garden:'Нандин дурсамж',museum:'Хайрын музей',premium:'Мөнхийн цэцэрлэг',hug:'Холоос тэврье',invitation:'Шинэ жилийн урилга'};
async function report(env,day,now=Date.now(),test=false){
  if(!env.ANALYTICS||!env.BOT_TOKEN||!env.CHAT_ID)return false;
  const db=env.ANALYTICS;
  const rows=(await db.prepare('SELECT event,product,source,n FROM dg_counts WHERE day=?').bind(day).all()).results || [];
  const sum=(event,product=null)=>rows.filter(r=>r.event===event&&(!product||r.product===product)).reduce((n,r)=>n+Number(r.n),0);
  const yesterday=dayOf(now-86400000);
  const prior=(await db.prepare('SELECT event, SUM(n) AS n FROM dg_counts WHERE day=? GROUP BY event').bind(yesterday).all()).results||[];
  const previous=e=>Number(prior.find(r=>r.event===e)?.n||0);
  const source=s=>rows.filter(r=>r.event==='visit'&&r.source===s).reduce((n,r)=>n+Number(r.n),0);
  const visits=sum('visit'),views=sum('pageview'),previews=sum('preview'),checkout=sum('checkout'),interest=sum('interest');
  const line=['📊 DURSAMJ.ONLINE · '+(test?'ТУРШИЛТ · ':'')+day,test?'Туршилтын мэдэгдэл (бодит борлуулалт биш)':'Үдшийн хандалтын тайлан (00:00–21:00, УБ)','Зочилсон хөтчийн сесс: '+visits,'Нүүр хуудасны үзэлт: '+views,'Багц сонгосон: '+interest,'Жишээ нээсэн: '+sum('demo'),'Урьдчилж үзсэн: '+previews,'Төлбөрийн цонх нээсэн: '+checkout,'','Сонирхсон багц:'];
  for (const p of ['album','garden','museum','premium','hug','invitation']) line.push('• '+labels[p]+': '+sum('interest',p));
  line.push('','Эх сурвалж (сесс): FB '+source('facebook')+' · IG '+source('instagram')+' · шууд '+source('direct')+' · бусад '+source('other'),'','Өчигдрийн эцсийн дүн: '+previous('visit')+' сесс · '+previous('checkout')+' төлбөрийн цонх','','UI үйлдлийн статистик; төлөгдсөн захиалга биш. Бодит төлбөрийг захиалгын тусдаа мэдэгдлээр баталгаажуулна.');
  if(!test){const lock=await db.prepare('INSERT OR IGNORE INTO dg_reports(day,claimed_at) VALUES(?,?)').bind(day,now).run();if(!lock.meta?.changes)return false;}
  try{
    const response=await fetch('https://api.telegram.org/bot'+env.BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:env.CHAT_ID,text:line.join('\n'),disable_web_page_preview:true})});
    const result=await response.json();if(!response.ok||!result.ok)throw Error('report_delivery_failed');
  }catch(e){throw Error('report_delivery_unconfirmed');}
  if(!test)await db.prepare('UPDATE dg_reports SET delivered_at=? WHERE day=?').bind(now,day).run();
  return true;
}
export default {
  async scheduled(controller,env,ctx){const t=controller.scheduledTime;const d=new Date(t);const test=d.getUTCHours()!==13||d.getUTCMinutes()!==0;ctx.waitUntil(report(env,dayOf(t),t,test));},
  async fetch(req,env){
    const path=new URL(req.url).pathname;
    if(path==='/health'&&req.method==='GET')return resp({ok:true,storage:!!env.ANALYTICS,report_configured:!!env.BOT_TOKEN&&!!env.CHAT_ID});
    if(path!=='/event')return resp({ok:false},404);
    if(req.headers.get('Origin')!==ORIGIN)return resp({ok:false},403);
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...HEADERS,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}});
    if(req.method!=='POST')return resp({ok:false},405);
    if(!env.ANALYTICS)return resp({ok:false},503);
    try{
      const raw=await req.text();if(raw.length>180)return resp({ok:false},413);
      const a=JSON.parse(raw);
      if(!a||Array.isArray(a)||Object.keys(a).sort().join(',')!=='event,product,source'||!E.has(a.event)||!P.has(a.product)||!S.has(a.source))return resp({ok:false},400);
      if((a.event==='visit'||a.event==='pageview')&&a.product!=='home')return resp({ok:false},400);
      await env.ANALYTICS.prepare('INSERT INTO dg_counts(day,event,product,source,n) VALUES(?,?,?,?,1) ON CONFLICT(day,event,product,source) DO UPDATE SET n=n+1').bind(dayOf(Date.now()),a.event,a.product,a.source).run();
      return resp({ok:true});
    }catch{return resp({ok:false},400)}
  }
};
export {report,dayOf};
