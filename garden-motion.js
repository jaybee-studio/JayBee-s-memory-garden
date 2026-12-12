/* Decorative effects only. No network, storage, payment or order changes. */
(()=>{
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const css=document.createElement('style');css.textContent=`
@keyframes mg-rise{from{opacity:0;transform:translateY(18px) scale(.985)}to{opacity:1;transform:none}}
@keyframes mg-shimmer{0%{opacity:0;transform:translateX(-125%) skewX(-18deg)}25%{opacity:.6}100%{opacity:0;transform:translateX(125%) skewX(-18deg)}}
@keyframes mg-spark{0%{opacity:0;transform:translate3d(0,0,0) scale(.2)}20%{opacity:1}100%{opacity:0;transform:translate3d(var(--dx),var(--dy),0) rotate(130deg) scale(.6)}}
@keyframes mg-wing{0%,100%{transform:scaleX(.35)}50%{transform:scaleX(1)}}
@keyframes mg-drift{0%{opacity:0;transform:translate3d(0,0,0) rotate(-10deg)}15%,75%{opacity:.8}100%{opacity:0;transform:translate3d(var(--dx),var(--dy),0) rotate(90deg)}}
@keyframes mg-glow{0%,100%{box-shadow:0 0 12px #e7b86a55}50%{box-shadow:0 0 26px #f8d58e99}}
.mg-revealed{animation:mg-rise .85s cubic-bezier(.2,.65,.3,1) both}
.recipient .memory .photo{position:relative;isolation:isolate}
.recipient .memory.mg-revealed .photo:after{content:'';position:absolute;inset:0;background:linear-gradient(105deg,transparent 25%,#fff6d9a0 50%,transparent 75%);pointer-events:none;animation:mg-shimmer 1.35s .2s both;clip-path:inset(0 round 8px)}
.cover .seal{animation:mg-glow 2.8s ease-in-out infinite;transition:opacity .45s}
.cover.opened .seal{animation:none;pointer-events:none}
.cover.opened .note{box-shadow:0 0 30px #e9c17988}
.letter[open]>p,#forestNote:not([hidden]) article,#demoDialog[open],#museumLetter[open]{animation:mg-rise .55s ease-out both}
.mg-particle{position:fixed;z-index:9999;pointer-events:none;color:#ffe3a1;font-size:15px;line-height:1;animation:mg-spark var(--dur) ease-out forwards;text-shadow:0 0 8px #ffc66d}
.mg-drift{position:absolute;pointer-events:none;inset:0;overflow:hidden;z-index:1}
.mg-drift span{position:absolute;left:var(--x);top:var(--y);font-size:var(--size);color:var(--color);animation:mg-drift var(--dur) var(--delay) linear infinite;opacity:0;text-shadow:0 0 8px #f9ca7d99}
.mg-drift i{display:inline-block;font-style:normal;animation:mg-wing .9s ease-in-out infinite}
.mg-celebrate{animation:mg-glow 1.8s ease-in-out 2}
@media(prefers-reduced-motion:reduce){.mg-revealed,.mg-drift span,.mg-drift i,.mg-particle,.mg-celebrate,.cover .seal,.recipient .memory.mg-revealed .photo:after,.letter[open]>p,#forestNote article,#demoDialog[open],#museumLetter[open]{animation:none!important}.mg-drift,.mg-particle{display:none!important}}
`;document.head.append(css);
if(reduce.matches)return;
const small=matchMedia('(max-width: 700px)').matches;
function burst(el,count=small?14:26){if(!el||reduce.matches)return;const r=el.getBoundingClientRect();if(!r.width||!r.height)return;for(let i=0;i<count;i++){const p=document.createElement('span'),a=i/count*Math.PI*2,d=55+Math.random()*105;p.className='mg-particle';p.setAttribute('aria-hidden','true');p.textContent=i%5===0?'♡':'✦';p.style.cssText='left:'+ (r.left+r.width/2)+'px;top:'+(r.top+r.height/2)+'px;--dx:'+Math.cos(a)*d+'px;--dy:'+(Math.sin(a)*d-25)+'px;--dur:'+(650+Math.random()*550)+'ms';document.body.append(p);setTimeout(()=>p.remove(),1300)}}
const seen=new WeakSet(),paid=new WeakSet();
const io='IntersectionObserver'in window?new IntersectionObserver(entries=>{for(const e of entries){if(e.isIntersecting){e.target.classList.add('mg-revealed');io.unobserve(e.target)}}},{threshold:.12}):null;
function drift(target,kind){if(!target||target.querySelector(':scope > .mg-drift'))return;const layer=document.createElement('div');layer.className='mg-drift';layer.setAttribute('aria-hidden','true');for(let i=0;i<(small?9:19);i++){const p=document.createElement('span');p.style.cssText='--x:'+(Math.random()*100)+'%;--y:'+(Math.random()*90)+'%;--dx:'+((Math.random()-.5)*100)+'px;--dy:'+(kind==='forest'?100:-85)+'px;--dur:'+(6+Math.random()*7)+'s;--delay:'+(-Math.random()*12)+'s;--size:'+(8+Math.random()*13)+'px;--color:'+(i%3===0?'#f0a8b6':'#ffe3a1');if(kind==='forest'&&i%4===0){const wing=document.createElement('i');wing.textContent='Ƹ̵̡Ӝ̵̨̄Ʒ';p.append(wing)}else p.textContent=kind==='forest'&&i%3===0?'❀':'✦';layer.append(p)}target.append(layer)}
function scan(){for(const el of document.querySelectorAll('.recipient .memory,.recipient .hero,.packageCard'))if(!seen.has(el)){seen.add(el);io?.observe(el)};drift(document.querySelector('.recipient .cover'),'cover');drift(document.querySelector('#forestCanvas'),'forest');for(const el of document.querySelectorAll('#mgPayState,.checkout-panel h3'))if(!paid.has(el)&&el.textContent.includes('Төлбөр баталгаажлаа')&&(el.closest('.checkout-panel')||!document.getElementById('mgPayment')?.hidden)&&!el.textContent.includes('бэлтгэж')){paid.add(el);el.classList.add('mg-celebrate');burst(el)}}
let queued=false;const schedule=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;scan()})};new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden'],characterData:true});scan();
document.addEventListener('click',e=>{const el=e.target.closest('.cover .seal,#letterOpen,#forestOpen,.letter summary,#museumLetterBtn');if(el&&!el.disabled)burst(el)},true);
})();