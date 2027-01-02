const ORIGIN = 'https://dursamj.online';
const E = new Set(['visit','pageview','interest','demo','preview','checkout']);
const MINI = new Set(['mini_catalog','mini_home','mini_year','mini_wish','mini_free','mini_sar','mini_sarfree']);
const ME = new Set(['visit','pageview','preview','preview_complete','free_link','checkout']);
const FREE = new Set(['mini_free','mini_sarfree']);
const miniLabels={mini_catalog:'Бэлгийн каталог',mini_home:'Гэртээ харих зам',mini_year:'2026 оны дурсамж',mini_wish:'Нэг хүсэл',mini_free:'Дулаахан мэндчилгээ',mini_sar:'Сар шинийн ерөөл',mini_sarfree:'Сар шинийн мэндчилгээ'};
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
  const sum=(event,product=null)=>rows.filter(r=>r.event===event&&(product?r.product===product:!MINI.has(r.product))).reduce((n,r)=>n+Number(r.n),0);
  const yesterday=dayOf(now-86400000);
  const prior=(await db.prepare("SELECT event, SUM(n) AS n FROM dg_counts WHERE day=? AND product NOT LIKE 'mini_%' GROUP BY event").bind(yesterday).all()).results||[];
  const previous=e=>Number(prior.find(r=>r.event===e)?.n||0);
  const source=(s,mini=false)=>rows.filter(r=>r.event==='visit'&&r.source===s&&MINI.has(r.product)===mini).reduce((n,r)=>n+Number(r.n),0);
  const miniSum=(event)=>rows.filter(r=>MINI.has(r.product)&&r.event===event).reduce((n,r)=>n+Number(r.n),0);
  const visits=sum('visit'),views=sum('pageview'),previews=sum('preview'),checkout=sum('checkout'),interest=sum('interest');
  const line=['📊 DURSAMJ.ONLINE · '+(test?'ТУРШИЛТ · ':'')+day,test?'Туршилтын мэдэгдэл (бодит борлуулалт биш)':'Үдшийн хандалтын тайлан (00:00–21:00, УБ)','Нүүр хуудасны сесс: '+visits,'Нүүр хуудасны үзэлт: '+views,'Багцын товч дарсан: '+interest,'Жишээ нээсэн: '+sum('demo'),'Урьдчилж үзсэн: '+previews,'Төлбөр рүү шилжих товч дарсан: '+checkout,'','Сонирхсон багц:'];
  for (const p of ['album','garden','museum','premium','hug','invitation']) line.push('• '+labels[p]+': '+sum('interest',p));
  line.push('','Бяцхан бэлэг · бүтээгдэхүүн тус бүрийн сесс (давхардаж болно): '+miniSum('visit'),'Загварын үзэлт: '+miniSum('pageview'),'Урьдчилж үзэж эхэлсэн: '+miniSum('preview'),'Захиа хүртэл үзсэн: '+miniSum('preview_complete'),'Үнэгүй холбоос үүсгэсэн: '+miniSum('free_link'),'QPay руу шилжих оролдлого: '+miniSum('checkout'));
  for(const p of MINI)line.push('• '+miniLabels[p]+': '+sum('visit',p)+' сесс · '+sum('preview',p)+' туршилт · '+sum('free_link',p)+' үнэгүй холбоос · '+sum('checkout',p)+' төлбөрийн алхам');
  line.push('','Бяцхан бэлгийн эх сурвалж: FB '+source('facebook',true)+' · IG '+source('instagram',true)+' · шууд '+source('direct',true)+' · бусад '+source('other',true));
  line.push('','Нүүрийн эх сурвалж (сесс): FB '+source('facebook')+' · IG '+source('instagram')+' · шууд '+source('direct')+' · бусад '+source('other'),'','Өчигдрийн эцсийн дүн: '+previous('visit')+' сесс · '+previous('checkout')+' төлбөр рүү шилжих товч','','Бодит төлбөр: энэ тайлангаас тогтоохгүй. Төлбөр баталгаажсан эсэхийг захиалгын тусдаа мэдэгдлээр шалгана.');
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
      if(!a||Array.isArray(a)||Object.keys(a).sort().join(',')!=='event,product,source'||!S.has(a.source))return resp({ok:false},400);
      if(MINI.has(a.product)){
        if(!ME.has(a.event)||(a.product==='mini_catalog'&&!['visit','pageview'].includes(a.event))||(a.event==='free_link'&&!FREE.has(a.product))||(a.event==='checkout'&&FREE.has(a.product)))return resp({ok:false},400);
      }else if(!E.has(a.event)||!P.has(a.product)||(['visit','pageview'].includes(a.event)&&a.product!=='home'))return resp({ok:false},400);
      await env.ANALYTICS.prepare('INSERT INTO dg_counts(day,event,product,source,n) VALUES(?,?,?,?,1) ON CONFLICT(day,event,product,source) DO UPDATE SET n=n+1').bind(dayOf(Date.now()),a.event,a.product,a.source).run();
      return resp({ok:true});
    }catch{return resp({ok:false},400)}
  }
};
export {report,dayOf};
