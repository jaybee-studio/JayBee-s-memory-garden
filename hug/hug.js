import {seal,unsealInvite} from '../gift-crypto.mjs?v=invite1'
import {saveDraft} from '../qpay-draft.mjs?v=timeout2'
import {QPAY_CONSENT_VERSION} from '../qpay-terms.mjs'
import {QPAY_NEW_CHECKOUT_ENABLED,QPAY_PREVIEW_API} from '../qpay-config.mjs'
const $=s=>document.querySelector(s), form=$('form'), world=$('#world'), actions=$('#actions'), caption=$('#caption')
const random=Math.random
function paint(selector,n,fn){
 $(selector).innerHTML=Array.from({length:n},(_,i)=>fn(i)).join('')
}
paint('#woods',32,i=>'<use href="#pine" transform="translate('+i*14+' 350) scale('+(0.16+random()*.33)+') translate(0 -148)" opacity=".7"/>')
paint('#stars',95,()=>'<circle fill="#fff6d5" cx="'+random()*420+'" cy="'+random()*264+'" r="'+random()*1.55+'"/>')
paint('#ripples',70,()=>'<rect fill="#fce3c7" opacity=".31" x="'+random()*420+'" y="'+(382+random()*151)+'" width="'+random()*52+'" height="1.4"/>')
paint('#flakes',66,()=>'<i style="left:'+random()*100+'%;width:'+(1+random()*4)+'px;aspect-ratio:1;opacity:'+(random()*.6+.25)+';animation-duration:'+(7+random()*11)+'s;animation-delay:-'+random()*18+'s"></i>')
let ctx,loop,k=0
$('#music').onclick=async function(){
 try{
 ctx??=new AudioContext()
 if(loop){clearInterval(loop);loop=null;await ctx.suspend()}
 else{
 await ctx.resume()
 const play=()=>{
 const n=[0,7,12,16,14,12,7,4,2,9,14,17,16,12,7,4][k++%16]
 const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime
 o.frequency.value=261.63*2**(n/12)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.075,t+.035);g.gain.exponentialRampToValueAtTime(.0001,t+2)
 o.connect(g).connect(ctx.destination);o.start();o.stop(t+2)
 }
 play();loop=setInterval(play,510)
 }
 this.textContent=loop?'♫  Ая унтраах':'♫  Ая асаах'
 this.setAttribute('aria-pressed',String(!!loop))
 }catch{this.textContent='Ая тоглосонгүй'}
}
const sample={to:'Ээждээ',sender:'Хүүгээс нь',memory:'Хамтдаа цасан хүн хийсэн орой',letter:'Ээж ээ,\n\nБагадаа таны бээлий дотор гараа шургуулж дулаацуулдаг байснаа санаж байна. Энэ удаа би таныгаа холоос чанга тэврээд авъя.\n\nШинэ жилийн мэнд!'}
let chosen='',data=sample,guest=false,timer
function scene(type,tag,title,desc=''){
 clearTimeout(timer)
 world.className=type
 $('#bear').className=''
 actions.replaceChildren()
 caption.replaceChildren()
 for(const [name,value] of [['small',tag],['h1',title],['p',desc]]){
 const el=document.createElement(name);el.textContent=value;caption.append(el)
 }
 caption.scrollTop=0
}
function button(text,go,gold=false){
 const b=document.createElement('button');b.textContent=text;b.onclick=go
 if(gold)b.className='gold'
 actions.append(b)
}
function home(){
 form.hidden=true
 scene('','ЦАХИМ БЭЛЭГ   ·   2,500₮','Холоос тэврье','Бамбарууш таны захиаг хүргэнэ.')
 button('Тэврэлт бэлдэх  →',edit,true)
 button('Жишээ үзэх',()=>{data=sample;start()})
}
function edit(){
 home();form.hidden=false
 form.scrollIntoView({block:'start'})
}
function start(){
 chosen='';form.hidden=true;scrollTo(0,0)
 scene('',guest?'ТАНД ТЭВРЭЛТ ИРЛЭЭ':'УРЬДЧИЛЖ ҮЗЭХ',data.to,data.sender)
 button('Аяллаа эхлэх  →',walk,true)
 if(!guest)button('Бэлтгэх хэсэгт буцах',edit)
}
function walk(){
 scene('walk','01   /   03','Мөсөн дээгүүр','Дурсамжаа сонгоод бамбаруушийг хөтлөөрэй.')
 const choices=[data.memory,'Хамт инээсэн мөч','Дахин уулзах өдөр']
 for(const label of new Set(choices))button(label,()=>{
 actions.replaceChildren()
 $('#bear').className='jump'
 chosen=label
 caption.querySelector('p').textContent=label
 timer=setTimeout(hug,1100)
 })
}
function hug(){
 scene('hug','02   /   03','Чанга тэвэрье!',chosen==='Дахин уулзах өдөр'?'Удахгүй уулзъя.':chosen==='Хамт инээсэн мөч'?'Чиний инээмсэглэл санаанд орлоо.':'Хол байсан ч сэтгэлээрээ хамт.')
 timer=setTimeout(()=>button('Захиагаа нээх  ♡',letter,true),2300)
}
function letter(){
 scene('note','03   /   03',data.to,'«'+(chosen||data.memory)+'»\n\n'+data.letter+'\n\n♡  '+data.sender)
 button(guest?'Хариу тэврэлт бэлдэх':'Тэврэлт бэлдэх',guest?()=>location.assign('/hug/'):edit,true)
 button('Дахин үзэх',start)
}
function read(){
 for(const input of form.querySelectorAll('input,textarea')){
 input.setCustomValidity(input.value.trim()?'':'Бичвэрээ оруулна уу.')
 input.oninput=()=>input.setCustomValidity('')
 }
 if(!form.reportValidity())return
 return {tier:4,kind:'hug1',...Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))}
}
$('#preview').onclick=()=>{const m=read();if(m){data=m;start()}}
const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
form.onsubmit=async e=>{
 e.preventDefault()
 const m=read(),btn=form.querySelector('.gold')
 if(!m||btn.disabled)return
 btn.disabled=true
 try{
 if(!QPAY_NEW_CHECKOUT_ENABLED)throw Error()
 const {bytes,code}=await seal(m)
 const cipher=btoa(String.fromCharCode(...new Uint8Array(await bytes.arrayBuffer())))
 const token=hex(),share=hex()
 await saveDraft(token,{tier:4,cipher,recovery:cipher,consentVersion:QPAY_CONSENT_VERSION})
 location.assign('/?hug=1#qpay='+token+'.'+share+'.'+code)
 }catch{
 $('[role=alert]').textContent='Захиалга эхэлсэнгүй. Хөтчийн хадгалах тохиргоогоо шалгаад дараа дахин оролдоно уу.'
 btn.disabled=false
 }
}
addEventListener('pageshow',()=>form.querySelector('.gold').disabled=false)
if(!location.hash)home()
else{
 guest=true
 scene('','','Захиаг нээж байна…')
 try{
 const [,share,key]=/^#invite=([a-f0-9]{64})[.]([A-Za-z0-9_-]{43})$/.exec(location.hash)
 const r=await fetch(QPAY_PREVIEW_API+'/garden/qpay/gift',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({share}),cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(30000)})
 if(!r.ok)throw Error()
 const m=await unsealInvite(await r.arrayBuffer(),key)
 if(m.kind!=='hug1'||Object.entries({to:32,sender:32,letter:800,memory:72}).some(([k,n])=>typeof m[k]!=='string'||!m[k].trim()||m[k].length>n))throw Error()
 data=m;start()
 }catch{
 scene('','','Тэврэлт нээгдсэнгүй','Интернэт холболтоо шалгах эсвэл бүтэн холбоосыг дахин аваарай.')
 button('Дахин оролдох',()=>location.reload(),true)
 }
}