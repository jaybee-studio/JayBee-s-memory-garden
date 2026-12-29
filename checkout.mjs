const hugOrder=new URLSearchParams(location.search).get('hug')==='1'&&location.hash.startsWith('#qpay=');
const miniOrder=new URLSearchParams(location.search).get('mini')==='1'&&location.hash.startsWith('#qpay=');
const inviteName=miniOrder?'Бяцхан бэлэг':hugOrder?'Тэврэлт':'Шинэ жилийн урилга';
const inviteLinkLabel=miniOrder?'Бэлгийн холбоос':hugOrder?'Тэврэлтийн холбоос':'Урилгын холбоос';
const inviteOpenLabel=miniOrder?'Бэлгээ нээх':hugOrder?'Тэврэлтээ нээх':'Урилгаа нээх';
const inviteGiftPath=miniOrder?'/belen/#invite=':hugOrder?'/hug/#invite=':'/urilga/?v=mini1#invite=';
import * as qConfig from './qpay-config.mjs?v=8640b8f';
import { createQpayChallenge } from './qpay-turnstile.mjs?v=watch4';
const { QPAY_PREVIEW_API, QPAY_TURNSTILE_SITE_KEY, QPAY_NEW_CHECKOUT_ENABLED=false }=qConfig;
const openQpayCheckout=!!(QPAY_PREVIEW_API&&QPAY_TURNSTILE_SITE_KEY&&QPAY_NEW_CHECKOUT_ENABLED);
const policyNotice=document.getElementById('qpay-policy-state');
if(openQpayCheckout&&policyNotice)policyNotice.textContent='QPay-ээр шинэ захиалга авах үед банкны шилжүүлэг тусдаа сонголт хэвээр байна.';
import { QPAY_BANK_LABEL, QPAY_CONSENT_VERSION, QPAY_PREMIUM_PLANS } from './qpay-terms.mjs';
import { loadDraft, saveDraft, qpayCall } from './qpay-draft.mjs?v=timeout2';
import {rememberOrder,mountOrderLookup} from './order-recovery.mjs?v=mini1';
import {seal,unseal} from './gift-crypto.mjs';
const $=id=>document.getElementById(id),dialog=$('mgOrder'),form=$('mgOrderForm'),submit=$('mgOrderSubmit'),status=$('mgOrderStatus'),pay=$('mgPayment');
const api='https://jaybee.jakj8334.workers.dev',names=['Нандин дурсамж','Хайрын музей','Мөнхийн цэцэрлэг'],prices=[39900,79900,149900],hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
let qSession, qSeq=0;
// Automatic bank fallback is safe only for a fresh local attempt whose every QPay rejection happened before invoice creation.
let qMayUseBank=false;
let selected,model,session,busy=false,pollId=0,cipher=null,terminal=false;
const copy=async (s,b)=>{try{await navigator.clipboard.writeText(s);b.textContent='Хууллаа'}catch{b.textContent=s}};
const call=async(path,data)=>{const r=await fetch(api+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});const j=await r.json();if(!r.ok||!j.ok)throw Error('Серверээс баталгаатай хариу ирсэнгүй.');return j};
const gift=document.createElement('button');gift.type='button';gift.className='btn';gift.hidden=true;gift.textContent='Бэлгийн холбоос хуулах';pay.append(gift);
const recovery=document.createElement('button');recovery.type='button';recovery.className='btn';recovery.hidden=true;recovery.textContent='Захиалгаа шалгах холбоос хуулах';pay.append(recovery);
function link(){return location.origin+location.pathname+'#garden='+session.share+'.'+session.key}
function recoveryLink(){return location.origin+location.pathname+'#checkout='+session.token+'.'+session.share+'.'+session.key}
gift.onclick=()=>copy(link(),gift);const openGift=document.createElement('a');openGift.className='btn';openGift.hidden=true;openGift.textContent='Бэлгээ нээж үзэх ♡';openGift.target='_blank';openGift.rel='noopener noreferrer';pay.append(openGift);recovery.onclick=()=>copy(recoveryLink(),recovery);
$('mgCopyBank').onclick=()=>copy('MN940005005127186484',$('mgCopyBank'));$('mgCopyPay').onclick=()=>copy(session.code,$('mgCopyPay'));
function show(j){dialog.classList.remove('qpayFocused');rememberOrder(j.code,recoveryLink());pay.hidden=false;$('mgPaySummary').textContent='Гүйлгээний утга: '+j.code+' · '+j.amount.toLocaleString('mn-MN')+'₮';$('mgBankDetails').hidden=j.status!=='pending'||!j.notified;$('mgCopyPay').hidden=j.status!=='pending'||!j.notified;gift.hidden=!(j.status==='paid'&&j.ready);openGift.hidden=gift.hidden;if(!gift.hidden)openGift.href=link();terminal=j.status==='expired'||(j.status==='paid'&&j.ready);recovery.hidden=false;$('mgPayState').textContent=j.status==='expired'?'Хугацаа дууссан. Мөнгө шилжүүлэхээс өмнө холбоо барина уу.':j.status==='paid'?(j.ready?'Төлбөр баталгаажлаа. Бэлгийн холбоос бэлэн.':'Төлбөр баталгаажлаа. Бүтээлийг бэлтгэж байна…'):j.notified?'Төлбөр хүлээгдэж байна. Баталгаажмагц автоматаар шинэчлэгдэнэ.':'Захиалга бүрэн бүртгэгдээгүй. Мөнгө шилжүүлэхгүй.';}
async function poll(id){if(id!==pollId||!dialog.open||!session)return;try{const j=await call('/garden/status',{token:session.token});if(id!==pollId)return;session.code=j.code;show(j);if(j.status==='expired'||j.ready)return}catch{if(id===pollId){$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;$('mgPayState').textContent='Төлөв шалгах холболт түр тасарлаа. Одоогоор мөнгө шилжүүлэхгүй.'}}if(id===pollId)setTimeout(()=>poll(id),5000)}
window.openMemoryOrder=(name,price,theme,m=null)=>{if(busy)return;if(qSession){if(!dialog.open)dialog.showModal();void qPoll(++qSeq);return}if(session&&!terminal&&location.hash.startsWith('#checkout=')){if(!dialog.open)dialog.showModal();poll(++pollId);return}if(terminal){history.replaceState(null,'',location.pathname+location.search);terminal=false}if(!m&&window.startGardenBuilder?.(names.indexOf(name)))return;pollId++;selected={tier:names.indexOf(name),name,price,theme};model=m;session=null;cipher=null;form.reset();form.hidden=false;pay.hidden=true;gift.hidden=true;openGift.hidden=true;recovery.hidden=true;submit.disabled=false;status.textContent='';prepareQPurchase();$('mgPackage').textContent=name+' · '+theme;$('mgPrice').textContent=price;dialog.showModal()};
$('mgOrderClose').onclick=()=>{if(!busy){if(warnPendingDelivery()&&!confirm('Бэлэг хараахан бэлэн болоогүй. Захиалгын холбоосоо хадгалсан бол энэ хөтчөөс үргэлжлүүлж болно. Хаах уу?'))return;pollId++;qSeq++;qChallenge?.hide();qProof=null;dialog.close()}};dialog.addEventListener('cancel',e=>{if(busy||warnPendingDelivery())e.preventDefault();else {pollId++;qSeq++;qChallenge?.hide();qProof=null;}});
$('mgTryPhotos').onclick=()=>{if(busy)return;dialog.close();if(window.startGardenBuilder?.(Math.max(0,selected.tier)))return;const f=$('builderForm');f.elements.tier.value=String(Math.max(0,selected.tier));f.elements.tier.onchange?.();f.scrollIntoView({behavior:'smooth'})};
async function compress(m,key){for(const [size,quality] of [[1200,.76],[900,.65],[640,.55],[480,.43],[360,.35]]){const memories=[];for(const item of m.memories){const img=new Image();img.src=item.imageUrl;await img.decode();const scale=Math.min(1,size/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);memories.push({...item,imageUrl:canvas.toDataURL('image/jpeg',quality)})}const result=await seal({...m,memories},key);if(result.bytes.size<=4800000)return result}throw Error('Зургийн нийт хэмжээ хэтэрлээ. Зургаа цөөлнө үү.')}
const qChallenge=createQpayChallenge(QPAY_TURNSTILE_SITE_KEY,QPAY_PREVIEW_API);
let qProof=null;
function oneChallengeProof(){const proof=qProof;qProof=null;return proof?{challenge:proof}:{};}
function requestChallenge(container,resume){
 if(!qChallenge||!qSession)return false;
 const orderToken=qSession.token;
 qChallenge.show(container,proof=>{if(qSession?.token!==orderToken||!dialog.open)return;qProof=proof;if(resume){qInfo('Шалгалт дууслаа. QR үүсгэж байна…');void qPoll(++qSeq);}else qb.click();});
 return true;
}
const qRetryProof=document.createElement('button');qRetryProof.type='button';qRetryProof.className='btn qpayGuardHidden';qRetryProof.hidden=true;qRetryProof.textContent='Шалгалтыг дахин нээх';
qRetryProof.onclick=()=>{qRetryProof.hidden=true;requestChallenge(pay,true);};pay.append(qRetryProof);
const qVisibility=document.createElement('style');qVisibility.textContent=`
.qpayGuardHidden[hidden],#mgOrder [hidden]{display:none!important}
#mgOrder.qpayFocused > .eyebrow,#mgOrder.qpayFocused > h2+p,#mgOrder.qpayFocused [data-manual-only]{display:none}
#mgOrder .qpayCheckout{margin:16px 0 12px;padding:18px;background:#fff9f1;border:1px solid #dfcbb6;border-radius:16px}
#mgOrder .qpayCheckout header{display:grid;gap:4px;padding:0;margin:0 0 12px;color:#274337}
#mgOrder .qpayCheckout header span{font-size:.72rem;letter-spacing:.14em;font-weight:750}
#mgOrder .qpayCheckout header strong{font: bold 1.15rem Georgia,serif}
#mgOrder .qpayEmail{border:0;padding:0;margin:12px 0 0;min-width:0;display:grid;gap:9px}
#mgOrder .qpayEmail legend{font-weight:700;margin-bottom:5px}
#mgOrder .qpayEmail input[type=email]{width:100%;margin:4px 0 0}
#mgOrder .qpayAgree{display:grid;grid-template-columns:1.15rem 1fr;gap:.55rem;align-items:start;line-height:1.45;font-weight:500}
#mgOrder .qpayAgree input[type=checkbox]{width:1rem;height:1rem;min-width:0;margin:.14rem 0 0;padding:0;accent-color:#284639}
#mgOrder .qpayPrivacy{font-size:.84rem;margin:0 0 9px;color:#4b5549}
#mgOrder .qpayPrivacy summary{cursor:pointer;text-decoration:underline;text-underline-offset:.18em}
#mgOrder .qpayPrivacy p{margin:8px 0;line-height:1.5}
#mgOrder .qpayStatus{font-size:.86rem;color:#684b2e;margin:.55rem 0 0}
#mgOrder .qpayStatus:empty{display:none}
#mgOrder .qpayCheckout > .btn{width:100%;margin-top:12px;text-align:center}
#mgOrder .qpayScan{display:grid;justify-items:center;text-align:center;padding:16px;margin:12px 0;background:#fff;border:1px solid #e1d6ca;border-radius:16px;color:#24382d}
#mgOrder .qpayScan img{display:block;max-width:100%;height:auto;padding:12px;image-rendering:pixelated}
#mgOrder section.qpayAppLinks{padding:14px;margin:0 0 12px;background:#fff;border:1px solid #e1d6ca;border-radius:16px;color:#24382d}
#mgOrder section.qpayAppLinks h3{margin:0;font-size:1rem}
#mgOrder section.qpayAppLinks p{margin:9px 0 0}
#mgOrder section.qpayAppLinks a.btn:not(.primary){box-sizing:border-box;min-height:48px;min-width:0;display:flex;justify-content:flex-start;align-items:center;gap:7px;padding:7px 8px;background:#f8f5ef;color:#24382d;border:1px solid #d9d1c6;text-align:left;line-height:1.2;font-size:.82rem;white-space:normal}
#mgOrder section.qpayAppLinks a.btn:not(.primary):hover{border-color:#3e5b49;background:#f0f5ef}
#mgOrder section.qpayAppLinks a:focus-visible{outline:2px solid #3e5b49;outline-offset:2px}
#mgOrder section.qpayAppLinks a img{display:block;width:28px;height:28px;object-fit:contain;flex:none;border-radius:6px}
#mgOrder section.qpayAppLinks a span{min-width:0;overflow-wrap:anywhere}
#mgOrder .qpayAppLinks .qpayBankGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-top:10px}
@media(max-width:620px){#mgOrder .qpayAppLinks .qpayBankGrid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:380px){#mgOrder section.qpayAppLinks{padding:8px}#mgOrder section.qpayAppLinks a.btn:not(.primary){gap:5px;padding:6px;font-size:.76rem}#mgOrder section.qpayAppLinks a img{width:22px;height:22px}}
@media(max-width:720px){#mgOrder .qpayScan{padding:10px}#mgOrder .qpayScan img{width:min(100%,220px);padding:8px}}
@media(max-width:420px){#mgOrder{padding:16px}#mgOrder .qpayCheckout{padding:13px}}
`;document.head.append(qVisibility);
const qr=document.createElement('div');
qr.className='qpayPreview';qr.hidden=true;pay.append(qr);
const receiptBox=document.createElement('section');receiptBox.hidden=true;receiptBox.className='qpayGuardHidden';receiptBox.style.cssText='margin:1rem 0';
const receiptButton=document.createElement('button');receiptButton.type='button';receiptButton.className='btn';receiptButton.textContent='И-баримтын төлөв шалгах';
const receiptNote=document.createElement('p');receiptNote.setAttribute('role','status');
const receiptResult=document.createElement('div');receiptResult.setAttribute('aria-live','polite');receiptBox.append(receiptButton,receiptNote,receiptResult);pay.append(receiptBox);
let receiptToken=null,receiptBusy=false,receiptEpoch=0;
function clearQReceipt(){
 receiptEpoch++;receiptResult.replaceChildren();receiptNote.textContent='';receiptButton.disabled=false;receiptButton.hidden=false;receiptBusy=false;
}
dialog.addEventListener('close',clearQReceipt);window.addEventListener('pagehide',clearQReceipt);
receiptButton.onclick=async()=>{
 const current=qSession?.token;if(!current||receiptBusy||latestQ?.status!=='paid'||!latestQ.receiptAvailable)return;
 const epoch=receiptEpoch;receiptBusy=true;receiptButton.disabled=true;
 receiptResult.replaceChildren();receiptNote.textContent='И-баримт бэлтгэж байна…';
 try{
  // Do not request a paid receipt until its no-network QR reader is loaded.
  const {default:makeQr}=await import('./vendor/qrcode.mjs');
  if(!dialog.open||current!==qSession?.token||epoch!==receiptEpoch)return;
  const j=await qpayCall(QPAY_PREVIEW_API,'receipt',{token:current});
  if(!dialog.open||current!==qSession?.token||epoch!==receiptEpoch)return;
  if(j.status!=='issued'||typeof j.ddtd!=='string'||!/^\d{33}$/.test(j.ddtd))throw Error('receipt not verified');
  receiptButton.hidden=true;
  const ref=document.createElement('p');ref.textContent='Баримтын дугаар: '+j.ddtd;receiptResult.append(ref);
  let rendered=false;
  if(typeof j.qrData==='string'&&/^[\x20-\x7e]{1,2400}$/.test(j.qrData)){
   try{
    const qr=makeQr(0,'L');qr.addData(j.qrData,'Byte');qr.make();
    const qn=qr.getModuleCount(),px=4,edge=4,cv=document.createElement('canvas');cv.width=cv.height=(qn+edge*2)*px;
    cv.style.cssText='width:min(100%,280px);height:auto;image-rendering:pixelated;display:block';cv.setAttribute('role','img');cv.setAttribute('aria-label','И-баримтын QR код');
    const c=cv.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,cv.width,cv.height);c.fillStyle='#000';
    for(let y=0;y<qn;y++)for(let x=0;x<qn;x++)if(qr.isDark(y,x))c.fillRect((x+edge)*px,(y+edge)*px,px,px);
    receiptResult.append(cv);rendered=true;
   }catch{}
  }
  if(typeof j.lottery==='string'&&/^[A-Z0-9 -]{5,32}$/.test(j.lottery)){
   const lotto=document.createElement('p');lotto.textContent='Сугалааны дугаар: '+j.lottery;receiptResult.append(lotto);rendered=true;
  }
  receiptNote.textContent=rendered?'И-баримтаа одоо бүртгүүлээрэй. QR болон сугалааны дугаар дахин харагдахгүй.':'Баримт өмнө үүссэн. Энэ удаа QR, сугалааны дугаар ирээгүй. Тусламж авахдаа захиалгын дугаараа хэлээрэй.';
 }catch(err){
  if(!dialog.open||current!==qSession?.token||epoch!==receiptEpoch)return;
  receiptNote.textContent=err.reason==='receipt_email_managed'?(err.dispatch==='sent'?'И-баримтыг таны имэйлийн сервер хүлээн авсан. Ирсэн болон спам хавтсаа шалгаарай.':err.dispatch==='support_required'?'И-баримт хүрсэн эсэхийг баталгаажуулж чадсангүй. Дахин төлөлгүй захиалгын кодоор тусламж аваарай.':'И-баримтын имэйл бэлтгэгдэж байна. Түр хүлээгээд шалгаарай.'):err.reason==='receipt_retry'?'И-баримт түр үүссэнгүй. 30 секундын дараа энэ товчоор дахин оролдож болно.':'И-баримтын төлөв тодорхойгүй эсвэл үйлчилгээ түр ажиллахгүй байна. Дахин төлөхгүй. Тусламж авахдаа захиалгын дугаараа хэлээрэй.';
 }finally{if(current===qSession?.token&&epoch===receiptEpoch){receiptBusy=false;receiptButton.disabled=false;}}
};

