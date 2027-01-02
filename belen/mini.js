import {seal,unsealInvite} from '../gift-crypto.mjs?v=invite1';
import {saveDraft} from '../qpay-draft.mjs?v=timeout2';
import {QPAY_CONSENT_VERSION} from '../qpay-terms.mjs';
import {QPAY_NEW_CHECKOUT_ENABLED,QPAY_PREVIEW_API} from '../qpay-config.mjs';
import {sarProducts,SAR_IDS} from './tsagaan-sar.js?v=2027-1';
import {sarCinematicArt} from './sar-cinematic.js?v=1';
import {createMiniAnalytics} from './mini-analytics.mjs?v=1';
const metrics=createMiniAnalytics();
const $=s=>document.querySelector(s);
const products=Object.freeze({
 ...sarProducts,
 home:{title:'Гэртээ харих зам',tag:'ГЭР БҮЛДЭЭ',price:2500,description:'Цастай замын гурван гэрлийг асаагаад, гэрийн дулаахан захиагаа нээгээрэй.',labels:['Чамайг санагдуулдаг газар','Гэрийн хамгийн дулаахан дурсамж','Удахгүй хамт хийх зүйл'],sample:['Ээжийн чанасан цай','Зул сарын инээд','Бүгдээрээ нэг ширээнд'],to:'Гэрийнхэндээ',from:'Хайртай хүнээс нь',letter:'Хол байсан ч миний сэтгэл гэртээ байна. Шинэ оноор дахин хамтдаа инээмсэглэе.'},
 year:{title:'2026 оны дурсамж',tag:'НАЙЗДАА',price:2500,description:'Энэ оны гурван нандин мөчийг онгойлгоод дараа жилийн дурсамжийн захиагаа уншаарай.',labels:['Инээж байсан мөч','Дахиад давтмаар мөч','Мартагдашгүй үг'],sample:['Зуны бороонд гүйсэн өдөр','Удаан ярьсан шөнө','Байгаагаараа байхад хангалттай'],to:'Миний найзад',from:'Хамт инээдэг хүнээс',letter:'Энэ жилд хамт байсанд баярлалаа. Ирэх жил бүр илүү олон сайхан дурсамж бүтээе!'},
 wish:{title:'Нэг хүсэл',tag:'ХАЙРТАЙ ХҮНДЭЭ',price:2500,description:'Шөнийн тэнгэрийн гурван одыг асааж, шинэ оны хамгийн нандин хүслийг нээгээрэй.',labels:['Хүсэл 1','Хүсэл 2','Хүсэл 3'],sample:['Эрүүл энх','Инээд баясал','Хамтдаа байх цаг'],to:'Миний нандин хүнд',from:'Хайртай хүнээс нь',letter:'Чиний инээмсэглэл 2027 оны хамгийн сайхан гэрэл байг. Би чамайг үргэлж дэмжинэ.'},
 free:{title:'Дулаахан мэндчилгээ',tag:'ЭНГИЙН БЭЛЭГ',price:0,description:'Цасан ширхгийг нээгээд жинхэнэ сэтгэлийн үгээ илгээгээрэй. Бүрэн үнэгүй.',labels:[],sample:[],to:'Чамдаа',from:'Надаас',letter:'Чамд аз жаргал, эрүүл энх, гэрэл гэгээ дүүрэн шинэ оныг хүсье!'}
});
const productIds=Object.keys(products);
const isFree=id=>products[id]?.price===0;
const isSar=id=>SAR_IDS.includes(id);
function fixed(s,n){return typeof s==='string'&&s.trim()&&s.length<=n;}
export function validModel(m){
 return !!m&&m.tier===4&&m.kind==='mini-2027'&&productIds.includes(m.product)&&fixed(m.to,32)&&fixed(m.from,32)&&fixed(m.letter,isFree(m.product)?120:300)&&Array.isArray(m.moments)&&m.moments.length===products[m.product].labels.length&&m.moments.every(x=>fixed(x,72));
}
let counter=0;
function art(id,stage=0,animate=false){
 const uid='m'+(++counter), x=s=>uid+s;
 if(isSar(id))return sarCinematicArt(id,stage,animate);
 const defs=`<defs>
 <linearGradient id="${x('sky')}" x2=".1" y2="1"><stop stop-color="${id==='year'?'#63414a':id==='wish'?'#142b50':id==='free'?'#315448':'#214d55'}"/><stop offset="1" stop-color="#101f29"/></linearGradient>
 <linearGradient id="${x('snow')}" x2="0" y2="1"><stop stop-color="#c2d6d3"/><stop offset="1" stop-color="#4b777b"/></linearGradient>
 <linearGradient id="${x('warm')}" x2="0" y2="1"><stop stop-color="#fff3cc"/><stop offset="1" stop-color="#f1aa59"/></linearGradient>
 <radialGradient id="${x('halo')}"><stop stop-color="#ffd48a" stop-opacity=".8"/><stop offset="1" stop-color="#ffd48a" stop-opacity="0"/></radialGradient>
 <radialGradient id="${x('silver')}"><stop stop-color="#d6ebf1"/><stop offset=".75" stop-color="#7cadb0"/><stop offset="1" stop-color="#233d49"/></radialGradient>
 <filter id="${x('blur')}"><feGaussianBlur stdDeviation="4"/></filter>
 </defs>`;
 const use=(s)=>'url(#'+x(s)+')';
 const stars=Array.from({length:44},(_,i)=>`<circle cx="${17+(i*53)%322}" cy="${7+(i*41)%186}" r="${i%5===0?1.6:.65}" fill="#fff8d7" opacity="${.35+(i%4)*.13}" class="${animate&&i%4===0?'spark':''}"/>`).join('');
 const pine=(cx,cy,scale)=>`<g transform="translate(${cx} ${cy}) scale(${scale})"><path d="M0 -85 -22 -42 -11 -43 -30 -8 -18 -12 -35 18 35 18 18 -12 30 -8 11 -43 22 -42Z" fill="#1c4548"/><path d="M0 -85 -22 -42 -8 -49 -30 -8 -10 -22 -35 18 -13 0 35 18 13 -5 30 -8 8 -49 22 -42Z" fill="#9eb9b7" opacity=".47"/><rect x="-3" y="15" width="6" height="11" rx="3" fill="#243e39"/></g>`;
 const heart=(cx,cy,fill,scale=1)=>`<path transform="translate(${cx} ${cy}) scale(${scale})" d="M0 14C-42 -12 -16 -38 0 -18C16 -38 42 -12 0 14Z" fill="${fill}"/>`;
 const star=(cx,cy,r,fill,cl='')=>`<path class="${cl}" d="M${cx} ${cy-r} L${cx+r*.24} ${cy-r*.25} ${cx+r} ${cy} ${cx+r*.24} ${cy+r*.22} ${cx} ${cy+r} ${cx-r*.23} ${cy+r*.22} ${cx-r} ${cy} ${cx-r*.23} ${cy-r*.22}Z" fill="${fill}"/>`;
 let drawing='';
 if(id==='home'){
   const lamps=[{x:81,y:219},{x:156,y:198},{x:221,y:174}];
   drawing=`<circle cx="280" cy="52" r="42" fill="${use('halo')}"/><circle cx="280" cy="52" r="20" fill="#f1d7ab"/>
   <path d="M0 180L70 90 130 151 196 72 280 162 340 114V324H0Z" fill="#305a64"/><path d="M39 132 70 90 103 147 70 130Z M156 120 196 72 239 130 196 111Z M282 162 340 114 340 152Z" fill="#abc1c2" opacity=".76"/>
   ${Array.from({length:10},(_,i)=>pine(i*36,181+(i%3)*5,.7+(i%4)*.09)).join('')}
   <path d="M0 226Q92 172 178 216T340 196V320H0Z" fill="${use('snow')}"/>
   <path d="M135 330Q32 275 137 235T266 189" stroke="#e1bea1" stroke-width="27" fill="none" stroke-linecap="round" opacity=".94"/>
   <path d="M135 330Q32 275 137 235T266 189" stroke="#fae4c5" stroke-width="2" fill="none" stroke-dasharray="5 8" opacity=".8"/>
   <ellipse cx="266" cy="194" rx="40" ry="12" fill="#638882"/>
   <path d="M230 139 268 108 306 139 295 141V192H241V141Z" fill="#704f40"/>
   <path d="M223 141 268 103 313 141 308 146 268 115 229 146Z" fill="#d3dad1"/>
   <path d="M247 138H263V160H247Z M273 138H289V160H273Z" fill="${stage>=3?use('warm'):'#49727a'}"/>
   <path d="M268 138V160M245 149H291" stroke="#654a3d" stroke-width="2"/>
   <rect x="261" y="166" width="16" height="26" rx="2" fill="#4d4839"/>
   <path d="M291 115V105H301V130" fill="#997a63"/>
   <circle class="${animate?'glow':''}" cx="268" cy="154" r="${stage>=3?44:14}" fill="${use('halo')}" opacity="${stage>=3?1:.15}"/>
   ${lamps.map((l,i)=>`<g><circle cx="${l.x}" cy="${l.y-20}" r="20" fill="${use('halo')}" opacity="${stage>i?1:0}"/><path d="M${l.x} ${l.y+9}V${l.y-27}" stroke="#31444a" stroke-width="3"/><path d="M${l.x-5} ${l.y-25}h10l-2 11h-6Z" fill="${stage>i?'#fef0ab':'#5d7991'}"/><path d="M${l.x-6} ${l.y-25}h12l-6 -5Z" fill="#30454b"/></g>`).join('')}
   ${pine(14,280,1.15)}${pine(328,267,1.03)}
   ${stage>=3?heart(266,86,'#f1d6a9',.55):''}`;
 }else if(id==='year'){
   drawing=`<circle cx="170" cy="160" r="130" fill="${use('halo')}" opacity=".16"/>
   <path d="M0 284Q70 248 170 275T340 251V330H0Z" fill="#403c43"/>
   <path d="M0 277Q55 251 106 272T230 270 340 249" fill="none" stroke="#daab87" stroke-width="2" opacity=".4"/>
   ${[0,1,2].map((i)=>{const t=stage>i;const cx=64+i*106,cy=155+(i===1?-28:5);return `<g transform="translate(${cx} ${cy}) rotate(${[-9,3,9][i]})"><rect x="-42" y="-56" width="84" height="120" rx="9" fill="#d4c3a7" opacity=".3" transform="translate(0 5)"/><rect x="-42" y="-56" width="84" height="120" rx="8" fill="#f0e2c9"/><rect x="-34" y="-48" width="68" height="83" rx="3" fill="${t?['#ce9c6c','#71929b','#ac897f'][i]:'#203b48'}"/>${t?(i===0?`<circle r="16" cy="-12" fill="#f6d7a4"/><path d="M-34 35 -12 3 0 18 19 -7 34 10V35Z" fill="#5e7565"/>`:i===1?`<path d="M-24 2Q-5 -38 24 2 11 21 -8 31Z" fill="#efbf9a"/><circle cy="-10" r="9" fill="#fff0c6"/>`:heart(0,0,'#f8d8b2',.7)):`<path d="M-10 -6H10V11H-10Z M-6 -6V-14Q0 -22 6 -14V-6" fill="none" stroke="#b8a88f" stroke-width="3"/>`}<circle cy="49" r="4" fill="${t?'#915b4e':'#bca98e'}"/></g>`}).join('')}
   <path d="M145 240Q170 258 195 240" fill="none" stroke="#f3bb85" stroke-width="2"/>
   ${stage>=3?heart(170,53,'#f5c591',.6):star(170,45,12,'#e5bd87','spark')}`;
 }else if(id==='wish'){
   const pts=[[68,122],[172,59],[264,137]];
   drawing=`<circle cx="170" cy="145" r="133" fill="#283f65" opacity=".52"/>
   <circle cx="170" cy="145" r="118" fill="none" stroke="#748da3" stroke-width="1" stroke-dasharray="2 10" opacity=".5"/>
   <path d="M0 260Q90 214 166 256T340 222V330H0Z" fill="#2b4b57"/><path d="M0 289Q90 244 174 285T340 256V330H0Z" fill="#1f3d42"/>
   <path d="M68 122L172 59 264 137" stroke="#edc28c" opacity="${stage>=2?.65:.23}" stroke-width="2" stroke-dasharray="4 6" fill="none"/>
   ${pts.map(([a,b],i)=>`<circle cx="${a}" cy="${b}" r="49" fill="${use('halo')}" opacity="${stage>i?'.82':'.12'}"/>${star(a,b,stage>i?25:17,stage>i?'#ffdfa0':'#6687a7',animate&&stage>i?'glow':'')}`).join('')}
   <path d="M112 219 170 185 228 219 212 266H128Z" fill="#d0a67b" opacity=".67"/><path d="M112 219 170 248 228 219" fill="none" stroke="#e5cc9d" stroke-width="2"/>
   ${stage>=3?heart(170,208,'#ffdf9d',.56):''}`;
 }else{
   drawing=`<circle cx="170" cy="150" r="123" fill="${use('halo')}" opacity=".2"/>
   <path d="M170 0V55" stroke="#c9b38d" stroke-width="2"/><rect x="153" y="49" width="34" height="18" rx="6" fill="#bfa16e"/>
   <g class="${animate?'float':''}"><circle cx="170" cy="151" r="88" fill="${use('silver')}"/>
   <circle cx="170" cy="151" r="82" fill="none" stroke="#f6ead9" stroke-width="1" opacity=".7"/>
   ${Array.from({length:6},(_,i)=>`<g transform="translate(170 151) rotate(${i*60})" stroke="#fdf3e1" stroke-width="4" stroke-linecap="round" fill="none"><path d="M0 0V-54 M0 -24L-14 -37 M0 -24L14 -37 M0 -41L-9 -49 M0 -41L9 -49"/></g>`).join('')}
   <circle cx="170" cy="151" r="9" fill="#fff7e0"/>${stage?heart(170,151,'#f8d6a6',1.2):''}</g>
   <path d="M0 275Q112 237 170 271T340 253V330H0Z" fill="#466f68"/>
   ${star(80,66,10,'#f0d2a2')}${star(266,96,7,'#f0d2a2')}${star(103,245,5,'#f0d2a2')}`;
 }
 return `<div class="art" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 320" preserveAspectRatio="xMidYMid slice">${defs}<rect width="340" height="320" fill="${use('sky')}"/>${stars}${drawing}</svg></div>`;
}
function cardHTML(id){
 const p=products[id];return `<a class="card" href="?gift=${id}" data-gift="${id}">${art(id,isSar(id)?0:isFree(id)?0:2)}<div class="card-body"><span class="tag">${p.tag}</span><h2 class="card-title">${p.title}</h2><p>${p.description}</p><div class="card-price"><span>${p.price?'2,500₮':'Үнэгүй'}</span><span>Турших →</span></div></div></a>`;
}
let selected='home',model=null,guest=false,stage=0,freeLink='',previewed=false;
let creatorView=null;
const measureView=id=>{creatorView=id;metrics.view(id)};
document.addEventListener('visibilitychange',()=>{if(creatorView&&!guest)metrics.view(creatorView)});
const hide=(s,v)=>$(s).hidden=v;
function mainArea(name){for(const s of ['catalog','editor','player'])hide('#'+s,s!==name);scrollTo(0,0);}
function clearStatus(){$('#sendStatus').textContent=''; $('#error').textContent='';}
function editor(id,restore){
 selected=id;const p=products[id];previewed=false;clearStatus();measureView(id);
 mainArea('editor');$('#editorPoster').innerHTML=art(id,isSar(id)?0:isFree(id)?0:2);
 $('#editorPrice').textContent=p.price?'Загвар үзэх үнэгүй · Захиалах үнэ 2,500₮':'ҮНЭГҮЙ · ТӨЛБӨРГҮЙ ИЛГЭЭХ';
 $('#editorTitle').textContent=p.title;$('#editorDescription').textContent=p.description;
 const f=$('#form');f.elements.to.value=restore?.to??'';f.elements.from.value=restore?.from??'';f.elements.letter.value=restore?.letter??'';f.elements.letter.placeholder=isSar(id)?'Сар шинэдээ сайхан шинэлээрэй!':'Шинэ ондоо инээмсэглэлээр дүүрэн байгаарай';f.elements.letter.maxLength=isFree(id)?120:300;
 const fields=$('#extraFields');fields.replaceChildren();
 p.labels.forEach((label,i)=>{const l=document.createElement('label');l.textContent=label;const inp=document.createElement('input');inp.name='moment'+i;inp.maxLength=72;inp.required=true;inp.placeholder=p.sample[i];inp.value=restore?.moments?.[i]??'';l.append(inp);fields.append(l);});
 const example=document.createElement('button');example.type='button';example.className='secondary';example.textContent='Жишээ үг ашиглах';example.onclick=()=>{f.elements.to.value=p.to;f.elements.from.value=p.from;f.elements.letter.value=p.letter;p.sample.forEach((v,i)=>f.elements['moment'+i].value=v);};fields.append(example);
 $('#privacyNote').textContent=p.price?'Туршиж байх үед үгийг серверт илгээхгүй. Төлбөрийн үед бичвэрийг шифрлэж хадгална; холбоосыг авсан хүн л нээнэ.':'Бэлэн холбоосонд бичвэр шифрлэгдэж орно. Серверт хадгалахгүй. Холбоосыг авсан хүн таны үгийг уншина.';
}
function formData(){
 const f=$('#form');const m={tier:4,kind:'mini-2027',product:selected,to:f.elements.to.value.trim(),from:f.elements.from.value.trim(),letter:f.elements.letter.value.trim(),moments:products[selected].labels.map((_,i)=>f.elements['moment'+i].value.trim())};
 if(!validModel(m)){ $('#error').textContent='Нэр, үг бүрийг бөглөж, хэмжээг шалгаарай.';return null; }
 return m;
}
function addBtn(label,fn,strong=true){const b=document.createElement('button');b.type='button';b.className=strong?'primary':'secondary';b.textContent=label;b.onclick=fn;$('#sceneActions').append(b)}
function render(){
 const p=products[model.product], n=p.price?3:1;
 $('#scene').classList.toggle('sar-scene',isSar(model.product));
 $('#scene').classList.toggle('sar-scene-pearl',model.product==='sarfree');
 $('#sceneArt').innerHTML=art(model.product,stage,true);
 $('#stepLabel').textContent=stage===0?(isSar(model.product)?'САР ШИНИЙН НАНДИН ЗАХИДАЛ':'ТАНД ЗОРИУЛСАН БЭЛЭГ'):stage<=n?'0'+stage+' / 0'+n:'СЭТГЭЛИЙН ҮГ';
 $('#sceneTitle').textContent=stage===0?model.to:stage<=n?(isSar(model.product)?(isFree(model.product)?'Сар шинэдээ сайхан шинэлээрэй!':['Эрүүл энхийн ерөөл','Элбэг дэлбэгийн ерөөл','Айл гэрийн ерөөл'][stage-1]):model.product==='home'?'Замын гэрэл '+stage:model.product==='year'?'Дурсамж '+stage:model.product==='wish'?'Од '+stage:'Шинэ оны мэнд!'):model.to;
 $('#sceneText').textContent=stage===0?model.from+' · '+p.title:stage<=n?(p.price?model.moments[stage-1]:(isSar(model.product)?'Элгээрээ энх амгалан, төрлөөрөө түвшин амгалан.':'Танд зориулсан бяцхан мэндчилгээ.')):model.letter+'\n\n♡ '+model.from;
 $('#sceneActions').replaceChildren();$('#dots').innerHTML=Array.from({length:n+2},(_,i)=>'<i'+(i<=stage?' class="on"':'')+'></i>').join('');
 if(stage===0)addBtn(isSar(model.product)?'Хадгаа тайлж нээх':model.product==='home'?'Замдаа гарах →':model.product==='year'?'Дурсамжаа нээх →':model.product==='wish'?'Одоо асаах →':'Цасан ширхгийг нээх →',()=>{stage++;render()});
 else if(stage<=n)addBtn(stage===n?'Захиагаа нээх ♡':isSar(model.product)?'Дараагийн ерөөл →':model.product==='home'?'Дараагийн гэрлийг асаах →':model.product==='year'?'Дараагийн дурсамж →':'Дараагийн одыг асаах →',()=>{stage++;render()});
 else {if(guest){addBtn('Өөрийн бэлгээ бүтээх',()=>location.assign('/belen/'),true);addBtn('Дахин үзэх',()=>{stage=0;render()},false)}else{previewed=true;metrics.track('preview_complete',model.product);$('#sendTitle').textContent=p.price?'Бэлгээ бэлэн болгож илгээ':'Мэндчилгээгээ үнэгүй илгээ';$('#sendText').textContent=p.price?'QPay-ээр 2,500₮ төлбөр баталгаажсаны дараа хувийн холбоосыг авна.':'Холбоос үүсгээд хүссэн хүндээ явуулаарай. Төлбөр авахгүй.';$('#sendBtn').textContent=p.price?'QPay-ээр 2,500₮ төлөх →':'Үнэгүй холбоос үүсгэх →';hide('#sendBox',false);addBtn('Илгээх',()=>$('#sendBox').scrollIntoView({block:'start'}));}}
 if(stage<=n)hide('#sendBox',true);
}
function player(m,isGuest){
 model=m;guest=isGuest;stage=0;freeLink='';previewed=false;clearStatus();hide('#shareArea',true);hide('#sendBox',true);
 mainArea('player');$('#modeBadge').textContent=guest?'ДУРСАМЖИЙН ЦЭЦЭРЛЭГ · БЭЛЭГ':'УРЬДЧИЛЖ ҮЗЭХ · ҮНЭГҮЙ';
 hide('#leavePreview',guest);render();
}
$('#cards').innerHTML=productIds.map(cardHTML).join('');
$('#cards').onclick=e=>{const a=e.target.closest('[data-gift]');if(a){e.preventDefault();history.replaceState(null,'','?gift='+a.dataset.gift);editor(a.dataset.gift);}};
$('#backCatalog').onclick=()=>{history.replaceState(null,'','/belen/');mainArea('catalog');measureView('catalog')};
$('#form').onsubmit=e=>{e.preventDefault();const m=formData();if(m){if(e.isTrusted)metrics.track('preview',m.product);player(m,false)}};
$('#leavePreview').onclick=()=>editor(model.product,model);
$('#restart').onclick=()=>{stage=0;render()};
$('#scene .snow').innerHTML=Array.from({length:31},(_,i)=>`<i style="left:${(i*17)%100}%;animation-delay:-${i*.62}s;animation-duration:${8+i%8}s;width:${1+i%4}px;height:${1+i%4}px"></i>`).join('');
const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
function bytesB64(bytes){let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s)}
function url64(bytes){return bytesB64(bytes).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')}
function read64(s){return Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0))}
$('#sendBtn').onclick=async()=>{
 const btn=$('#sendBtn');if(guest||!previewed||!validModel(model)||btn.disabled)return;
 btn.disabled=true;
 try{
  const p=products[model.product];
  const {bytes,code}=await seal(model);
  const raw=new Uint8Array(await bytes.arrayBuffer());
  if(raw.length>6000)throw Error('Бичвэр хэт урт байна.');
  if(!p.price){
   if(!freeLink){freeLink=location.origin+'/belen/#free='+url64(raw)+'.'+code;}
   if(freeLink.length>2000)throw Error('Холбоос хэт урт. Бичвэрээ богиносгоно уу.');
   $('#shareLink').value=freeLink;hide('#shareArea',false);$('#sendStatus').textContent='Үнэгүй холбоос бэлэн. Хадгалж аваад хүссэн хүндээ илгээгээрэй.';metrics.track('free_link',model.product);hide('#nativeShare',!navigator.share);return;
  }
  if(!QPAY_NEW_CHECKOUT_ENABLED)throw Error('QPay түр хаалттай байна. Төлбөр бүү шилжүүлээрэй.');
  const cipher=bytesB64(raw),token=hex(),share=hex();
  await saveDraft(token,{tier:4,cipher,recovery:cipher,consentVersion:QPAY_CONSENT_VERSION});
  metrics.track('checkout',model.product);
  location.assign('/?mini=1#qpay='+token+'.'+share+'.'+code);
 }catch(e){$('#sendStatus').textContent=e.message||'Холбоос үүсгэхэд алдаа гарлаа. Дахин оролдоно уу.';}finally{btn.disabled=false;}
};
$('#copyLink').onclick=async()=>{try{await navigator.clipboard.writeText(freeLink);$('#sendStatus').textContent='Холбоос хууллаа.';}catch{$('#shareLink').select();$('#sendStatus').textContent='Сонгосон холбоосыг хуулна уу.';}};
$('#nativeShare').onclick=async()=>{try{await navigator.share({title:'Дурсамжийн цэцэрлэг · мэндчилгээ',url:freeLink});}catch{/* share cancellation */}};
function failed(){mainArea('player');guest=true;hide('#leavePreview',true);hide('#restart',true);$('#modeBadge').textContent='БЭЛГИЙН ХОЛБООС';$('#sceneArt').innerHTML=art('home',0);$('#stepLabel').textContent='';$('#sceneTitle').textContent='Бэлэг нээгдсэнгүй';$('#sceneText').textContent='Холбоосоо бүтнээр нь нээх эсвэл илгээгчээс дахин авна уу.';$('#sceneActions').replaceChildren();addBtn('Бүх бэлэг үзэх',()=>location.assign('/belen/'));hide('#sendBox',true)}
async function boot(){
 if(location.hash.startsWith('#free=')){
  try{
   const [,cipher,key]=/^#free=([A-Za-z0-9_-]{42,2200})\.([A-Za-z0-9_-]{43})$/.exec(location.hash);
   const m=await unsealInvite(read64(cipher).buffer,key);
   if(!validModel(m)||!isFree(m.product))throw Error();player(m,true);
  }catch{failed()}return;
 }
 if(location.hash.startsWith('#invite=')){
  mainArea('player');hide('#leavePreview',true);hide('#restart',true);$('#sceneTitle').textContent='Бэлэг нээж байна…';
  try{
   const [,share,key]=/^#invite=([a-f0-9]{64})\.([A-Za-z0-9_-]{43})$/.exec(location.hash);
   const r=await fetch(QPAY_PREVIEW_API+'/garden/qpay/gift',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({share}),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});
   if(!r.ok)throw Error();
   const m=await unsealInvite(await r.arrayBuffer(),key);if(!validModel(m)||isFree(m.product))throw Error();hide('#restart',false);player(m,true);
  }catch{failed()}return;
 }
 const id=new URLSearchParams(location.search).get('gift');if(productIds.includes(id))editor(id);else measureView('catalog');
}
await boot();
