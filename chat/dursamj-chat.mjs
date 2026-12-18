import { reply, intent, MENU, MESSENGER } from "./answers.mjs";
const el=(tag,txt)=>{const node=document.createElement(tag);if(txt)node.textContent=txt;return node};
const css=el("style",`
:host{font:15px/1.45 system-ui,sans-serif;color:#f8ead2}
button,input{font:inherit}button{cursor:pointer}
button:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid #f5d790;outline-offset:3px}
.launch{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:calc(18px + env(safe-area-inset-bottom));z-index:80;border:1px solid #ebce8c;border-radius:999px;padding:11px 16px;background:#233a31;color:#fbebcf;box-shadow:0 8px 30px #0005;min-height:44px}
dialog{box-sizing:border-box;border:1px solid #ac9767;border-radius:20px;background:#182b24;color:#f8ead2;width:min(380px,calc(100% - 24px));height:min(570px,calc(100dvh - 26px));max-height:calc(100dvh - 26px);margin:auto max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) auto;padding:0;box-shadow:0 16px 60px #0007}
dialog[open]{display:grid;grid-template-rows:auto 1fr auto auto}dialog::backdrop{background:#08151066}
header,form,nav{padding:12px 14px}header{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #a58b5666}header b{font:20px Georgia,serif}header small{display:block;color:#e0cfae}
.log{overflow:auto;overscroll-behavior:contain;padding:12px;display:flex;flex-direction:column;gap:10px}
p{margin:0;padding:8px 11px;border-radius:12px;background:#2d453a;white-space:pre-wrap;overflow-wrap:anywhere;max-width:91%;align-self:flex-start}
p.me{background:#ebd19f;color:#1d2d25;align-self:flex-end}a{color:#ffe0a2}
nav{display:flex;gap:6px;flex-wrap:wrap;padding-block:6px}button{min-height:38px;color:#ffe8bc;background:#26382d;border:1px solid #a38f64;border-radius:9px;padding:4px 9px}
form{display:flex;gap:7px;padding-top:7px;border-top:1px solid #a58b5666}input{box-sizing:border-box;min-width:0;flex:1;background:#10221b;color:#fff1d5;border:1px solid #aa9469;border-radius:9px;padding:8px;font-size:16px}input::placeholder{color:#d2c5ad}
@media(max-width:480px){dialog{margin:auto auto max(10px,env(safe-area-inset-bottom));width:calc(100% - 20px)}}
`);
const mount=el("div");const root=mount.attachShadow({mode:"open"});
const launch=el("button","✦ Тусламж");launch.type="button";launch.className="launch";launch.setAttribute("aria-haspopup","dialog");
const box=el("dialog");box.setAttribute("aria-label","Дурсамжийн цэцэрлэгийн туслах");
const head=el("header"), title=el("div"), close=el("button","Хаах");close.type="button";close.autofocus=true;
title.append(el("b","Дурсамжийн туслах"),el("small","Багц, үнэ, захиалгын мэдээлэл"));head.append(title,close);
const log=el("section");log.className="log";log.setAttribute("role","log");log.setAttribute("aria-live","polite");
const nav=el("nav");nav.setAttribute("aria-label","Түгээмэл асуултууд");
const form=el("form"), field=el("input"), send=el("button","Илгээх");field.setAttribute("aria-label","Асуултаа бичих");field.placeholder="Асуултаа бичээрэй";field.maxLength=300;field.autocomplete="off";form.append(field,send);
function line(txt,own=false){
  const p=el("p");if(own){p.className="me";p.textContent=txt;}
  else for(const part of txt.split(/(https:\/\/[^\s]+)/g)){
    if(part.startsWith("https://")){
      const a=el("a",part.startsWith(MESSENGER)?"Messenger нээх":part.includes("#packages")?"Багц, жишээ үзэх":part.includes("#buyer-help")?"Захиалгын тусламж":"Цомгийн жишээ");
      a.href=part;a.target="_blank";a.rel="noopener noreferrer";p.append(a);
    }else p.append(document.createTextNode(part));
  }
  log.append(p);while(log.childElementCount>30)log.firstElementChild.remove();log.scrollTop=log.scrollHeight;
}
function ask(t,label=t){line(label,true);line(intent(t)==="human"?"Messenger нээгээд «Ажилтантай ярих» гэж бичээрэй. Энэ сайтаас таны чат, зураг, мэдээллийг Messenger рүү автоматаар дамжуулахгүй. "+MESSENGER:reply(t));}
for(const m of MENU){const b=el("button",m.title);b.type="button";b.addEventListener("click",()=>ask(m.payload,m.title));nav.append(b)}
form.addEventListener("submit",e=>{e.preventDefault();const t=field.value.trim();if(!t)return;field.value="";ask(t)});
launch.addEventListener("click",()=>{if(!box.open)box.showModal();log.scrollTop=log.scrollHeight;});
close.addEventListener("click",()=>box.close());box.addEventListener("close",()=>launch.focus());
box.append(head,log,nav,form);root.append(css,launch,box);
if(document.body&&!document.querySelector("[data-dursamj-chat]")){
  mount.dataset.dursamjChat="";document.body.append(mount);line(reply("GET_STARTED"));
}
