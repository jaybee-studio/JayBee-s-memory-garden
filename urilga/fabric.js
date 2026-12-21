// Only recolor the textile hues. Coordinates refer to one 543 × 965 panel.
const image=new Image()
const clamp=x=>Math.max(0,Math.min(1,x))
function protectedArea(panel,x,y){
 if(panel===0){
  const dx=x-147-.13*(y-320)
  return (y+.13*(x-147)>=260&&y+.13*(x-147)<=676&&Math.abs(dx)<72) || Math.hypot(x-367,y-645)<44&&x<390
 }
 if(panel===1){
  const topX=x-251-.16*(y-200),topY=y+.16*(x-251)
  const lowerX=x-375+.13*(y-659),lowerY=y-.13*(x-375)
  const seal=Math.hypot(x-424,y-790)<65
  const bow=x<303&&y>590+(x-206)*.85
  return Math.abs(topX)<88&&topY>122&&y<270-.12*(x-200)&&x<335-.82*(y-196) ||
   Math.abs(lowerX)<102&&lowerY>573&&lowerY<768&&!seal&&!bow ||
   Math.hypot(x-413,y-454)<55
 }
 return Math.hypot(x-280,y-176)<49 || (x>349&&x<496&&y>232&&y<374) ||
   (x<142&&y>645&&y<930)
}
export function fabrics(canvas){
 const ctx=canvas.getContext('2d')
 let base,weights,prev=-1,last='',frame=0
 function paint(panel,hex){
  canvas.hidden=!hex
  if(!hex){last='';return}
  if(!image.naturalWidth || last===panel+hex)return
  if(panel!==prev){
   ctx.drawImage(image,panel*543,0,543,965,0,0,543,965)
   base=ctx.getImageData(0,0,543,965)
   weights=new Float32Array(543*965)
   const a=base.data
   for(let i=0,j=0;i<a.length;i+=4,j++){
    const r=a[i],g=a[i+1],b=a[i+2]
    // Fade the mask before the warm golds and cream highlights.
    const red=clamp((r-Math.max(g,b)-4)/15)*clamp((.47-(g-b)/Math.max(1,r-b))/.35)
    const navy=panel===0?clamp((b-r-5)/16)*clamp((b-g-2)/9):0
    if((red||navy)&&!protectedArea(panel,j%543,Math.floor(j/543)))weights[j]=Math.max(red,navy)
   }
   prev=panel
  }
  const target=hex.slice(1).match(/../g).map(s=>parseInt(s,16))
  const hi=Math.max(...target),lo=Math.min(...target)
  const tint=target.map(v=>(v-lo)/Math.max(1,hi-lo))
  const sat=(hi-lo)/Math.max(1,hi)
  const light=.30*tint[0]+.55*tint[1]+.15*tint[2]
  const gain=(.78+hi/450)/(.8+light*.58)
  const result=ctx.createImageData(543,965),a=base.data,d=result.data
  d.set(a)
  for(let i=0,j=0;i<a.length;i+=4,j++){
   const w=weights[j]
   if(!w)continue
   const min=Math.min(a[i],a[i+1],a[i+2]),range=Math.max(a[i],a[i+1],a[i+2])-min
   for(let k=0;k<3;k++){
    const value=min+range*gain*(tint[k]*sat+.63*(1-sat))
    d[i+k]=a[i+k]+w*(value-a[i+k])
   }
  }
  ctx.putImageData(result,0,0)
  last=panel+hex
 }
 let pending
 image.onload=()=>pending?.()
 image.src='cards.webp'
 return (panel,hex)=>{
  pending=()=>paint(panel,hex)
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(pending)
 }
}
