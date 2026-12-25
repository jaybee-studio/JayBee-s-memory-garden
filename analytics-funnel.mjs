// Anonymous landing-page counters. No input values, names, photos, order IDs, URL or referrer strings are transmitted.
const origin='https://dursamj.online';
const ENDPOINT='https://dursamj-analytics.jakj8334.workers.dev/event';
const normal=location.origin===origin&&['/','/index.html'].includes(location.pathname)&&!(navigator.globalPrivacyControl||navigator.doNotTrack==='1')&&[...new URLSearchParams(location.search).keys()].every(k=>/^utm_(source|medium|campaign|content|term)$|^fbclid$/.test(k))&&(!location.hash||/^#(packages|quick-gifts|occasion|faq|dg-flower-demo|gardenBuilder|buyer-help)$/.test(location.hash));
if(normal){
  const map={'story-card':'album','gift-garden':'garden','gift-museum':'museum','gift-premium':'premium'};
  const source=(()=>{try{const h=new URL(document.referrer).hostname.toLowerCase();return /(^|\.)facebook\.com$|(^|\.)fb\.com$/.test(h)?'facebook':/(^|\.)instagram\.com$/.test(h)?'instagram':h&&h!==location.hostname?'other':'direct'}catch{return 'direct'}})();
  const sent=new Set();
  const track=(event,product='home',once=true)=>{
    const k=event+':'+product;if(once&&sent.has(k))return;sent.add(k);
    const body=JSON.stringify({event,product,source});
    try{ if(navigator.sendBeacon&&navigator.sendBeacon(ENDPOINT,new Blob([body],{type:'text/plain'})))return;
      fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'text/plain'},body,keepalive:true,credentials:'omit',referrerPolicy:'no-referrer'}).catch(()=>{});
    }catch{}
  };
  const selected=()=>['garden','museum','premium'][Number(document.querySelector('#builderForm select[name="tier"]')?.value)]||'garden';
  let initialized=false;
  const begin=()=>{if(initialized||document.visibilityState!=='visible')return;initialized=true;track('pageview');const day=new Date(Date.now()+28800000).toISOString().slice(0,10);try{if(sessionStorage.getItem('dg_analytics_visit')!==day){sessionStorage.setItem('dg_analytics_visit',day);track('visit')}}catch{track('visit')}};
  begin();document.addEventListener('visibilitychange',begin);
  document.addEventListener('click',e=>{
    if(!e.isTrusted)return;
    const action=e.target.closest('button,a');if(!action)return;
    if(action.matches('#builderOrder')&&!action.disabled){track('checkout',selected());return}
    if(action.matches('#demoEnter')||action.closest('#dg-fd-flowers')){track('demo');return}
    const card=action.closest('#packageGrid > *');const product=map[card?.id];
    if(product){if(action.classList.contains('dg-order-action'))track('interest',product);if(action.classList.contains('dg-demo-action'))track('demo',product);return}
    if(action.closest('#quick-gifts')){const h=action.getAttribute('href')||'';if(h.includes('/hug/'))track('interest','hug');if(h.includes('/urilga/'))track('interest','invitation')}
  },true);
  const observe=()=>{
    const result=document.querySelector('#builderResult');if(!result)return;
    const check=()=>{if(!result.hidden&&result.getClientRects().length>0&&document.querySelector('#builderGallery img'))track('preview',selected())};
    const watch=new MutationObserver(check);watch.observe(result,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});check();
  };
  if(document.querySelector('#builderResult'))observe();else window.addEventListener('load',observe,{once:true});
}
