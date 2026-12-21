const titles={jingle:'Jingle Bells',silent:'Silent Night',deck:'Deck the Halls'}
export const preset=id=>Object.hasOwn(titles,id)
export const audioId=id=>preset(id)||id==='upload'
export async function readSong(file){
 if(!file||!file.name.toLowerCase().endsWith('.mp3')||file.size<256||file.size>3500000)throw Error('3.5 МБ хүртэлх MP3 файл сонгоно уу.')
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(!(bytes[0]===73&&bytes[1]===68&&bytes[2]===51)&&!(bytes[0]===255&&(bytes[1]&224)===224))throw Error('MP3 файлаа шалгана уу.')
 const object=URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}))
 try{
  await new Promise((ok,fail)=>{
   const check=new Audio()
   const timer=setTimeout(()=>done(false),15000)
   function done(valid){
    clearTimeout(timer);check.onloadeddata=check.onerror=null
    check.removeAttribute('src');check.load()
    valid?ok():fail(Error('Энэ MP3 тоглохгүй байна. Өөр файл сонгоно уу.'))
   }
   check.onloadeddata=()=>done(true);check.onerror=()=>done(false)
   check.preload='auto';check.src=object
  })
 }finally{URL.revokeObjectURL(object)}
 return encode(bytes)
}
export function encode(bytes){
 let out=''
 for(let i=0;i<bytes.length;i+=16384)out+=String.fromCharCode(...bytes.subarray(i,i+16384))
 return btoa(out)
}
export function soundtrack($,form){
 const a=new Audio(),file=$('#mp3'),select=form.elements.song,notice=$('#audioNotice')
 a.loop=true
 let payload='',url='',current='',revision=0
 function update(){
  $('.play').textContent=a.paused?'▶':'Ⅱ'
  $('.play').setAttribute('aria-label',a.paused?'Дуу сонсох':'Дууг түр зогсоох')
  $('#listen').textContent=a.paused?'♫ Сонсох':'Ⅱ Түр зогсоох'
 }
 function stop(){
  a.pause();a.removeAttribute('src');a.load();current='';notice.textContent='';update()
 }
 function install(data){
  if(url)URL.revokeObjectURL(url)
  payload=data;url=''
  if(data){
   const raw=atob(data),bytes=new Uint8Array(raw.length)
   for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
   url=URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}))
  }
 }
 function render(){
  const own=select.value==='upload'
  $('#own').hidden=!own
  file.disabled=!own
  if(own)file.setCustomValidity(payload?'':'MP3 файл сонгоод ачаалж дуустал хүлээнэ үү.')
 }
 file.onchange=async()=>{
  stop();install('');render()
  const n=++revision,f=file.files[0]
  $('#fileStatus').textContent=f?'Шалгаж байна…':''
  if(!f)return
  try{
   const data=await readSong(f)
   if(n!==revision)return
   install(data);$('#fileStatus').textContent='Бэлэн · '+(f.size/1000000).toFixed(2)+' МБ'
  }catch(err){if(n===revision)$('#fileStatus').textContent=err.message}
  render()
 }
 a.onplay=a.onpause=update
 return {stop,render,get data(){return payload},
  restore(data){
   if(typeof data!=='string'||!data.length||data.length>4666668||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw Error()
   install(data)
  },
  async toggle(id){
   if(!a.paused){a.pause();return}
   if(id==='upload'&&!payload)return file.reportValidity()
   if(current!==id){a.src=preset(id)?'./'+id+'.mp3':url;current=id}
   notice.textContent=''
   try{await a.play()}catch(e){if(e.name!=='AbortError'){notice.textContent='Дуу тоглосонгүй. Пянз дээр дахин дарна уу.';current='';update()}}
  }
 }
}
