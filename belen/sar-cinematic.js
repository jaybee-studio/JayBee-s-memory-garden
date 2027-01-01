/* Original cinematic visual direction. Presentation only, existing gift data/payment contract unchanged. */
const KNOT='<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M32 6 58 32 32 58 6 32 32 6ZM19 19H45V45H19V19ZM12 32 32 12 52 32 32 52 12 32Z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><circle cx="32" cy="32" r="3" fill="currentColor"/></svg>';
export function sarCinematicArt(id,stage=0,animate=false){
 const free=id==='sarfree',isOpen=stage>0,final=stage===(free?2:4);
 const letterTitle=free?'Мэндчилгээ':(['Ерөөл','Эрүүл энх','Элбэг дэлбэг','Айл гэр','Ерөөл'][stage]||'Ерөөл');
 const particles=Array.from({length:26},(_,i)=>`<i style="--x:${(7+i*37)%100}%;--y:${(8+i*19)%82}%;--size:${1+(i*7)%4}px;--delay:${-(i*.43)}s;--speed:${7+(i*11)%8}s"></i>`).join('');
 return `<div class="art sar-cine ${free?'sar-pearl':'sar-gold'} sar-step-${stage} ${animate?'sar-live':''} ${isOpen?'sar-open':''} ${final?'sar-final':''}" aria-hidden="true">
  <div class="sar-landscape"></div><div class="sar-vignette"></div><div class="sar-flurries">${particles}</div>
  <div class="sar-cine-frame"><span class="sar-corner sar-corner-tl">${KNOT}</span><span class="sar-corner sar-corner-tr">${KNOT}</span><span class="sar-corner sar-corner-bl">${KNOT}</span><span class="sar-corner sar-corner-br">${KNOT}</span></div>
  <div class="sar-stamp"><span>САР ШИНЭ</span><strong>${free?'Сайхан шинэлээрэй':'Нандин ерөөл'}</strong><span>2027</span></div>
  <div class="sar-envelope-shadow"></div>
  <div class="sar-envelope">
   <div class="sar-env-back"></div>
   <div class="sar-env-flap"></div>
   <div class="sar-letter"><div class="sar-letter-inner"><span class="sar-letter-knot">${KNOT}</span><span>САР ШИНИЙН</span><b>${letterTitle}</b><small>2027</small></div></div>
   <div class="sar-env-face"></div><div class="sar-env-seam"></div>
   <div class="sar-silk sar-silk-x"></div><div class="sar-silk sar-silk-y"></div><div class="sar-silk-tail sar-tail-l"></div><div class="sar-silk-tail sar-tail-r"></div>
   <span class="sar-seal">${KNOT}</span>
  </div>
  <div class="sar-light-dust"></div>
  <span class="sar-caption">${stage===0?'ХАЙРТАЙ ХҮНДЭЭ · СЭТГЭЛИЙН ЗАХИА':final?'САР ШИНЭДЭЭ САЙХАН ШИНЭЛЭЭРЭЙ':free?'ТАНД ДЭВШҮҮЛЭХ МЭНД':'ЕРӨӨЛ · '+stage+' / 3'}</span>
 </div>`;
}
