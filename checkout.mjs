import { QPAY_PREVIEW_API } from './qpay-config.mjs';
import { loadDraft, saveDraft, qpayCall } from './qpay-draft.mjs';
import {rememberOrder,mountOrderLookup} from './order-recovery.mjs';
import {seal} from './gift-crypto.mjs';
const $=id=>document.getElementById(id),dialog=$('mgOrder'),form=$('mgOrderForm'),submit=$('mgOrderSubmit'),status=$('mgOrderStatus'),pay=$('mgPayment');
const api='https://jaybee.jakj8334.workers.dev',names=['Нандин дурсамж','Хайрын музей','Мөнхийн цэцэрлэг'],prices=[39900,79900,149900],hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
let qSession, qSeq=0;
let selected,model,session,busy=false,pollId=0,cipher=null,terminal=false;
const copy=async (s,b)=>{try{await navigator.clipboard.writeText(s);b.textContent='Хууллаа'}catch{b.textContent=s}};
const call=async(path,data)=>{const r=await fetch(api+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});const j=await r.json();if(!r.ok||!j.ok)throw Error('Серверээс баталгаатай хариу ирсэнгүй.');return j};
const gift=document.createElement('button');gift.type='button';gift.className='btn';gift.hidden=true;gift.textContent='Бэлгийн холбоос хуулах';pay.append(gift);
const recovery=document.createElement('button');recovery.type='button';recovery.className='btn';recovery.hidden=true;recovery.textContent='Захиалгаа шалгах холбоос хуулах';pay.append(recovery);
function link(){return location.origin+location.pathname+'#garden='+session.share+'.'+session.key}
function recoveryLink(){return location.origin+location.pathname+'#checkout='+session.token+'.'+session.share+'.'+session.key}
gift.onclick=()=>copy(link(),gift);const openGift=document.createElement('a');openGift.className='btn';openGift.hidden=true;openGift.textContent='Бэлгээ нээж үзэх ♡';openGift.target='_blank';openGift.rel='noopener noreferrer';pay.append(openGift);recovery.onclick=()=>copy(recoveryLink(),recovery);
$('mgCopyBank').onclick=()=>copy('MN940005005127186484',$('mgCopyBank'));$('mgCopyPay').onclick=()=>copy(session.code,$('mgCopyPay'));
function show(j){rememberOrder(j.code,recoveryLink());pay.hidden=false;$('mgPaySummary').textContent='Гүйлгээний утга: '+j.code+' · '+j.amount.toLocaleString('mn-MN')+'₮';$('mgBankDetails').hidden=j.status!=='pending'||!j.notified;$('mgCopyPay').hidden=j.status!=='pending'||!j.notified;gift.hidden=!(j.status==='paid'&&j.ready);openGift.hidden=gift.hidden;if(!gift.hidden)openGift.href=link();terminal=j.status==='expired'||(j.status==='paid'&&j.ready);recovery.hidden=false;$('mgPayState').textContent=j.status==='expired'?'Хугацаа дууссан. Мөнгө шилжүүлэхээс өмнө холбоо барина уу.':j.status==='paid'?(j.ready?'Төлбөр баталгаажлаа. Бэлгийн холбоос бэлэн.':'Төлбөр баталгаажлаа. Бүтээлийг бэлтгэж байна…'):j.notified?'Төлбөр хүлээгдэж байна. Баталгаажмагц автоматаар шинэчлэгдэнэ.':'Захиалга бүрэн бүртгэгдээгүй. Мөнгө шилжүүлэхгүй.';}
async function poll(id){if(id!==pollId||!dialog.open||!session)return;try{const j=await call('/garden/status',{token:session.token});if(id!==pollId)return;session.code=j.code;show(j);if(j.status==='expired'||j.ready)return}catch{if(id===pollId){$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;$('mgPayState').textContent='Төлөв шалгах холболт түр тасарлаа. Одоогоор мөнгө шилжүүлэхгүй.'}}if(id===pollId)setTimeout(()=>poll(id),5000)}
window.openMemoryOrder=(name,price,theme,m=null)=>{if(busy)return;if(qSession){if(!dialog.open)dialog.showModal();void qPoll(++qSeq);return}if(session&&!terminal&&location.hash.startsWith('#checkout=')){if(!dialog.open)dialog.showModal();poll(++pollId);return}if(terminal){history.replaceState(null,'',location.pathname+location.search);terminal=false}pollId++;selected={tier:names.indexOf(name),name,price,theme};model=m;session=null;cipher=null;form.reset();form.hidden=false;pay.hidden=true;gift.hidden=true;openGift.hidden=true;recovery.hidden=true;submit.disabled=false;status.textContent='';$('mgPackage').textContent=name+' · '+theme;$('mgPrice').textContent=price;dialog.showModal()};
$('mgOrderClose').onclick=()=>{if(!busy){pollId++;qSeq++;dialog.close()}};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();else {pollId++;qSeq++}});
$('mgTryPhotos').onclick=()=>{if(busy)return;dialog.close();const f=$('builderForm');f.elements.tier.value=String(Math.max(0,selected.tier));f.elements.tier.onchange?.();f.scrollIntoView({behavior:'smooth'})};
async function compress(m){for(const [size,quality] of [[1200,.76],[900,.65],[640,.55],[480,.43],[360,.35]]){const memories=[];for(const item of m.memories){const img=new Image();img.src=item.imageUrl;await img.decode();const scale=Math.min(1,size/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);memories.push({...item,imageUrl:canvas.toDataURL('image/jpeg',quality)})}const result=await seal({...m,memories});if(result.bytes.size<=4800000)return result}throw Error('Зургийн нийт хэмжээ хэтэрлээ. Зургаа цөөлнө үү.')}
const qr=document.createElement('div');
qr.className='qpayPreview'; qr.hidden=true; pay.append(qr);
const qb=document.createElement('button');qb.type='button';qb.className='btn';qb.hidden=!QPAY_PREVIEW_API;qb.textContent='QPay (тусдаа туршилт)';submit.after(qb);
const recoveryQ=()=>location.origin+location.pathname+'#qpay='+qSession.token+'.'+qSession.share+'.'+qSession.key;
function renderQ(j){
 form.hidden=true;pay.hidden=false;qr.hidden=false;$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;gift.hidden=true;openGift.hidden=true;recovery.hidden=true;
 $('mgPaySummary').textContent=j.code+' · '+j.amount.toLocaleString('mn-MN')+'₮';
 $('mgPayState').textContent=j.ready?'Бэлэг бэлэн.':j.status==='paid'?'Төлбөр батлагдсан. Зураг байршуулж байна…':j.status==='expired'?'Нэхэмжлэхийн хугацаа дууссан.':'QPay төлбөр хүлээгдэж байна.';
 qr.replaceChildren();
 if(j.status==='pending'){
  if(typeof j.qr==='string'&&/^[A-Za-z0-9+/=]{64,300000}$/.test(j.qr)){const image=document.createElement('img');image.src='data:image/png;base64,'+j.qr;image.alt='QPay QR';image.width=180;qr.append(image);}
  for(const u of j.urls||[]){if(!u||typeof u.link!=='string'||!/^[a-z][a-z0-9+-]{1,25}:[/][/]/i.test(u.link)||/^(javascript|data|file|blob|chrome|intent|ftp):/i.test(u.link))continue;const a=document.createElement('a');a.className='btn';a.href=u.link;a.textContent=u.name;a.rel='noreferrer';qr.append(a);}
 }
 const res=document.createElement('button');res.type='button';res.className='btn';res.textContent='Захиалга сэргээх холбоос хуулах';res.onclick=()=>copy(recoveryQ(),res);qr.append(res);
 if(j.ready){const a=document.createElement('a');a.className='btn';a.href=location.origin+location.pathname+'#qpaygift='+qSession.share+'.'+qSession.key;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Бэлгээ нээх';qr.append(a);}
}
async function qPoll(id){
 if(!QPAY_PREVIEW_API||id!==qSeq||!dialog.open||!qSession)return;
 try{
  let j=await qpayCall(QPAY_PREVIEW_API,'status',{token:qSession.token});if(id!==qSeq)return;renderQ(j);
  if(j.status==='paid'&&!j.ready){
   const d=await loadDraft(qSession.token);
   if(!d){$('mgPayState').textContent='Төлсөн захиалгын ноорог энэ төхөөрөмжид алга. Дахин бүү төл. Захиалгын кодоор тусламж авна уу.';return}
   j=await qpayCall(QPAY_PREVIEW_API,'upload',{token:qSession.token,share:qSession.share,cipher:d.cipher});if(id!==qSeq)return;renderQ(j);
   if(j.ready)await saveDraft(qSession.token,null);
  }
  if(j.ready||j.status==='expired'){if(j.status==='expired')await saveDraft(qSession.token,null);return}
 }catch(err){$('mgPayState').textContent=err.message;}
 if(id===qSeq)setTimeout(()=>qPoll(id),5000);
}
qb.onclick=async()=>{
 if(busy||!QPAY_PREVIEW_API||!selected||!model||model.tier!==selected.tier)return;
 const f=new FormData(form);if(f.get('consent')!=='on'||f.get('website'))return;
 busy=true;qb.disabled=true;submit.disabled=true;
 try{
  if(!qSession){
   const result=await compress(model), data=new Uint8Array(await result.bytes.arrayBuffer());let out='';
   for(let i=0;i<data.length;i+=16384)out+=String.fromCharCode(...data.subarray(i,i+16384));const local={token:hex(),share:hex(),key:result.code};
   await saveDraft(local.token,{cipher:btoa(out),tier:selected.tier});
   qSession=local;history.replaceState(null,'',recoveryQ());
  }
  const d=await loadDraft(qSession.token);
  const j=await qpayCall(QPAY_PREVIEW_API,'begin',{token:qSession.token,share:qSession.share,tier:d.tier,consent:true});renderQ(j);void qPoll(++qSeq);
 }catch(err){status.textContent=err.message;}
 finally{busy=false;qb.disabled=false;submit.disabled=!!qSession;}
};
const qm=/^#qpay=([a-f0-9]{64})[.]([a-f0-9]{64})[.]([A-Za-z0-9_-]{43})$/.exec(location.hash);
if(qm&&QPAY_PREVIEW_API){qSession={token:qm[1],share:qm[2],key:qm[3]};form.hidden=true;pay.hidden=false;$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;dialog.showModal();void qPoll(++qSeq);}
form.onsubmit=async e=>{e.preventDefault();if(busy||qSession)return;if(!model||model.tier!==selected.tier){status.textContent='Эхлээд өөрийн зургаар цэцэрлэгээ үүсгэнэ үү.';return}const f=new FormData(form),v=k=>String(f.get(k)||'').trim();if(!v('name')||!v('facebook')||v('website')||f.get('consent')!=='on')return;busy=true;submit.disabled=true;status.textContent='Зургуудыг шифрлэж байна…';try{if(!session){const result=await compress(model);session={token:hex(),share:hex(),key:result.code};const bytes=new Uint8Array(await result.bytes.arrayBuffer());let out='';for(let i=0;i<bytes.length;i+=16384)out+=String.fromCharCode(...bytes.subarray(i,i+16384));cipher=btoa(out)}if(window.GARDEN_PREVIEW===true){status.textContent='Preview: шифрлэлт амжилттай. Бодит захиалга, төлбөр, зураг байршуулалт хийгдээгүй.';return}history.replaceState(null,'',recoveryLink());const j=await call('/garden/order',{token:session.token,share:session.share,cipher,tier:selected.tier,name:v('name'),facebook:v('facebook'),phone:v('phone'),met:v('met'),delivery:v('delivery'),notes:v('notes'),consent:true});if(j.amount!==prices[selected.tier])throw Error('Үнийн мэдээлэл зөрүүтэй.');session.code=j.code;cipher=null;model=null;form.hidden=true;status.textContent='Захиалга бүртгэгдлээ. Шалгах холбоосоо хадгална уу.';pay.hidden=false;recovery.hidden=false;$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;poll(++pollId)}catch(e){status.textContent=e.message+' Дахин оролдоход ижил захиалгын код ашиглана.';if(session&&location.hash.startsWith('#checkout=')){pay.hidden=false;recovery.hidden=false;$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;poll(++pollId)}}finally{busy=false;submit.disabled=false}};
const match=/^#checkout=([a-f0-9]{64})\.([a-f0-9]{64})\.([A-Za-z0-9_-]{43})$/.exec(location.hash);if(match&&window.GARDEN_PREVIEW!==true){session={token:match[1],share:match[2],key:match[3]};form.hidden=true;pay.hidden=false;recovery.hidden=false;$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;dialog.showModal();status.textContent='Захиалгын төлөв шалгаж байна…';poll(++pollId)}

if(!location.hash.startsWith('#garden='))mountOrderLookup();

