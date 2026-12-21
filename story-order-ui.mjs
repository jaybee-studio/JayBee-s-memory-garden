import {prepareAlbum} from './story-qpay.mjs';
import {rememberOrder,mountOrderLookup} from './order-recovery.mjs';
import {capability,prepareOrder,submit,status,gift,recovery,receive,parseHash} from './story-checkout.mjs?v=album3';
const $=id=>document.getElementById(id);
const node=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e};
function copyButton(label,value){const b=node('button',label);b.onclick=()=>navigator.clipboard.writeText(value).then(()=>b.textContent='✓ Хууллаа').catch(()=>{const t=node('textarea',value);t.readOnly=true;b.after(t);t.select()});return b}
let current=null,modal=null,timer=null,busy=false;
function panel(){modal?.remove();modal=document.createElement('div');modal.className='checkout-panel';const p=document.createElement('div');p.className='panel';modal.append(p);document.body.append(modal);const close=node('button','Хаах');close.onclick=()=>{if(busy)return;clearTimeout(timer);modal.remove();modal=null};p.append(close);return p}
function show(s){current=s;const p=panel(),info=node('div','Төлөв шалгаж байна…');info.setAttribute('role','status');p.append(node('h2','Таны захиалга'),info,copyButton('Захиалгын холбоос хадгалах',recovery(s)));const check=async()=>{if(!modal||!p.isConnected)return;clearTimeout(timer);try{const j=await status(s);if(!p.isConnected)return;if(j.amount!==7900)throw Error('Үнийн мэдээлэл зөрүүтэй.');rememberOrder(j.code,recovery(s));info.replaceChildren(node('p','Захиалга: '+j.code));if(j.status==='paid'&&j.ready){const url=gift(s,j);info.append(node('h3','♡ Төлбөр баталгаажлаа!'),node('p','Бэлгийн холбоосоо хайртай хүндээ илгээгээрэй.'),copyButton('Бэлгийн холбоос хуулах',url));const a=node('a','Бэлгээ нээх');a.href=url;a.target='_blank';a.rel='noopener noreferrer';info.append(a);return}if(j.status==='expired'){info.append(node('p','Хугацаа дууссан. Мөнгө шилжүүлэхгүй.'));return}if(j.status==='pending'&&j.notified){info.append(node('p','Төлөх дүн: 7,900₮'),node('p','Хаан банк · Жавхланбаяр Батбаяр'),node('p','MN940005005127186484'),copyButton('Данс хуулах','MN940005005127186484'),node('p','Гүйлгээний утга: '+j.code),copyButton('Код хуулах',j.code),node('p','Төлбөрөө шилжүүлээд түр хүлээнэ үү. Баталгаажмагц энэ цонх автоматаар шинэчлэгдэнэ.'));}else info.append(node('p',j.status==='paid'?'Бэлгийг бэлтгэж байна…':'Захиалга хараахан баталгаажаагүй. Одоогоор төлбөр шилжүүлэхгүй.'));}catch(err){
 if(!p.isConnected)return;
 info.textContent=err.status===404?'Захиалга олдсонгүй. Төлбөр шилжүүлэхгүй.':'Төлөв тодорхойгүй. Дахин төлөхгүйгээр шалгана уу.';
 const retry=node('button','Төлөв шалгах');retry.onclick=()=>{retry.disabled=true;check()};info.append(retry);return;
}timer=setTimeout(check,5000)};check()}
function orderState(state, demoPhotos){
  const examples=new Set(demoPhotos);
  const blocks=state.blocks.filter(b=>b.type!=='photo'||(
    typeof b.src==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(b.src)&&!examples.has(b.src)
  ));
  if(!blocks.some(b=>b.type==='photo'))throw Error('Дор хаяж нэг өөрийн зураг оруулна уу. Жишээ зургуудыг солих шаардлагагүй.');
  return {...state,blocks};
}
export async function init({getState,onGift,onError,reset, demoPhotos}){let h=parseHash(location.hash);if(h?.type==='gift'){try{onGift(await receive(h))}catch{onError('Бэлгийн холбоос буруу эсвэл бэлэг хараахан бэлэн биш байна.')}return}mountOrderLookup();if(h?.type==='checkout'){current=h;show(h)}
const checkout=$('checkout');
if(location.origin!=='https://dursamj.online')return;
checkout.textContent='Захиалга шалгаж байна…';
checkout.onclick=()=>{};
const banner=document.querySelector('.banner');
banner.textContent='Захиалгын холболтыг шалгаж байна…';
let available=false;try{available=await capability()}catch{}
if(!available){
 banner.textContent='Захиалгын холболт түр тасарлаа. Төлбөр шилжүүлэхгүй.';
 checkout.textContent='Холболтыг дахин шалгах';
 checkout.onclick=()=>current?show(current):init({getState,onGift,onError,reset,demoPhotos});
 return;
}
$('checkout').textContent='7,900₮ · Захиалга өгөх';document.querySelector('header small').textContent='БИДНИЙ ТҮҮХ · 7,900₮';document.querySelector('.banner').textContent='Өөрийн 1–10 зургаар цомгоо бүтээгээрэй. Жишээ зураг захиалгад орохгүй.';$('download').hidden=true;$('download').nextElementSibling.hidden=true;const start=node('button','Шинэ цомог эхлүүлэх');start.onclick=()=>{if(busy)return;if(confirm('Одоогийн цомгийн хэсгүүдийг цэвэрлэх үү? Өмнөх захиалгын холбоосоо хадгалсан эсэхээ шалгаарай.')){current=null;history.replaceState(null,'',location.pathname);reset()}};document.querySelector('.banner').after(start);
$('checkout').onclick=()=>{if(current){show(current);return}if(busy)return;const p=panel();p.append(node('h2','Бидний түүх · 7,900₮'));try{const photos=orderState(getState(),demoPhotos).blocks.filter(b=>b.type==='photo').length;p.append(node('p','Таны '+photos+' зураг захиалгад орно. Үлдсэн жишээ зургууд орохгүй.'));}catch(err){const edit=node('button','Зураг оруулах');edit.type='button';edit.onclick=()=>{modal.remove();modal=null;document.getElementById('blocks')?.scrollIntoView({block:'start',behavior:'smooth'});};p.append(node('p',err.message),edit);return}const form=document.createElement('form');form.innerHTML='<label>Нэр</label><input name="name" required maxlength="100"><label>Facebook нэр эсвэл холбоос</label><input name="facebook" required maxlength="240"><label>Утас (заавал биш)</label><input name="phone" type="tel" maxlength="30"><label class="checkrow"><input type="checkbox" name="consent" required> Зургаа шифрлэн хадгалуулахыг зөвшөөрч байна. Төлөөгүй захиалга 2 цагийн дараа устгагдана.</label><button type="submit" class="primary">Захиалга үүсгэх</button>';const msg=node('p','');msg.setAttribute('role','status');const q=node('button','QPay-ээр төлөх · 7,900₮');q.type='button';q.className='primary';q.style.width='100%';
 const manual=node('details');manual.append(node('summary','Банкны шилжүүлгээр захиалах'),form);
 p.append(q,msg,manual);
 q.onclick=async()=>{
  if(busy||attempt)return;
  busy=true;q.disabled=true;msg.textContent='Цомгийг шифрлэж байна…';
  try{
   const path=await prepareAlbum(orderState(getState(),demoPhotos));
   location.assign(path);
  }catch(err){q.disabled=false;busy=false;msg.textContent=err.name==='QuotaExceededError'?'Төхөөрөмжид зай хүрэлцэхгүй байна.':err.message}
 };
let attempt=null;
form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;const button=form.querySelector('button');button.disabled=true;try{
 const f=Object.fromEntries(new FormData(form));
 if(!f.name.trim()||!f.facebook.trim())throw Error('Нэр, Facebook хаягаа оруулна уу.');
 msg.textContent='Зургийг бэлтгэж байна…';
 const s=attempt??=await prepareOrder(orderState(getState(),demoPhotos));
 q.disabled=true;history.replaceState(null,'',recovery(s));
 msg.textContent='Захиалгыг илгээж байна…';
 let result;
 try{result=await submit(s,{...f,consent:f.consent==='on'})}
 catch(err){
   if([400,413].includes(err.status)){history.replaceState(null,'',location.pathname);attempt=null;q.disabled=false;throw err}
   msg.textContent='Захиалга бүртгэгдсэн эсэхийг шалгаж байна…';
   try{result=await status(s)}catch{
     button.textContent='Ижил захиалгаар дахин оролдох';
     throw Error('Бүртгэл баталгаажаагүй. Мөнгө шилжүүлэхгүй. Энэ цонхыг хаалгүй дахин оролдоно уу.');
   }
 }
 if(result.amount!==7900||!result.code)throw Error('Дүн эсвэл захиалгын код баталгаажаагүй. Төлбөр шилжүүлэхгүй.');
 current=s;delete s.cipher;rememberOrder(result.code,recovery(s));show(s);
}catch(err){msg.textContent=err.message;msg.scrollIntoView({block:'nearest'})}finally{busy=false;button.disabled=false}}}
}
