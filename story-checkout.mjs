// Candidate integration. No calls are made until a reviewed production build explicitly enables it.
import {sealStory,unsealStory} from './story-crypto.mjs';
const api='https://jaybee.jakj8334.workers.dev';
const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
const enabled=()=>window.STORY_LIVE===true&&location.origin==='https://dursamj.online';
async function request(path,body,raw=false){if(!enabled())throw Error('Preview: бодит захиалга илгээхгүй.');const r=await fetch(api+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('Холболтыг баталгаажуулж чадсангүй.');if(raw)return r.arrayBuffer();const j=await r.json();if(!j.ok)throw Error('Серверийн баталгаажуулалт амжилтгүй.');return j}
export async function prepareOrder(state){const s=await sealStory(state),a=new Uint8Array(await s.bytes.arrayBuffer());let b='';for(let i=0;i<a.length;i+=16384)b+=String.fromCharCode(...a.subarray(i,i+16384));return {token:hex(),share:hex(),key:s.code,cipher:btoa(b)}}
export function recovery(s){return location.origin+location.pathname+'#story-checkout='+s.token+'.'+s.share+'.'+s.key}
export function gift(s,j){if(j.status!=='paid'||!j.ready)throw Error('Төлбөр баталгаажаагүй.');return location.origin+location.pathname+'#story-gift='+s.share+'.'+s.key}
export function submit(s,f){return request('/garden/order',{token:s.token,share:s.share,cipher:s.cipher,tier:3,name:f.name,facebook:f.facebook,phone:f.phone,consent:f.consent===true})}
export function status(s){return request('/garden/status',{token:s.token})}
export async function receive(s){return unsealStory(await request('/garden/gift',{share:s.share},true),s.key)}
