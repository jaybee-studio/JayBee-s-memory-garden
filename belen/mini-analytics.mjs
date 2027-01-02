// Anonymous mini-gift creator statistics. Never receives form values/URLs.
const ORIGIN='https://dursamj.online';
const ENDPOINT='https://dursamj-analytics.jakj8334.workers.dev/event';
const PRODUCTS=Object.freeze({home:'mini_home',year:'mini_year',wish:'mini_wish',free:'mini_free',sar:'mini_sar',sarfree:'mini_sarfree',catalog:'mini_catalog'});
const EVENTS=new Set(['visit','pageview','preview','preview_complete','free_link','checkout']);
export function miniAnalytics({loc,nav,doc,storage,post,now=Date.now}){
 const params=new URLSearchParams(loc.search);
 const keys=[...params.keys()];
 const enabled=loc.origin===ORIGIN&&['/belen/','/belen/index.html'].includes(loc.pathname)&&!loc.hash&&!(nav.globalPrivacyControl||nav.doNotTrack==='1'||nav.doNotTrack==='yes')&&keys.every(k=>/^(gift|utm_(source|medium|campaign|content|term)|fbclid)$/.test(k))&&params.getAll('gift').length<=1&&(!params.has('gift')||Object.hasOwn(PRODUCTS,params.get('gift'))&&params.get('gift')!=='catalog');
 const source=(()=>{
  const utm=(params.get('utm_source')||'').toLowerCase();
  if(['instagram','ig'].includes(utm))return 'instagram';
  if(['facebook','fb'].includes(utm))return 'facebook';
  try{const host=new URL(doc.referrer).hostname.toLowerCase();
   if(/(^|\.)instagram\.com$/.test(host))return 'instagram';
   if(/(^|\.)facebook\.com$|(^|\.)fb\.com$/.test(host))return 'facebook';
   if(params.has('fbclid'))return 'facebook';
   return host&&host!==loc.hostname?'other':'direct';
  }catch{return params.has('fbclid')?'facebook':'direct'}
 })();
 const sent=new Set();
 function track(event,id){
  if(!enabled||loc.hash||nav.globalPrivacyControl||nav.doNotTrack==='1'||nav.doNotTrack==='yes'||doc.visibilityState!=='visible'||!EVENTS.has(event)||!Object.hasOwn(PRODUCTS,id))return;
  if(id==='catalog'&&!['visit','pageview'].includes(event))return;
  if(event==='free_link'&&!['free','sarfree'].includes(id))return;
  if(event==='checkout'&&!['home','year','wish','sar'].includes(id))return;
  const product=PRODUCTS[id], key=event+':'+product;
  if(sent.has(key))return;
  const day=new Date(now()+28800000).toISOString().slice(0,10);
  const sessionKey='dg_mini_visit_'+product;
  if(event==='visit'){try{if(storage?.getItem(sessionKey)===day){sent.add(key);return}}catch{}}
  sent.add(key);
  const body=JSON.stringify({event,product,source});
  try{
   Promise.resolve(post(ENDPOINT,{method:'POST',headers:{'Content-Type':'text/plain'},body,keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'})).then(r=>{
     if(!r?.ok){sent.delete(key);return}
     if(event==='visit'){try{storage?.setItem(sessionKey,day)}catch{}}
   }).catch(()=>sent.delete(key));
  }catch{sent.delete(key)}
 }
 return Object.freeze({track,view(id){track('pageview',id);track('visit',id)}});
}
export function createMiniAnalytics(){
 let storage;try{storage=sessionStorage}catch{}
 return miniAnalytics({loc:location,nav:navigator,doc:document,storage,post:fetch.bind(globalThis)});
}
