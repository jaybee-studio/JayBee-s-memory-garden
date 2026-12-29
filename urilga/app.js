const $=s=>document.querySelector(s), form=$('form'),f=form.elements,card=$('article'),modal=$('dialog'),body=$('#body')
import {fabrics} from './fabric.js?v=4'
const paint=fabrics($('.tone'))
import {album} from './photos.js'
const photos=album($('#photos'),$('#slots'),msg=>$('#photoStatus').textContent=msg)
import {soundtrack,audioId} from './audio.js?v=8'
import {encode} from './audio.js?v=8'
const sound=soundtrack($,form)
let design=1,tone='',ink=''
for(const [color,title] of [['#641a22','Дарсны улаан'],['#123c31','Ногоон'],['#122951','Хөх'],['#221616','Хар'],['#886125','Алтлаг'],['#fff1ce','Шаргал']]){
 const b=document.createElement('button');b.type='button';b.dataset.ink=color
 b.setAttribute('aria-label',title+' бичвэр');b.style.setProperty('--swatch',color)
 b.onclick=()=>{ink=color;render()}
 $('#inks').insertBefore(b,$('#ink'))
}
$('#ink').oninput=e=>{ink=e.target.value}
$('#resetInk').onclick=()=>{ink='';render()}
function styleText(){
 if(ink){
  $('#ink').value=ink
  card.style.setProperty('--ink',ink)
  card.style.setProperty('--lightInk',ink)
 }else{
  card.style.removeProperty('--ink');card.style.removeProperty('--lightInk')
  $('#ink').value='#641a22'
 }
 document.querySelectorAll('[data-ink]').forEach(b=>b.setAttribute('aria-pressed',ink===b.dataset.ink))
}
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
 styleText();photos.draw(design)
 sound.render()
 $('#songHint').textContent=audioId(f.song.value)?'Пянз дээр дарж цонхгүй сонсоорой. Дахин дарвал түр зогсоно.':'Пянз дээр дарж сонсоорой. Жижигрүүлбэл дуу үргэлжилнэ. Нуувал түр зогсоно.'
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
let opener,controller,activeId='',position=0,apiLoading=false
function connect(){
 const iframe=track.firstChild
 if(!iframe||controller||!window.YT?.Player)return
 controller=new YT.Player(iframe)
}
function remember(){
 try{
  const second=controller?.getCurrentTime?.()
  if(Number.isFinite(second))position=Math.floor(second)
 }catch{}
}
const move=$('#move')
function resizePlayer(big){
 music.classList.toggle('big',big)
 music.classList.remove('top')
 size.textContent=big?'Жижигрүүлэх':'Томруулах'
 move.hidden=big
 move.textContent='↑'
 move.setAttribute('aria-label','Дээш шилжүүлэх')
}
function minimize(reset=false){
 remember()
 if(reset){activeId='';position=0}
 try{controller?.destroy?.()}catch{}
 controller=null
 track.replaceChildren();music.hidden=true;music.classList.remove('big','top')
 opener?.focus({preventScroll:true})
}
function stopAll(){
 sound.stop()
 if(!music.hidden)minimize(true)
 activeId='';position=0
}
size.onclick=()=>resizePlayer(!music.classList.contains('big'))
move.onclick=()=>{
 const up=music.classList.toggle('top')
 move.textContent=up?'↓':'↑'
 move.setAttribute('aria-label',up?'Доош шилжүүлэх':'Дээш шилжүүлэх')
}
$('#stop').onclick=()=>minimize()
$('#youtube').onclick=e=>{
 remember()
 e.currentTarget.href='https://www.youtube.com/watch?v='+activeId+'&t='+position+'s'
 minimize()
}
f.song.addEventListener('change',stopAll)
f.url.addEventListener('input',stopAll)
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!modal.open&&!music.hidden)minimize()
})
$('.play').onclick=$('#listen').onclick=async e=>{
 const id=video()
 if(!id)return f.url.reportValidity()
 if(audioId(id))return sound.toggle(id)
 if(!music.hidden)return resizePlayer(true)
 opener=e.currentTarget
 if(id!==activeId)position=0
 activeId=id
 music.hidden=false;resizePlayer(true)
 const player=document.createElement('iframe')
 player.title='YouTube'
 player.allow='autoplay; encrypted-media; fullscreen; picture-in-picture'
 player.referrerPolicy='strict-origin-when-cross-origin'
 player.src='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&playsinline=1&enablejsapi=1&origin='+encodeURIComponent(location.origin)+'&start='+position
 $('#youtube').href='https://www.youtube.com/watch?v='+id
 track.replaceChildren(player)
 size.focus({preventScroll:true})
 if(window.YT?.Player)connect()
 else if(!apiLoading){
  apiLoading=true
  window.onYouTubeIframeAPIReady=connect
  const tag=document.createElement('script');tag.src='https://www.youtube.com/iframe_api'
  tag.onerror=()=>{apiLoading=false}
  document.head.append(tag)
 }
}
$('#preview').onclick=()=>{
 if(photos.busy||!form.reportValidity())return
 document.body.className='guest';$('#back').hidden=false;scrollTo(0,0);render()
}
$('#back').onclick=()=>{document.body.className='';$('#back').hidden=true;render();$('#preview').scrollIntoView({block:'center'})}
$("#manual").onclick=async e=>{
 e.preventDefault()
 if(!form.reportValidity())return
 const order=['Шинэ жилийн урилга · 2,500₮',$('.designs [aria-pressed=true]').textContent+' · '+(tone||'Эх өнгө'),f.heading.value,f.sender.value,$('#date').textContent,f.venue.value,f.message.value,'Бичвэр: '+(ink||'Эх өнгө'),photos.save().some(Boolean)?'Зургийг чатад тусад нь хавсаргана.':'',video()==='upload'?'MP3 файлыг чатад хавсаргана.':audioId(video())?f.song.selectedOptions[0].textContent:'https://youtu.be/'+video()].join('\n')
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
 if(btn.disabled||photos.busy)return
 btn.disabled=true
 try{
 if(!QPAY_NEW_CHECKOUT_ENABLED)throw Error()
 const data={tier:4,design,tone,ink,photos:photos.save(),heading:f.heading.value,sender:f.sender.value,time:f.time.value,venue:f.venue.value,message:f.message.value,video:video()}
 const {bytes,code}=await seal(data)
 if(bytes.size>32000){$('#error').textContent='Зургийн хэмжээ хэтэрлээ. Жижиг зураг сонгоно уу.';btn.disabled=false;return}
 const recovery=encode(new Uint8Array(await bytes.arrayBuffer()))
 let cipher=recovery
 if(data.video==='upload'){
  if(!sound.data)throw Error()
  const full=await seal({...data,mp3:sound.data},code)
  if(full.bytes.size>4800000)throw Error()
  cipher=encode(new Uint8Array(await full.bytes.arrayBuffer()))
 }
 const token=hex(),share=hex()
 await saveDraft(token,{tier:4,cipher,recovery,consentVersion:QPAY_CONSENT_VERSION})
 location.assign('/?v=sound8#qpay='+token+'.'+share+'.'+code)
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
 if(m.kind==='mini-2027'){location.replace('/belen/'+location.hash)}else if(m.kind==='hug1'){location.replace('/hug/'+location.hash)}else{
 if(![0,1,2].includes(m.design)||!/^([#][a-f0-9]{6})?$/.test(m.tone)||(m.video!=='winter'&&!audioId(m.video)&&!/^[-\w]{11}$/.test(m.video)))throw Error()
 for(const name of ['heading','sender','time','venue','message'])f[name].value=m[name]
 design=m.design;tone=m.tone
 ink=/^#[a-f0-9]{6}$/i.test(m.ink)?m.ink:''
 photos.restore(design,m.photos)
 if(m.video==='upload')sound.restore(m.mp3)
 f.song.value=m.video==='winter'?f.song.options[0].value:m.video
 if(!f.song.value)f.url.value='https://youtu.be/'+m.video
 card.hidden=false;msg.remove();render()
 }
 }catch{msg.textContent='Урилга нээгдсэнгүй. Холбоосоо бүтнээр нь нээх эсвэл илгээгчээс дахин авна уу.'}
}
