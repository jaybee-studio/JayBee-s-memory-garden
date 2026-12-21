const $=s=>document.querySelector(s), form=$('form'),f=form.elements,card=$('article'),modal=$('dialog'),body=$('#body')
import {fabrics} from './fabric.js?v=4'
const paint=fabrics($('.tone'))
let design=1,tone=''
function video(){
 if(f.song.value)return f.song.value
 try{
 const u=new URL(f.url.value.trim()),h=u.hostname.replace(/^(www|music|m)\./,'')
 const id=h==='youtu.be'?u.pathname.slice(1):h==='youtube.com'?(u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(shorts|embed|live)\/([^/]+)/)?.[2]):''
 if(/^https?:$/.test(u.protocol)&&/^[\w-]{11}$/.test(id||''))return id
 }catch{}
 return ''
}
function render(){
 card.className='abc'[design]
 paint(design,tone)
 $('.custom').classList.toggle('active',!!tone&&![...document.querySelectorAll('.colors button')].some(b=>b.dataset.color===tone))
 document.querySelectorAll('.designs button').forEach((el,i)=>el.setAttribute('aria-pressed',design===i))
 document.querySelectorAll('.colors button').forEach(el=>el.setAttribute('aria-pressed',tone===el.dataset.color))
 $('#custom').hidden=!!f.song.value
 f.url.required=!f.song.value
 f.url.setCustomValidity(video()?'':'YouTube бичлэгийн бүтэн холбоос оруулна уу.')
 const date=f.time.value.replaceAll('-','.').replace('T',' · ')
 $('#title').textContent=f.heading.value
 $('#host').textContent=f.sender.value
 $('#date').textContent=date
 $('#place').textContent=f.venue.value
 $('.extra').textContent=design===0?'✧ '+f.sender.value+' ✧':'Таныг хүрэлцэн ирэхийг урьж байна. ✧'
 $('.stamp').textContent=String(+f.time.value.slice(0,4)+1)
 const p=$('.paper')
 p.style.fontSize='';$('#title').style.fontSize=''
 for(let k=1;k>0.39&&p.offsetHeight>card.offsetHeight*[.218,.235,.19][design];k-=.04){
 p.style.fontSize=(design===0?3:3.35)*k+'cqw';$('#title').style.fontSize=(design===0?5.3:6.4)*k+'cqw'
 }
}
document.querySelectorAll('.designs button').forEach((b,i)=>b.onclick=()=>{design=i;render()})
for(const [color,label] of [['','Эх өнгө'],['#08553b','Маргад'],['#173962','Хөх'],['#875782','Ягаан'],['#b18a43','Алт']]){
 const b=document.createElement('button');b.type='button';b.textContent=label;b.title=label;b.setAttribute('aria-label',label);b.dataset.color=color;b.style.setProperty('--c',color||'conic-gradient(#ab2634,#efc389,#125544,#ab2634)')
 b.onclick=()=>{tone=color;render()};$('.colors').insertBefore(b,$('[type=color]'))
}
const picker=$('[type=color]'),customLabel=document.createElement('label')
customLabel.className='custom'
customLabel.append(picker,'Өөр өнгө')
$('.colors').append(customLabel)
picker.oninput=e=>tone=e.target.value
picker.onchange=()=>{tone=picker.value;render()}
form.oninput=render
new ResizeObserver(render).observe(card)
$('#close').onclick=()=>modal.close()
modal.onclose=()=>body.replaceChildren()
$('.more').onclick=()=>{
 body.innerHTML='<h2></h2><p></p><p id="note"></p><b></b><hr>'
 body.querySelector('h2').textContent=f.heading.value
 body.querySelector('p').textContent=$('#date').textContent+' · '+f.venue.value
 $('#note').textContent=f.message.value
 body.querySelector('b').textContent=f.sender.value
 modal.showModal()
}
const music=$('#music'),track=$('#track'),size=$('#size')
let opener
function expandMusic(big){
 music.classList.toggle('big',big)
 size.textContent=big?'Жижигрүүлэх':'Томруулах'
 size.setAttribute('aria-expanded',String(big))
 if(big)size.focus({preventScroll:true})
 else opener?.focus({preventScroll:true})
}
size.onclick=()=>expandMusic(!music.classList.contains('big'))
$('#stop').onclick=()=>{
 music.hidden=true
 track.replaceChildren()
 expandMusic(false)
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!modal.open&&music.classList.contains('big'))expandMusic(false)
})
$('.play').onclick=$('#listen').onclick=e=>{
 const id=video()
 if(!id)return f.url.reportValidity()
 opener=e.currentTarget
 music.hidden=false
 expandMusic(true)
 // Keep the same iframe mounted while the invitation is being read.
 if(track.firstChild?.dataset.song===id)return
 const player=document.createElement('iframe')
 player.title='YouTube'
 player.dataset.song=id
 player.allow='autoplay; encrypted-media; fullscreen'
 player.referrerPolicy='strict-origin-when-cross-origin'
 player.src='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&playsinline=1'
 $('#youtube').href='https://www.youtube.com/watch?v='+id
 track.replaceChildren(player)
}
$('#preview').onclick=()=>{
 if(!form.reportValidity())return
 document.body.className='guest';$('#back').hidden=false;scrollTo(0,0);render()
}
$('#back').onclick=()=>{document.body.className='';$('#back').hidden=true;render();$('#preview').scrollIntoView({block:'center'})}
$("#manual").onclick=async e=>{
 e.preventDefault()
 const order=['Шинэ жилийн урилга · 2,500₮',$('.designs [aria-pressed=true]').textContent+' · '+(tone||'Эх өнгө'),f.heading.value,f.sender.value,$('#date').textContent,f.venue.value,f.message.value,'https://youtu.be/'+video()].join('\n')
 body.innerHTML='<h2>Урилга захиалах</h2><p>Доорх мэдээллээ хуулж Дурсамжийн чат руу илгээгээрэй. Чатаар баталгаажсаны дараа захиалга бүртгэгдэнэ.</p><textarea readonly rows="7"></textarea><button class="primary">Хуулах</button><p><a target="_blank" rel="noopener" href="https://www.facebook.com/profile.php?id=61597420502048">Дурсамжийн Facebook хуудас ↗</a></p>'
 body.querySelector('textarea').value=order
 body.querySelector('button').onclick=async function(){try{await navigator.clipboard.writeText(order);this.textContent='Хууллаа ✓'}catch{body.querySelector('textarea').select();this.textContent='Сонгосон бичвэрийг хуулна уу'}}
 modal.showModal()
}
render()
import {seal,unsealInvite} from '../gift-crypto.mjs?v=invite1'
import {saveDraft} from '../qpay-draft.mjs?v=timeout2'
import {QPAY_CONSENT_VERSION} from '../qpay-terms.mjs'
import {QPAY_PREVIEW_API,QPAY_NEW_CHECKOUT_ENABLED} from '../qpay-config.mjs'
const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
form.onsubmit=async e=>{
 e.preventDefault()
 const btn=form.querySelector('.primary')
 if(btn.disabled)return
 btn.disabled=true
 try{
 if(!QPAY_NEW_CHECKOUT_ENABLED)throw Error()
 const data={tier:4,design,tone,heading:f.heading.value,sender:f.sender.value,time:f.time.value,venue:f.venue.value,message:f.message.value,video:video()}
 const {bytes,code}=await seal(data)
 const cipher=btoa(String.fromCharCode(...new Uint8Array(await bytes.arrayBuffer())))
 const token=hex(),share=hex()
 await saveDraft(token,{tier:4,cipher,recovery:cipher,consentVersion:QPAY_CONSENT_VERSION})
 location.assign('/#qpay='+token+'.'+share+'.'+code)
 }catch{$('#error').textContent='Захиалга хадгалагдсангүй. Хөтчийн хадгалах тохиргоогоо шалгах эсвэл чатаар захиалаарай.';btn.disabled=false}
}
addEventListener('pageshow',()=>form.querySelector('.primary').disabled=false)
if(location.hash.startsWith('#invite=')){
 document.body.className='guest'
 card.hidden=true
 const msg=document.createElement('p');msg.textContent='Урилга нээж байна…';$('main').append(msg)
 try{
 const [,share,key]=/^#invite=([a-f0-9]{64})\.([A-Za-z0-9_-]{43})$/.exec(location.hash)
 const r=await fetch(QPAY_PREVIEW_API+'/garden/qpay/gift',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({share}),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)})
 if(!r.ok)throw Error()
 const m=await unsealInvite(await r.arrayBuffer(),key)
 if(![0,1,2].includes(m.design)||!/^([#][a-f0-9]{6})?$/.test(m.tone)||!/^[-\w]{11}$/.test(m.video))throw Error()
 for(const name of ['heading','sender','time','venue','message'])f[name].value=m[name]
 design=m.design;tone=m.tone;f.song.value='';f.url.value='https://youtu.be/'+m.video
 card.hidden=false;msg.remove();render()
 }catch{msg.textContent='Урилга нээгдсэнгүй. Холбоосоо бүтнээр нь нээх эсвэл илгээгчээс дахин авна уу.'}
}
