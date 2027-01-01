/* Original, lightweight SVG art. No external assets, tracking or new payment path. */
export const sarProducts=Object.freeze({
 sar:{title:'Сар шинийн ерөөл',tag:'ЦАГААН САР · ИНТЕРАКТИВ',price:2500,description:'Цэнхэр хадгаа дэлгээд, гурван сайхан ерөөлөө хайртай дотны хүмүүстээ хүргээрэй.',labels:['Эрүүл энхийн ерөөл','Элбэг дэлбэгийн ерөөл','Айл гэрийн ерөөл'],sample:['Эрүүл энх, урт удаан наслаарай.','Идээ ундаа элбэг, ажил үйлс өөдрөг байг.','Өрх гэр тань инээд баяслаар дүүрэн байг.'],to:'Хүндэт аав, ээждээ',from:'Хайртай үрсээс нь',letter:'Сар шинэдээ сайхан шинэлээрэй! Буян заяа тэгширч, элгээрээ энх амгалан, төрлөөрөө түвшин амгалан байх болтугай.'},
 sarfree:{title:'Сар шинийн мэндчилгээ',tag:'ЦАГААН САР · ҮНЭГҮЙ',price:0,description:'Хадагтай мэндчилгээгээ нэр, сэтгэлийн үгтэйгээр үнэ төлбөргүй хуваалцаарай.',labels:[],sample:[],to:'Эрхэм хүндэт танд',from:'Манай гэр бүлээс',letter:'Сар шинэдээ сайхан шинэлээрэй! Элгээрээ энх амгалан, төрлөөрөө түвшин амгалан байх болтугай.'}
});
export const SAR_IDS=Object.keys(sarProducts);
export function sarArt(id,stage,animate,uid){
 const k=s=>uid+'-sar-'+s, u=s=>'url(#'+k(s)+')', free=id==='sarfree';
 const sky=free?'#154b51':'#3d223c', ground=free?'#245953':'#6e4c4b', gold='#f1cd8d';
 const diamonds=Array.from({length:8},(_,i)=>`<path d="M${24+i*42} 11l9 9-9 9-9-9zM${24+i*42} 299l9 9-9 9-9-9z" fill="none" stroke="${gold}" opacity=".58"/>`).join('');
 const clouds=[[-13,95,.85],[245,104,1.0],[46,44,.58],[288,43,.55]].map(([x,y,s])=>`<g transform="translate(${x} ${y}) scale(${s})" stroke="${gold}" stroke-width="1.4" opacity=".42" fill="none"><path d="M0 8h45q16-1 16-11t-9-10q-11 0-12 8q-2-15-14-15q-12 0-13 12q-9-6-14 1"/><path d="M12 14h51q9 0 9-6"/></g>`).join('');
 const sparkle=Array.from({length:18},(_,i)=>`<path class="${animate?'spark':''}" d="M${20+(i*43)%300} ${36+(i*29)%105} l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="${gold}" opacity="${.3+(i%4)*.18}"/>`).join('');
 const light=(stage>0?1:.36), cloth=stage>0?'M38 223 Q104 183 170 219T302 222L298 265Q232 223 170 258T42 266Z':'M114 231 Q170 211 226 230 L221 253 Q170 230 119 254Z';
 const ger=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><ellipse cy="37" rx="54" ry="9" fill="#222841" opacity=".3"/><rect x="-45" y="0" width="90" height="31" rx="12" fill="#e6dec5" stroke="#af9879"/><path d="M-49 4 Q-37-25 0-26Q37-25 49 4z" fill="#fff6db" stroke="#bfaa87"/><path d="M-43 1Q-16 -17 0 -23Q16 -17 43 1" stroke="#ba9f75" fill="none" stroke-width="1.3"/><path d="M-42 16h84M-41 21h82" stroke="#b39c76" stroke-width="1.2"/><rect x="-9" y="10" width="18" height="23" rx="2" fill="#a65f39" stroke="#e3bd7e"/><path d="M-6 13h12v17H-6zM0 13v17" stroke="#6b3f30" fill="none"/><ellipse cy="-25" rx="13" ry="3" fill="#6d7465"/><path d="M4-25V-35h5v10" fill="#7e6350"/></g>`;
 const bowl=(x,s)=>`<g transform="translate(${x} 275) scale(${s})"><ellipse cy="5" rx="30" ry="8" fill="#242333" opacity=".4"/><path d="M-26-8 Q-22 14 0 14T26-8Z" fill="${u('brass')}" stroke="#8e6335"/><ellipse cy="-8" rx="26" ry="8" fill="#fceac0" stroke="#d3a65e"/><ellipse cy="-10" rx="22" ry="5" fill="#fff8df"/><path d="M-16 7Q-9 1 0 7Q9 1 16 7" stroke="#8e6839" fill="none"/><path class="${animate&&stage>1?'steam':''}" d="M-8-20q-11-9 0-18t0-16M4-19q12-9 2-19t1-13" stroke="#fff3dc" stroke-width="2" opacity="${stage>1?.8:.15}" fill="none" stroke-linecap="round"/></g>`;
 const ul=(n)=>Array.from({length:n},(_,i)=>`<g transform="translate(170 ${247-i*10})"><rect x="${-45+i*5}" y="-8" width="${90-i*10}" height="10" rx="4" fill="${i%2?'#cf9356':'#ecbc76'}" stroke="#a2673d"/><path d="M${-38+i*5} -4h${76-i*10}" stroke="#f9dcac" stroke-width="1" stroke-dasharray="5 3"/></g>`).join('');
 return `<defs><linearGradient id="${k('sky')}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset=".67" stop-color="${free?'#618b73':'#ac7562'}"/><stop offset="1" stop-color="#e4bc87"/></linearGradient><radialGradient id="${k('dawn')}"><stop stop-color="#ffedc2" stop-opacity=".9"/><stop offset="1" stop-color="#ffce83" stop-opacity="0"/></radialGradient><linearGradient id="${k('brass')}" x2="0" y2="1"><stop stop-color="#ffecba"/><stop offset=".46" stop-color="#cf994b"/><stop offset="1" stop-color="#94602d"/></linearGradient><linearGradient id="${k('silk')}" x2="0" y2="1"><stop stop-color="#b8e7ff"/><stop offset=".35" stop-color="#4c9acb"/><stop offset="1" stop-color="#15478b"/></linearGradient><filter id="${k('shadow')}"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-opacity=".35"/></filter></defs>
 <rect width="340" height="320" fill="${u('sky')}"/>
 <circle cx="170" cy="86" r="80" fill="${u('dawn')}" opacity="${light}"/><circle cx="170" cy="86" r="32" fill="#ffe7a6"/>
 ${clouds}${sparkle}
 <path d="M0 146 52 75 99 132 142 93 206 161 272 89 340 154V320H0Z" fill="#7d8988"/>
 <path d="m22 116 30-41 27 33-27-12-13 11m204 10 29-28 28 31-28-11-16 7M129 108l13-15 22 25-22-9z" fill="#f9ebcc"/>
 <path d="M0 184Q80 120 161 172T340 149V320H0Z" fill="${ground}"/>
 <path d="M0 225Q68 179 164 225T340 188V320H0Z" fill="#e7d3ad"/>
 <path d="M0 233Q91 200 164 232T340 220V320H0Z" fill="#c6b795"/>
 ${ger(170,170,1.12)}${ger(63,188,.61)}${ger(282,193,.63)}
 <g class="${animate&&stage>0?'reveal':''}" filter="${u('shadow')}"><path d="${cloth}" fill="${u('silk')}" stroke="#b7daec" stroke-width="1.4"/><path d="${stage>0?'M48 233Q104 197 170 232T292 231':'M122 237Q170 221 218 237'}" fill="none" stroke="#e0f0ff" stroke-width="1" opacity=".75"/><path d="${stage>0?'M49 253Q104 218 170 248T290 254':'M123 244Q170 230 218 244'}" stroke="#e4d0a0" stroke-width="2" opacity=".7" fill="none"/></g>
 ${stage>1||free?bowl(91,.72)+bowl(249,.72):''}
 ${stage>=2||free?`<g class="${animate?'reveal':''}" filter="${u('shadow')}"><path d="M116 249h108l-10 12h-88z" fill="${u('brass')}"/>${ul(stage>=3||free?5:3)}<ellipse cx="170" cy="${stage>=3||free?198:218}" rx="18" ry="8" fill="#fff6da"/></g>`:''}
 <path d="M10 7H330V313H10Z M16 34V286 M324 34V286" stroke="${gold}" stroke-width="1.5" fill="none" opacity=".8"/>${diamonds}
 ${stage>=3||free?`<g class="${animate?'glow':''}" fill="#fff1c4" opacity=".8"><circle cx="144" cy="69" r="2.5"/><circle cx="196" cy="75" r="2"/><circle cx="170" cy="40" r="3"/></g>`:''}`;
}