const qb=document.createElement('button');qb.type='button';qb.className='btn';qb.hidden=!QPAY_PREVIEW_API;qb.textContent='QPay QR үүсгэх';
const qChooser=document.createElement('section'),manual=document.createElement('details');
qChooser.hidden=true;qChooser.className='qpayCheckout';
qChooser.innerHTML='<header><span>QPAY ТӨЛБӨР</span><strong data-qpay-package></strong></header><details class="qpayPrivacy"><summary>Мэдээллийг хэрхэн ашиглах вэ?</summary><p>Захиалга сэргээх, бэлэг хүргэх зорилгоор шифрлэсэн агуулгыг гадаад улсын үүлэн хадгалалтад дамжуулна. Нэхэмжлэх үүсэхэд бичвэрийн ноорог, төлбөр батлагдсаны дараа зураг илгээгдэнэ. Telegram-д зөвхөн захиалгын код, дүн очно. Имэйлийг түр шифрлэж хадгалан зөвхөн И-баримт илгээхэд ашиглана; Telegram болон сурталчилгаанд ашиглахгүй.</p></details><label class="qpayAgree"><input type="checkbox" data-qpay-consent><span>Зураг, бичвэрээ ашиглах эрх, бусдын шаардлагатай зөвшөөрөл надад бий. Агуулгыг дээрх зорилгоор гадаадын үүлэн хадгалалтад шифрлэн дамжуулахыг зөвшөөрч байна.</span></label><p class="qpayStatus" role="status" aria-live="polite"></p>';
const planField=document.createElement('label');planField.hidden=true;
planField.textContent='Бэлгийн холбоосын хугацаа ';
const planSelect=document.createElement('select');planSelect.setAttribute('aria-label','Бэлгийн холбоосын хугацаа');
for(const [id,p] of Object.entries(QPAY_PREMIUM_PLANS)){const option=document.createElement('option');option.value=id;option.textContent=p.label+' · '+p.amount.toLocaleString('mn-MN')+'₮';planSelect.append(option);}
planSelect.value='days30';planField.append(planSelect);qChooser.prepend(planField);
const planNote=document.createElement('p');planNote.hidden=true;planField.after(planNote);
function showPlanNote(){const plan=QPAY_PREMIUM_PLANS[planSelect.value];planNote.textContent=plan.days?('Бэлэг бэлэн болсон өдрөөс '+plan.days+' хоног идэвхтэй. Хугацаа дуусахаас өмнө шифрлэсэн файлаа татаж авч болно. Линк дуусах нь файлыг шууд устгасан гэсэн үг биш.'):'Үйлчилгээ ажиллаж байх хугацаанд бэлгийн холбоос идэвхтэй; жил бүр сунгалтын төлбөр авахгүй. Захиалагч хувийн холбоосоор зургаа солино. Шинэ хувилбар бэлэн болсны дараа хуучин файлын цэвэрлэгээ хийгдэнэ.';}
planSelect.onchange=()=>{showPlanNote();const p=QPAY_PREMIUM_PLANS[planSelect.value];if(selected?.tier===2&&p&&!qSession&&!resumeDraftMode)qChooser.querySelector('[data-qpay-package]').textContent=selected.name+' · '+p.amount.toLocaleString('mn-MN')+'₮'};qChooser.append(qb);
const receiptEmailFields=document.createElement('fieldset');receiptEmailFields.className='qpayEmail';receiptEmailFields.innerHTML='<legend>И-баримтын имэйл</legend><label>Имэйл хаяг<input type="email" maxlength="254" autocomplete="email" placeholder="name@example.com"></label><label>Имэйлээ давтан бичнэ үү<input type="email" maxlength="254" autocomplete="off" placeholder="name@example.com"></label><label class="qpayAgree"><input type="checkbox"><span>И-баримтаа Verify.MN-ээр дамжуулан энэ хаягаар авахыг зөвшөөрч байна.</span></label>';
qChooser.insertBefore(receiptEmailFields,qb);
const [receiptEmail,receiptEmailConfirm,receiptEmailConsent]=receiptEmailFields.querySelectorAll('input');
let receiptEmailStart=null,resumeDraftMode=false;
function readReceiptEmail(){
 const address=receiptEmail.value.trim();
 if(!address||!receiptEmail.validity.valid||receiptEmailConfirm.value.trim()!==address||!receiptEmailConsent.checked){qStartNote.textContent='Имэйлээ ижил бичээд, И-баримт авах зөвшөөрлөө тэмдэглэнэ үү.';(!address||!receiptEmail.validity.valid?receiptEmail:receiptEmailConfirm.value.trim()!==address?receiptEmailConfirm:receiptEmailConsent).focus();return false;}
 receiptEmailStart={receiptEmail:address,receiptEmailConfirmed:address,receiptEmailConsent:'receipt-email-v1'};
 return true;
}
dialog.addEventListener('close',()=>{receiptEmail.value='';receiptEmailConfirm.value='';receiptEmailConsent.checked=false;receiptEmailStart=null;});
const qConsent=qChooser.querySelector('[data-qpay-consent]'),qStartNote=qChooser.querySelector('[role=status]');
if(QPAY_PREVIEW_API){
 form.before(qChooser,manual);
 const summary=document.createElement('summary');summary.textContent='Банкны шилжүүлгээр захиалах';manual.append(summary,form);
}
function prepareQPurchase(){
 if(!QPAY_PREVIEW_API)return;
 qMayUseBank=false;resumeDraftMode=false;qConsent.closest('label').hidden=false;qb.textContent='QPay QR үүсгэх';
 const available=openQpayCheckout&&!!model&&model.tier===selected.tier;
 receiptEmail.value='';receiptEmailConfirm.value='';receiptEmailConsent.checked=false;receiptEmailStart=null;
 manual.hidden=false;manual.open=!available;qChooser.hidden=!available;qConsent.checked=false;qStartNote.textContent='';
 const premium=available&&selected.tier===2;planField.hidden=!premium;planNote.hidden=!premium;
 planSelect.disabled=false;planSelect.value='days30';showPlanNote();
 dialog.classList.toggle('qpayFocused',available);
 qChooser.querySelector('[data-qpay-package]').textContent=selected.name+' · '+(premium?QPAY_PREMIUM_PLANS[planSelect.value].amount.toLocaleString('mn-MN')+'₮':selected.price);
 $('mgTryPhotos').hidden=available;
}
const fallback=document.createElement('form');
fallback.hidden=true;
fallback.style.cssText='margin:14px 0;padding:12px;border:1px solid currentColor;border-radius:12px';
fallback.innerHTML='<label style="display:grid;gap:.5rem"><span data-photo-label></span><input type="file" multiple accept="image/jpeg,image/png,image/webp" required style="max-width:100%"></label><p>Нэр, огноо, захидлыг дахин бичихгүй.</p><button type="submit" class="btn">Бэлгээ үргэлжлүүлж үүсгэх</button><p role="status" aria-live="polite"></p>';
pay.append(fallback);
const filesInput=fallback.querySelector('input'),fallbackNote=fallback.querySelector('[role=status]');
const swap=document.createElement('form');swap.hidden=true;
swap.style.cssText=fallback.style.cssText;
swap.innerHTML='<label style="display:grid;gap:.5rem">Шинэ зургуудаа сонгох (1–100)<input type="file" multiple accept="image/jpeg,image/png,image/webp" style="max-width:100%"></label><p>Захидал, нэр, огноо болон бэлгийн холбоос хэвээр үлдэнэ. Сонгосон зургууд өмнөх багцыг солино.</p><label><input type="checkbox"> Шинэ зургуудыг ашиглах эрхтэй бөгөөд гадаад үүлэн хадгалалтад шифрлэн дамжуулахыг зөвшөөрч байна.</label><button type="submit" class="btn">Зургаа солих</button><p role="status" aria-live="polite"></p>';
pay.append(swap);
for(const e of [qr,qChooser,manual,planField,planNote,qb,fallback,swap])e.classList.add('qpayGuardHidden');
const swapFiles=swap.querySelector('input[type=file]'),swapConsent=swap.querySelector('input[type=checkbox]'),swapNote=swap.querySelector('[role=status]');
const swapKey=()=> 'replace:'+qSession.token;
let swapDraft=null;
const recoveryQ=()=>location.origin+location.pathname+(miniOrder?'?mini=1':hugOrder?'?hug=1':'')+'#qpay='+qSession.token+'.'+qSession.share+'.'+qSession.key;
const blankPhoto='data:image/jpeg;base64,AA==';
const withoutPhotos=m=>({
 tier:m.tier,names:m.names,since:m.since,letter:m.letter,
 ...(Array.isArray(m.letters)?{letters:m.letters}:{}),
 memories:m.memories.map(({title='',story='',memory_date='',date=''})=>({title,story,memory_date,date,imageUrl:blankPhoto})),
});
let recoveredModel,sessionDraft,latestQ,lastShown;
const bytes64=async blob=>{
 const data=new Uint8Array(await blob.arrayBuffer());let out='';
 for(let i=0;i<data.length;i+=16384)out+=String.fromCharCode(...data.subarray(i,i+16384));
 return btoa(out);
};
const decode64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const readQDraft=async()=>sessionDraft||await loadDraft(qSession.token).catch(()=>null);
function qInfo(text){$('mgPayState').textContent=text;}
function renderQ(j){
 if(j.tier===4)$('mgOrderTitle').textContent=inviteName;
 qChallenge?.hide();resumeDraftMode=false;qProof=null;qRetryProof.hidden=true;latestQ=j;dialog.classList.add('qpayFocused');form.hidden=true;qChooser.hidden=true;manual.hidden=true;$('mgTryPhotos').hidden=true;pay.hidden=false;qr.hidden=false;
 pay.querySelector('h3').textContent=j.ready?(j.tier===4?inviteLinkLabel:'Бэлгийн линк'):j.status==='paid'?'Бэлгээ бэлдэх':'QPay төлбөр';$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;gift.hidden=true;openGift.hidden=true;recovery.hidden=true;
 rememberOrder(j.code,recoveryQ());
 $('mgPaySummary').textContent=j.code+' · '+j.amount.toLocaleString('mn-MN')+'₮';
 qInfo(j.giftExpired?'Бэлгийн холбоосын хугацаа дууссан.':j.ready?'Бэлэг бэлэн.':j.status==='paid'?'Төлбөр баталгаажсан. Дахин төлөх шаардлагагүй.':j.status==='expired'?'Нэхэмжлэхийн хугацаа дууссан. Хэрэв төлсөн бол дахин төлөлгүй төлөвөө шалгаарай.':'QPay төлбөр хүлээгдэж байна.');
 if(j.status!=='paid'||j.ready){fallback.hidden=true;recoveredModel=null;}
 swap.hidden=!j.canReplace;
 if(receiptToken!==qSession.token){clearQReceipt();receiptToken=qSession.token;}
 receiptBox.hidden=j.status!=='paid'||!j.receiptAvailable;
 const fingerprint=[j.code,j.ready,j.status,j.qr,j.plan,j.revision,j.giftExpired,j.retirementPending,JSON.stringify(j.urls||[])].join('|');
 if(lastShown===fingerprint)return;
 lastShown=fingerprint;qr.replaceChildren();
 const row=document.createElement('div');row.style.cssText='display:flex;flex-wrap:wrap;gap:.5rem;margin:.8rem 0';
 const res=document.createElement('button');res.type='button';res.className='btn';res.textContent='Захиалгын линк хадгалах';res.onclick=()=>copy(recoveryQ(),res);
 if(!j.ready){
  const check=document.createElement('button');check.type='button';check.className='btn';check.textContent='Төлөв шалгах';check.onclick=()=>{if(!busy){lastShown=null;void qPoll(++qSeq)}};
  row.append(check,res);
  const hint=document.createElement('p');hint.textContent=j.status==='pending'?'Утсаа солих эсвэл хөтчийн мэдээллээ арилгахаар бол энэ хувийн линкийг хадгалаарай.':'Төлбөр хийсэн бол энэ линкээрээ буцаж нээгээд төлөвөө шалгаж болно.';
  qr.append(row,hint);
 }
 if(j.status==='pending'){
  const merchant=document.createElement('p');merchant.textContent='Үйлчилгээ: JayBee Studio. Банкны аппад хүлээн авагч «'+QPAY_BANK_LABEL+'» гэж, гүйлгээний утгад захиалгын кодтой харагдана.';qr.append(merchant);
  const box=document.createElement('section');box.className='qpayScan';
  const heading=document.createElement('strong');heading.textContent='Банкны апп-аар QR уншуулна уу';box.append(heading);
  const encoded=typeof j.qr==='string'?j.qr.replace(/^data:image\/png;base64,/, ''):'';
  const noQR=()=>{heading.textContent='QR код ирсэнгүй';const hint=document.createElement('p');hint.textContent='Доорх банкны аппын холбоосыг ашиглах эсвэл «Төлөв шалгах» дээр дарна уу. Шинэ төлбөр бүү үүсгээрэй.';box.append(hint);};
  if(/^iVBORw0KGgo[A-Za-z0-9+/=]{53,299989}$/.test(encoded)){const image=document.createElement('img');image.src='data:image/png;base64,'+encoded;image.alt='Энэ захиалгын QPay төлбөрийн QR код';image.width=260;image.height=260;image.onerror=()=>{image.remove();noQR()};box.append(image);}
  else noQR();
  const appLinks=document.createElement('section');appLinks.className='qpayAppLinks';
  const appSummary=document.createElement('h3');
  appSummary.textContent='Банкны апп-аар төлөх';appLinks.append(appSummary);
  const tip=document.createElement('p');
  tip.textContent='Энэ утсаараа төлөх бол доороос апп-аа сонгоно уу.';appLinks.append(tip);
  const apps=document.createElement('div');apps.className='qpayBankGrid';
  // Official icons from https://qpay.mn/q, matched to names on existing invoices.
  const appBrands={"khanbank":["khanbank.webp","ХААН Банк","ХААН"],"tdb":["tdbv2.webp","Худалдаа хөгжлийн банк","TDB"],"tradeanddevelopmentbank":["tdbv2.webp","Худалдаа хөгжлийн банк","TDB"],"socialpay":["socialpay.webp","SocialPay","SocialPay"],"statebank30":["statebank.webp","Төрийн банк 3.0","Төрийн банк"],"xacbank":["xacbank.webp","ХасБанк","ХасБанк"],"capitronbank":["capitron-bank.webp","Капитрон банк","Капитрон"],"bogdbank":["bogd-bank.webp","Богд банк","Богд"],"nibank":["nibank.webp","Үндэсний хөрөнгө оруулалтын банк","NIBank"],"nationalinvestmentbank":["nibank.webp","Үндэсний хөрөнгө оруулалтын банк","NIBank"],"mostmoney":["most-money.webp","Most Money","Most Money"],"transbank":["transbank.webp","ТрансБанк","ТрансБанк"],"mbank":["mbank.webp","М банк","М банк"],"arigbank":["arig-bank.webp","Ариг банк","Ариг"],"chinggiskhaan":["ckbank.webp","Чингис Хаан Банк","Чингис Хаан"],"chinggiskhaanbank":["ckbank.webp","Чингис Хаан Банк","Чингис Хаан"],"monpay":["monpay.webp","Monpay","Monpay"],"toki":["tokipay.webp","Toki","Toki"],"tokiapp":["tokipay.webp","Toki","Toki"],"ardapp":["ard.webp?v=2","Ард Апп","Ард"],"hipay":["hipay.webp","Hipay","Hipay"],"happypay":["tdbwallet.webp","Happy Pay","Happy Pay"],"sono":["sono.webp","Sono","Sono"],"payon":["payon.webp","PayOn","PayOn"],"tino":["tino.webp","Tino","Tino"],"netpay":["netpay.webp","NetPay","NetPay"],"passmn":["pass.webp","Pass.mn","Pass.mn"],"qpaywallet":["qpay-wallet.webp","QPay Wallet","QPay"]};
  for(const u of Array.isArray(j.urls)?j.urls:[]){
   if(!u||typeof u.link!=='string'||!/^[a-z][a-z0-9+-]{1,25}:[/][/]/i.test(u.link)||/^(javascript|data|file|blob|chrome|intent|ftp):/i.test(u.link))continue;
   const name=typeof u.name==='string'?u.name.trim():'';
   if(!name)continue;
   const a=document.createElement('a');a.className='btn';a.href=u.link;a.rel='noreferrer';
   const brandKey=name.toLowerCase().replace(/[^a-z0-9]/g,'');
   const brand=Object.hasOwn(appBrands,brandKey)?appBrands[brandKey]:null;
   const providerLogo=typeof u.logo==='string'&&/^https:\/\/qpay\.mn\/q\/(?:logo|img)\/[a-z0-9_-]+\.(?:png|webp|jpe?g)(?:\?v=\d+)?$/i.test(u.logo)?u.logo:'';
   const logo=brand?'https://qpay.mn/q/img/'+brand[0]:providerLogo;
   if(brand){a.setAttribute('aria-label',brand[1]);a.title=brand[1];}
   if(logo){
    const img=document.createElement('img');img.width=30;img.height=30;img.alt='';img.referrerPolicy='no-referrer';img.decoding='async';img.loading='lazy';
    img.onerror=()=>img.remove();img.src=logo;a.append(img);
   }
   const label=document.createElement('span');label.textContent=brand?.[2]||name;a.append(label);apps.append(a);
  }
  if(apps.childElementCount){appLinks.append(apps);qr.prepend(box,appLinks);}
  else qr.prepend(box);

 }
 if(j.ready&&!j.giftExpired){
  if(j.giftExpiresAt){const until=document.createElement('p');until.textContent='Линк дуусах: '+new Date(j.giftExpiresAt).toLocaleString('mn-MN',{timeZone:'Asia/Ulaanbaatar'})+' (Улаанбаатарын цагаар)';qr.append(until);}
  const a=document.createElement('a');a.className='btn primary';a.href=location.origin+(j.tier===4?inviteGiftPath:j.tier===3?'/story.html#story-qgift=':location.pathname+'#qpaygift=')+qSession.share+'.'+qSession.key;a.target='_blank';a.rel='noopener noreferrer';a.textContent=j.tier===4?inviteOpenLabel:'Бэлгээ нээх';
  const shareGift=document.createElement('button');shareGift.type='button';shareGift.className='btn';shareGift.textContent=j.tier===4?(inviteLinkLabel+' хуулах'):'Бэлгийн линк хуулах';shareGift.onclick=()=>copy(a.href,shareGift);
  row.append(a,shareGift,res);qr.append(row);
 }else if(j.giftExpired){row.append(res);qr.append(row);}
}
async function finishQ(j,id){
 if(id!==qSeq)return;
 renderQ(j);
 if(j.ready){pay.querySelector('[data-restore-audio]')?.remove();sessionDraft=null;await saveDraft(qSession.token,null).catch(()=>{});}
}
async function qPoll(id){
 if(!QPAY_PREVIEW_API||id!==qSeq||!dialog.open||!qSession)return;
 let triedProof=false;
 try{
  let j;
  try{j=await qpayCall(QPAY_PREVIEW_API,'status',{token:qSession.token});}
  catch(err){
   if(err.status!==404)throw err;
   if(!openQpayCheckout){qInfo('Шинэ QPay захиалга түр хаалттай. Хэрэв төлсөн бол дахин бүү төл; захиалгын тусламжтай холбогдоно уу.');return;}
   const d=await readQDraft();
   if(!d?.recovery){qInfo('Энэ холбоосоор захиалга олдсонгүй. Мөнгө шилжүүлэхгүй. Анх ашигласан хөтчөөс нээнэ үү.');return;}
    if(!receiptEmailStart){
     resumeDraftMode=true;dialog.classList.add('qpayFocused');pay.hidden=true;manual.hidden=true;qChooser.hidden=false;form.hidden=true;planField.hidden=true;planNote.hidden=true;
     qChooser.querySelector('[data-qpay-package]').textContent=d.tier===4?(inviteName+' · 2,500₮'):d.tier===3?'Бидний түүх · 7,900₮':names[d.tier]||'Захиалгаа үргэлжлүүлэх';
     qConsent.closest('label').hidden=d.tier!==3&&d.tier!==4;
     qConsent.checked=false;
     if(d.tier===4){$('mgOrderTitle').textContent=inviteName;qStartNote.textContent='Төлбөр хийсний дараа энд буцаж ирээд холбоосоо хуулна уу.';return;}
     if(d.tier===3){qStartNote.textContent='Төлбөрийн дараа цомгоо илгээхийн тулд энэ хөтөч рүү буцаж орно уу.';return;}
     qStartNote.textContent='Энэ захиалгаар QR хараахан үүсээгүй. И-баримтын хаягаа оруулаад үргэлжлүүлнэ үү.';return;
    }
    const proof=oneChallengeProof();triedProof=!!proof.challenge;
   j=await qpayCall(QPAY_PREVIEW_API,'begin',{token:qSession.token,share:qSession.share,tier:d.tier,...(d.plan?{plan:d.plan}:{}),...(receiptEmailStart||{}),recovery:d.recovery,consent:d.consentVersion===QPAY_CONSENT_VERSION,consentVersion:d.consentVersion,...proof});
  }
  if(id!==qSeq)return;
   if(j.tier===4&&j.amount!==2500)throw Error('Урилгын дүн зөрүүтэй. Төлбөр хийхгүй.');
   if(j.tier===3&&j.amount!==7900)throw Error('Цомгийн дүн зөрүүтэй. Төлбөр хийхгүй.');
   receiptEmailStart=null;receiptEmail.value='';receiptEmailConfirm.value='';
   renderQ(j);
   if(j.status==='paid'&&!j.ready){
   qInfo('Төлбөр баталгаажлаа. Бэлгийг хадгалж дуустал цонхоо нээлттэй байлгана уу. Дахин бүү төл.');
   let d=await readQDraft();
   if(j.tier===4&&!d?.cipher&&j.recovery){
    const {unsealInvite}=await import('./gift-crypto.mjs?v=invite1')
    const invite=await unsealInvite(decode64(j.recovery),qSession.key)
    if(id!==qSeq)return
    if(invite.video==='upload'){
     qInfo('Төлбөр баталгаажсан. Урилгаа дуусгахын тулд анхны хөтчөөсөө нээх эсвэл MP3 файлаа дахин сонгоно уу.')
     if(!pay.querySelector('[data-restore-audio]')){
      const input=document.createElement('input'),session=qSession
      input.type='file';input.accept='.mp3,audio/mpeg';input.dataset.restoreAudio='';input.setAttribute('aria-label','MP3 дахин сонгох')
      input.onchange=async()=>{
       if(!input.files.length)return
       input.disabled=true
       try{
        const {readSong}=await import('./urilga/audio.js?v=8')
        const mp3=await readSong(input.files[0])
        const full=await seal({...invite,mp3},session.key)
        if(full.bytes.size>4800000)throw Error('Жижиг MP3 сонгоно уу.')
        const cipher=await bytes64(full.bytes)
        if(session!==qSession)return
        sessionDraft={tier:4,cipher,recovery:j.recovery}
        await saveDraft(session.token,sessionDraft).catch(()=>{})
        input.remove();void qPoll(++qSeq)
       }catch(err){input.value='';input.disabled=false;qInfo(err.message)}
      }
      pay.append(input)
     }
     return
    }
    d={cipher:j.recovery,tier:4}
   }
   if(id!==qSeq)return;
   if(!d?.cipher){
    if(!j.recovery){qInfo('Төлбөр баталгаажсан. Дахин бүү төл. Захиалгын кодоо хэлж тусламж авна уу.');return;}
    recoveredModel=j.tier===3?await (await import('./story-qpay.mjs')).albumMetadata(decode64(j.recovery),qSession.key):await unseal(decode64(j.recovery),qSession.key);
    if(id!==qSeq)return;
    if(recoveredModel.tier!==j.tier)throw Error('Захиалгын багц зөрүүтэй байна.');
    fallback.querySelector('[data-photo-label]').textContent='Захиалгаа дуусгахын тулд '+recoveredModel.memories.length+' зургаа дахин сонгоно уу.';
    fallback.hidden=false;return;
   }
   fallback.hidden=true;
   try{j=await qpayCall(QPAY_PREVIEW_API,'upload',{token:qSession.token,share:qSession.share,cipher:d.cipher});}
   catch(err){if(err.status!==409)throw err;j=await qpayCall(QPAY_PREVIEW_API,'status',{token:qSession.token});if(!j.ready)throw err;}
  }
  await finishQ(j,id);
  // A late bank confirmation can follow the expiry display. Keep the local draft
  // and the private resume URL; never present a replacement invoice automatically.
  if(j.ready||j.status==='expired')return;
 }catch(err){
  if(id===qSeq){
   qInfo(latestQ?.status==='paid'&&!latestQ.ready?'Төлбөр баталгаажсан. Дахин бүү төл. Бэлгээ хадгалахад саатал гарлаа. '+err.message:err.message);
   if(['new_sales_paused','receipt_email_unavailable','receipt_email_required','capacity_unreserved','capacity_reserved','order_reconciled','consent_required'].includes(err.reason)){receiptEmailStart=null;return;}
   if(err.reason==='admission_required'){if(triedProof){if(qChallenge)qRetryProof.hidden=false;}else requestChallenge(pay,true);return;}
  }
 }
 if(id===qSeq)scheduleStatus(id);
}
let statusTimer=null,backgroundId=null;
function scheduleStatus(id){
 clearTimeout(statusTimer);
 if(document.hidden){backgroundId=id;return;}
 backgroundId=null;
 statusTimer=setTimeout(()=>{if(document.hidden){backgroundId=id;return;}void qPoll(id)},5000);
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)return;
 if(backgroundId===qSeq&&dialog.open&&qSession){backgroundId=null;void qPoll(qSeq);}
});
function warnPendingDelivery(){
 return !!(qSession&&dialog.open&&latestQ?.status==='paid'&&!latestQ.ready);

}
fallback.onsubmit=async e=>{
 e.preventDefault();if(busy||!recoveredModel||latestQ?.status!=='paid'||latestQ.ready||!qSession)return;
 const files=[...filesInput.files];const metadata=recoveredModel;
 if(files.length!==metadata.memories.length){fallbackNote.textContent=metadata.memories.length+' зураг нэг дор сонгоно уу.';return;}
 if(files.some(x=>!['image/jpeg','image/png','image/webp'].includes(x.type)||x.size>8*1024*1024)||files.reduce((s,x)=>s+x.size,0)>120*1024*1024){fallbackNote.textContent='JPG, PNG эсвэл WebP зураг сонгоно уу. Нэг зураг 8 МБ, нийт 120 МБ хүртэл.';return;}
 const urls=files.map(f=>URL.createObjectURL(f));
 busy=true;const button=fallback.querySelector('button');button.disabled=true;
 fallbackNote.textContent='Зургаа бэлтгэж байна…';
 try{
  const restored={...metadata,memories:metadata.memories.map((m,i)=>({...m,imageUrl:urls[i]}))};
  let payload;
  if(metadata.tier===3){
   const {restoreAlbum}=await import('./story-qpay.mjs');
   for(const size of [1200,900,640,480]){
    const photos=[];
    for(const url of urls){
     const img=new Image();img.src=url;await img.decode();
     const scale=Math.min(1,size/Math.max(img.width,img.height));
     const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
     const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
     photos.push(canvas.toDataURL('image/jpeg',.74));
    }
    payload=await restoreAlbum(metadata.album,photos,qSession.key);
    if(payload.bytes.size<=4800000)break;
   }
   if(payload.bytes.size>4800000)throw Error('Зураг хэт том байна.');
  }else payload=await compress(restored,qSession.key);
  const cipher=await bytes64(payload.bytes);
  sessionDraft={cipher,tier:metadata.tier};
  await saveDraft(qSession.token,sessionDraft).catch(()=>{});
  fallback.reset();await qPoll(++qSeq);
 }catch{fallbackNote.textContent='Зураг бэлтгэж чадсангүй. Файлуудаа шалгаад дахин сонгоно уу. Төлбөрөө давтахгүй.';}
 finally{urls.forEach(x=>URL.revokeObjectURL(x));button.disabled=false;busy=false;}
};
swap.onsubmit=async e=>{
 e.preventDefault();if(busy||!qSession||!latestQ?.canReplace)return;
 if(!swapConsent.checked){swapNote.textContent='Шинэ зураг ашиглах зөвшөөрлөө тэмдэглэнэ үү.';return;}
 const btn=swap.querySelector('button'),revision=latestQ.revision;busy=true;btn.disabled=true;
 let urls=[];
 try{
  let d=swapDraft||await loadDraft(swapKey()).catch(()=>null);
  if(d&&(d.revision<revision-1||d.revision>revision)){await saveDraft(swapKey(),null).catch(()=>{});d=null;}
  if(!d){
   const files=[...swapFiles.files];
   if(!files.length||files.length>100||files.some(x=>!['image/jpeg','image/png','image/webp'].includes(x.type)||x.size>8*1024*1024)||files.reduce((s,x)=>s+x.size,0)>120*1024*1024){swapNote.textContent='1–100 JPG, PNG эсвэл WebP зураг сонгоно уу. Нэг зураг 8 МБ, нийт 120 МБ хүртэл.';return;}
   swapNote.textContent='Бэлгийн бусад мэдээллийг хадгалж, шинэ зургуудыг шифрлэж байна…';
   const got=await fetch(QPAY_PREVIEW_API+'/garden/qpay/gift',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({share:qSession.share}),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
   if(!got.ok)throw Error('Одоогийн бэлгийг нээж чадсангүй. Зургаа солиогүй.');
   const raw=await got.arrayBuffer();if(raw.byteLength>4800000)throw Error('Одоогийн файл хэт том байна.');
   const original=await unseal(raw,qSession.key);
   if(original.tier!==2)throw Error('Бэлгийн багц зөрүүтэй байна.');
   urls=files.map(f=>URL.createObjectURL(f));
   const edited={...original,memories:urls.map((imageUrl,i)=>({...original.memories[i],imageUrl}))};
   d={revision,cipher:await bytes64((await compress(edited,qSession.key)).bytes)};
   // A retained encrypted draft enables the exact same upload after a transient error.
   await saveDraft(swapKey(),d);
  }
  swapDraft=d;
  const j=await qpayCall(QPAY_PREVIEW_API,'replace',{token:qSession.token,share:qSession.share,revision:d.revision,cipher:d.cipher,consent:true,consentVersion:QPAY_CONSENT_VERSION});
  renderQ(j);swapDraft=null;await saveDraft(swapKey(),null).catch(()=>{});
  swap.reset();swapNote.textContent=j.retirementPending?'Зургууд шинэчлэгдсэн. Өмнөх хувилбарын цэвэрлэгээ дуусаагүй.':'Зургууд шинэчлэгдлээ. Бэлгийн линк хэвээрээ.';
 }catch(err){swapNote.textContent=err.message||'Шинэчлэлтийг дуусгаж чадсангүй.';if(err.reason==='stale_revision'){swapDraft=null;await saveDraft(swapKey(),null).catch(()=>{});await qPoll(++qSeq);}}
 finally{urls.forEach(x=>URL.revokeObjectURL(x));btn.disabled=false;busy=false;}
};
qb.onclick=async()=>{
 if(qChallenge?.visible&&!qProof){qChallenge.focus();return;}
 if(resumeDraftMode){if(!qConsent.closest('label').hidden&&!qConsent.checked){qStartNote.textContent='Зураг, бичвэрийн зөвшөөрлийг тэмдэглэнэ үү.';return;}if(!busy&&readReceiptEmail()){qChooser.hidden=true;pay.hidden=false;qInfo('Захиалгыг үргэлжлүүлж байна…');void qPoll(++qSeq);}return;}
 if(session){qStartNote.textContent='Банкны захиалга эхэлсэн байна. Давхар төлөхгүйгээр төлөвөө шалгана уу.';return;}
 if(busy||!openQpayCheckout||!selected||!model||model.tier!==selected.tier){if(!busy&&QPAY_PREVIEW_API)qStartNote.textContent='Эхлээд өөрийн зургаар цэцэрлэгээ үүсгэнэ үү.';return;}
 const f=new FormData(form);if(!qConsent.checked||f.get('website')){qStartNote.textContent='Үргэлжлүүлэхийн тулд зөвшөөрлөө тэмдэглэнэ үү.';return;}
 if(!readReceiptEmail())return;
 busy=true;qb.disabled=true;submit.disabled=true;planSelect.disabled=true;
 qStartNote.textContent=qProof?'Шалгалт дууслаа. QR үүсгэж байна…':'Захиалгыг бэлтгэж байна…';
 let triedProof=false,qPreviouslySafe=false;
 try{
  if(!qSession){
   const built=await compress(model);const local={token:hex(),share:hex(),key:built.code};
   const recovery=await bytes64((await seal(withoutPhotos(model),local.key)).bytes);
   if(recovery.length>120000)throw Error('Захиалгын бичвэр хэт урт байна.');
   await saveDraft(local.token,{cipher:await bytes64(built.bytes),tier:selected.tier,plan:selected.tier===2?planSelect.value:null,recovery,consentVersion:QPAY_CONSENT_VERSION});
   qSession=local;qMayUseBank=true;history.replaceState(null,'',recoveryQ());
  }
  const d=await readQDraft();
  const proof=oneChallengeProof();triedProof=!!proof.challenge;
  qPreviouslySafe=qMayUseBank;qMayUseBank=false;
  const j=await qpayCall(QPAY_PREVIEW_API,'begin',{token:qSession.token,share:qSession.share,tier:d.tier,...(d.plan?{plan:d.plan}:{}),recovery:d.recovery,consent:d.consentVersion===QPAY_CONSENT_VERSION,consentVersion:d.consentVersion,...(receiptEmailStart||{}),...proof});
  receiptEmail.value='';receiptEmailConfirm.value='';receiptEmailStart=null;
  qStartNote.textContent='';renderQ(j);void qPoll(++qSeq);
 }catch(err){
  const safelyRejected=qPreviouslySafe&&((err.status===429&&err.reason==='admission_required')||['capacity_unreserved','new_sales_paused','receipt_email_unavailable','receipt_email_required'].includes(err.reason));
  if(safelyRejected)qMayUseBank=true;
  if(safelyRejected&&['capacity_unreserved','receipt_email_unavailable','receipt_email_required'].includes(err.reason)&&qSession){const token=qSession.token;qSession=null;sessionDraft=null;history.replaceState(null,'',location.pathname+location.search);await saveDraft(token,null).catch(()=>{});manual.open=true;}
  qStartNote.textContent=err.message||'Захиалгыг түр эхлүүлж чадсангүй.';
  if(safelyRejected){receiptEmailStart=null;qChallenge?.hide();qProof=null;if(!qSession){qStartNote.textContent=err.message+' Банкны шилжүүлгээр захиалах хэсгийг доор нээлээ.';qStartNote.scrollIntoView({block:'nearest'});}}
  if(qSession&&(!err.reason||err.status>=500)&&!['new_sales_paused','receipt_email_unavailable','capacity_reserved'].includes(err.reason)){
   qStartNote.textContent='Нэхэмжлэх үүссэн эсэхийг шалгаж байна…';
   try{const saved=await qpayCall(QPAY_PREVIEW_API,'status',{token:qSession.token});renderQ(saved);void qPoll(++qSeq);return;}
   catch{qStartNote.textContent='QR баталгаажаагүй. Мөнгө шилжүүлэхгүйгээр «QPay QR үүсгэх» дээр дахин дарж ижил захиалгаа шалгана уу.';}
  }
 if(err.reason==='admission_required'){
   if(qChallenge&&!triedProof){qStartNote.textContent='QR үүсгэхийн өмнө доорх аюулгүй байдлын шалгалтыг дуусгана уу.';setTimeout(()=>{if(dialog.open&&!busy)requestChallenge(qChooser,false);},0);}
   else qStartNote.textContent=qMayUseBank?'Cloudflare шалгалт баталгаажаагүй эсвэл хүсэлтийн хязгаарт хүрсэн байна. QR үүсээгүй. Түр хүлээгээд дахин оролдоно уу.':'Шалгалт баталгаажаагүй тул QR гараагүй. Дахин мөнгө шилжүүлэхгүйгээр энэ захиалгын төлөвийг шалгана уу.';
  }
 }
 finally{busy=false;qb.disabled=false;submit.disabled=!!qSession&&!qMayUseBank;planSelect.disabled=!!qSession;}
};
const qm=/^#qpay=([a-f0-9]{64})[.]([a-f0-9]{64})[.]([A-Za-z0-9_-]{43})$/.exec(location.hash);
if(qm&&QPAY_PREVIEW_API){manual.hidden=true;$('mgTryPhotos').hidden=true;qSession={token:qm[1],share:qm[2],key:qm[3]};form.hidden=true;pay.hidden=false;$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;qInfo('Захиалгын төлөв шалгаж байна…');dialog.showModal();void qPoll(++qSeq);}
form.onsubmit=async e=>{e.preventDefault();if(busy){status.textContent='Өмнөх хүсэлтийг шалгаж байна. Түр хүлээнэ үү.';return}if(qSession&&!qMayUseBank){status.textContent='QPay нэхэмжлэхийн төлөв тодорхойгүй байна. Давхар төлбөрөөс сэргийлж банкны захиалга илгээгээгүй.';return}if(!model||model.tier!==selected.tier){status.textContent='Эхлээд өөрийн зургаар цэцэрлэгээ үүсгэнэ үү.';return}const f=new FormData(form),v=k=>String(f.get(k)||'').trim();if(!v('name')||!v('facebook')||v('website')||f.get('consent')!=='on'){status.textContent='Нэр, Facebook хаяг болон зөвшөөрлөө шалгана уу.';return}busy=true;submit.disabled=true;status.textContent='Зургуудыг шифрлэж байна…';try{if(qSession){const old=qSession.token;qSeq++;qChallenge?.hide();qProof=null;await saveDraft(old,null);qSession=null;qMayUseBank=false;sessionDraft=null;history.replaceState(null,'',location.pathname+location.search);}if(!session){const result=await compress(model);session={token:hex(),share:hex(),key:result.code};const bytes=new Uint8Array(await result.bytes.arrayBuffer());let out='';for(let i=0;i<bytes.length;i+=16384)out+=String.fromCharCode(...bytes.subarray(i,i+16384));cipher=btoa(out)}if(window.GARDEN_PREVIEW===true){status.textContent='Preview: шифрлэлт амжилттай. Бодит захиалга, төлбөр, зураг байршуулалт хийгдээгүй.';return}history.replaceState(null,'',recoveryLink());const j=await call('/garden/order',{token:session.token,share:session.share,cipher,tier:selected.tier,name:v('name'),facebook:v('facebook'),phone:v('phone'),met:v('met'),delivery:v('delivery'),notes:v('notes'),consent:true});if(j.amount!==prices[selected.tier])throw Error('Үнийн мэдээлэл зөрүүтэй.');session.code=j.code;cipher=null;model=null;form.hidden=true;status.textContent='Захиалга бүртгэгдлээ. Шалгах холбоосоо хадгална уу.';pay.hidden=false;recovery.hidden=false;$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;poll(++pollId)}catch(e){status.textContent=e.message+' Дахин оролдоход ижил захиалгын код ашиглана.';if(session&&location.hash.startsWith('#checkout=')){pay.hidden=false;recovery.hidden=false;$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;poll(++pollId)}}finally{busy=false;submit.disabled=false}};
const match=/^#checkout=([a-f0-9]{64})\.([a-f0-9]{64})\.([A-Za-z0-9_-]{43})$/.exec(location.hash);if(match&&window.GARDEN_PREVIEW!==true){session={token:match[1],share:match[2],key:match[3]};form.hidden=true;pay.hidden=false;recovery.hidden=false;$('mgBankDetails').hidden=true;$('mgCopyPay').hidden=true;dialog.showModal();status.textContent='Захиалгын төлөв шалгаж байна…';poll(++pollId)}

if(!location.hash.startsWith('#garden='))mountOrderLookup();
