// Boundaries follow the original 543 × 965 invitation panels.
const frames=[
 [[76,258,153,144,'76,275 210,258 228,384 94,402'],[94,391,155,151,'94,408 229,391 249,522 114,542'],[114,528,158,148,'114,547 251,528 272,653 134,676']],
 [[161,112,185,171,'161,140 327,112 345,228 307,265 188,282'],[280,562,207,205,'293,562 487,586 468,746 447,735 432,729 418,733 396,739 383,747 374,765 281,754 282,689 293,704 294,679 315,684 302,655 285,634']],
 [[355,237,136,128,'369,237 491,249 480,365 355,351']]
]
const ns='http://www.w3.org/2000/svg'
const svg=tag=>document.createElementNS(ns,tag)
const valid=s=>typeof s==='string'&&/^data:image\/(jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(s)
export function album(layer,controls,notify){
 const images=[[],[],[]]
 let panel=-1,version=0,drawn=-1,busy=false
 function draw(id){
  if(panel===id&&drawn===version)return
  panel=id;drawn=version
  const list=frames[id],pics=images[id],first=pics.find(Boolean)
  layer.replaceChildren();controls.replaceChildren()
  const title=document.createElement('label')
  title.textContent='Өөрийн зураг · '+list.length+' жааз'
  controls.append(title)
  const row=document.createElement('div');row.className='row';controls.append(row)
  function overlay(i,url,box,shape){
   const clip=svg('clipPath'),pic=svg('image')
   clip.id='frame-'+i;clip.append(shape)
   for(const [k,v] of Object.entries({x:box[0],y:box[1],width:box[2],height:box[3],href:url,preserveAspectRatio:'xMidYMid slice','clip-path':'url(#frame-'+i+')'}))pic.setAttribute(k,v)
   layer.append(clip,pic)
  }
  list.forEach(([x,y,w,h,points],i)=>{
   const src=pics[i]||first
   if(src){
    const shape=svg('polygon');shape.setAttribute('points',points)
    overlay(i,src,[x,y,w,h],shape)
   }
   const group=document.createElement('div');group.className='slot'
   const input=document.createElement('input'),pick=document.createElement('label')
   input.type='file';input.accept='image/jpeg,image/png,image/webp';input.disabled=busy
   pick.textContent=(i+1)+' · '+(pics[i]?'Солих':'Нэмэх')
   if(src){const thumb=new Image();thumb.src=src;thumb.alt='';pick.prepend(thumb)}
   pick.append(input);group.append(pick);row.append(group)
   if(pics[i]){
    const remove=document.createElement('button')
    remove.type='button';remove.textContent='Хасах';remove.disabled=busy
    remove.onclick=()=>{pics[i]=null;version++;draw(panel)}
    group.append(remove)
   }
   input.onchange=async()=>{
    const file=input.files[0]
    if(!file||busy)return
    busy=true;notify('Зургийг бэлтгэж байна…')
    try{
     if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>24*1024*1024)throw Error()
     const source=URL.createObjectURL(file),img=new Image()
     try{
      img.src=source;await img.decode()
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
      const ratio=w/h,sw=Math.min(img.naturalWidth,img.naturalHeight*ratio),sh=sw/ratio
      const budget=[9500,14200,28200][id]
      for(const [width,q] of [[420,.87],[340,.8],[280,.73],[230,.66],[190,.58],[155,.5],[128,.42],[96,.32]]){
       canvas.width=width;canvas.height=Math.round(width/ratio)
       ctx.fillStyle='#fff';ctx.fillRect(0,0,width,canvas.height)
       ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,0,0,width,canvas.height)
       let url=canvas.toDataURL('image/webp',q)
       if(!url.startsWith('data:image/webp;'))url=canvas.toDataURL('image/jpeg',q)
       if(valid(url)&&url.length<=budget){pics[i]=url;notify('');return}
      }
      throw Error()
     }finally{URL.revokeObjectURL(source)}
    }catch{notify('Зураг нээгдсэнгүй. 24 МБ хүртэлх JPG, PNG эсвэл WebP зураг сонгоно уу.')}
    finally{busy=false;version++;draw(panel)}
   }
  })
  if(first){
   const [cx,cy,r]=[[365,644,46],[413,455,54],[280,176,45]][id]
   const circle=svg('circle')
   for(const [k,v] of Object.entries({cx,cy,r}))circle.setAttribute(k,v)
   overlay('disc',first,[cx-r,cy-r,r*2,r*2],circle)
  }
  const hint=document.createElement('small')
  hint.textContent=list.length>1?'Хоосон жаазанд эхний зураг давтагдана. Зургийн төв хэсгийг жаазанд тааруулна.':'Зургийн төв хэсгийг маркан дотор байрлуулна.'
  controls.append(hint)
 }
 return {draw,get busy(){return busy},save:()=>images[panel].slice(),restore(id,data=[]){
  if(!Array.isArray(data)||data.length>frames[id].length||data.some(s=>s!==null&&!valid(s)))throw Error()
  images[id]=data;version++
 }}
}
