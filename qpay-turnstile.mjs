// Browser-only, lazy verification for an attempted *new* invoice. The public
// site key is not a secret. Siteverify and caps remain enforced by the Worker.
const URL='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
export function createQpayChallenge(siteKey,api,dom=document,world=window){
 if(!api||typeof siteKey!=='string'||!/^[A-Za-z0-9_-]{10,128}$/.test(siteKey))return null;
 let loading=null,version=0,widget=null,callback=null;
 const box=dom.createElement('div'),holder=dom.createElement('div'),hint=dom.createElement('p'),retry=dom.createElement('button');
 box.hidden=true;box.className='qpayGuardHidden qpayChallenge';box.tabIndex=-1;box.style.margin='12px 0';hint.setAttribute('role','status');
 retry.type='button';retry.className='btn';retry.hidden=true;retry.classList.add('qpayGuardHidden');retry.textContent='Шалгалтыг дахин нээх';
 box.append(hint,holder,retry);
 function load(){
  if(world.turnstile?.render)return Promise.resolve(world.turnstile);
  if(loading)return loading;
  loading=new Promise((resolve,reject)=>{
   const script=dom.createElement('script');script.src=URL;script.async=true;script.referrerPolicy='no-referrer';
   const fail=()=>{clearTimeout(limit);script.remove();reject(Error('challenge_not_loaded'));};
   const limit=setTimeout(fail,10000);
   script.onload=()=>{clearTimeout(limit);if(world.turnstile?.render)resolve(world.turnstile);else fail();};
   script.onerror=fail;dom.head.append(script);
  }).catch(err=>{loading=null;throw err;});
  return loading;
 }
 function remove(){
  version++;
  if(widget!==null){try{world.turnstile?.remove(widget);}catch{}widget=null;}
  holder.replaceChildren();
 }
 function hide(){remove();box.hidden=true;callback=null;}
 async function start(){
  remove();const stamp=version;box.hidden=false;retry.hidden=true;hint.textContent='Төлбөр үүсгэх аюулгүй байдлын шалгалт…';
  const fail=()=>{if(stamp!==version)return;hint.textContent='Аюулгүй байдлын шалгалт дуусаагүй. Дахин нээж оролдоно уу. Шинэ нэхэмжлэх үүсгээгүй.';retry.hidden=false;};
  try{
   const engine=await load();if(stamp!==version)return;
   widget=engine.render(holder,{sitekey:siteKey,action:'qpay_begin',theme:'auto',size:(holder.clientWidth>0&&holder.clientWidth<300?'compact':'flexible'),retry:'never',
    callback:token=>{
     if(stamp!==version||typeof token!=='string'||!token||token.length>2048||!callback)return;
     const next=callback;callback=null;hide();next(token);
    },'expired-callback':()=>{fail();if(stamp===version)hint.textContent='Шалгалтын хугацаа дууслаа. Дахин нээнэ үү.';},'timeout-callback':fail,'error-callback':code=>{fail();if(stamp===version&&/^\d{5,8}$/.test(String(code)))hint.textContent+=' (Шалгалтын код: '+code+')';},
   });
  }catch{fail();}
 }
 retry.onclick=()=>{if(callback)void start();};
 return {show(parent,then){if(!parent?.isConnected)return;const button=parent.querySelector(':scope > button');if(button)parent.insertBefore(box,button);else parent.append(box);callback=then;void start();box.scrollIntoView({block:'nearest'});},hide,focus(){box.scrollIntoView({block:'nearest'});box.focus({preventScroll:true});},get visible(){return !box.hidden;}};
}
