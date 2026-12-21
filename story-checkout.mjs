// Candidate integration. No calls are made until a reviewed production build explicitly enables it.
import {sealStory,unsealStory} from './story-crypto.mjs';
const api='https://jaybee.jakj8334.workers.dev';
const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
const enabled=()=>location.origin==='https://dursamj.online';
async function request(path,body,raw=false){if(!enabled())throw Error('Preview: бодит захиалга илгээхгүй.');const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),path==='/garden/order'?60000:18000);try{const r=await fetch(api+path,{signal:controller.signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Object.assign(Error(({400:'Нэр, Facebook хаяг болон зургийн хэмжээг шалгана уу.',404:'Захиалга олдсонгүй.',409:'Энэ захиалгын төлөвийг дахин шалгана уу.',413:'Зургийн хэмжээ хэтэрсэн.',429:'Түр хүлээгээд дахин оролдоно уу.'})[r.status]||'Сервер захиалгыг баталгаажуулсангүй.'),{status:r.status});if(raw)return r.arrayBuffer();const j=await r.json();if(!j.ok)throw Error('Серверийн баталгаажуулалт амжилтгүй.');return j}finally{clearTimeout(timer)}}
export async function prepareOrder(state){const s=await sealStory(state),a=new Uint8Array(await s.bytes.arrayBuffer());let b='';for(let i=0;i<a.length;i+=16384)b+=String.fromCharCode(...a.subarray(i,i+16384));return {token:hex(),share:hex(),key:s.code,cipher:btoa(b)}}
export function recovery(s){return location.origin+location.pathname+'#story-checkout='+s.token+'.'+s.share+'.'+s.key}
export function gift(s,j){if(j.status!=='paid'||!j.ready)throw Error('Төлбөр баталгаажаагүй.');return location.origin+location.pathname+'#story-gift='+s.share+'.'+s.key}
export function submit(s,f){return request('/garden/order',{token:s.token,share:s.share,cipher:s.cipher,tier:3,name:f.name,facebook:f.facebook,phone:f.phone,consent:f.consent===true})}
export function status(s){return request('/garden/status',{token:s.token})}
export async function receive(s){return unsealStory(await request(s.qpay?'/garden/qpay/gift':'/garden/gift',{share:s.share},true),s.key)}

export async function capability(){const j=await request('/garden/capabilities',{});return j.story===true&&j.amount===7900}
export function parseHash(hash){
 const q=/^#story-qgift=([a-f0-9]{64})[.]([A-Za-z0-9_-]{43})$/.exec(hash);
 if(q)return {type:'gift',qpay:true,share:q[1],key:q[2]};
 const m=/^#story-(checkout|gift)=([a-f0-9]{64})\.([A-Za-z0-9_-]{43}|[a-f0-9]{64})(?:\.([A-Za-z0-9_-]{43}))?$/.exec(hash);if(!m)return null;if(m[1]==='checkout'&&m[4]&&/^[a-f0-9]{64}$/.test(m[3]))return {type:'checkout',token:m[2],share:m[3],key:m[4]};if(m[1]==='gift'&&!m[4]&&m[3].length===43)return {type:'gift',share:m[2],key:m[3]};return null}
