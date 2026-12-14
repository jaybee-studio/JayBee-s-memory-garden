export async function draftTransaction(mode,token,value){
 const db=await new Promise((yes,no)=>{const req=indexedDB.open('dursamj-qpay',1);req.onupgradeneeded=()=>req.result.createObjectStore('drafts');req.onsuccess=()=>yes(req.result);req.onerror=()=>no(req.error)});
 try{return await new Promise((yes,no)=>{const tx=db.transaction('drafts',mode),s=tx.objectStore('drafts');const r=mode==='readonly'?s.get(token):value===null?s.delete(token):s.put(value,token);tx.oncomplete=()=>yes(r.result);tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}finally{db.close();}
}
export const loadDraft=token=>draftTransaction('readonly',token);
export const saveDraft=(token,v)=>draftTransaction('readwrite',token,v);
export async function qpayCall(api,route,data){
 const r=await fetch(api+'/garden/qpay/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store'});
 const j=await r.json();if(!r.ok||!j.ok)throw Object.assign(Error('Холболт түр тасарлаа. Дахин төлөхгүйгээр төлөвөө шалгана уу.'),{status:r.status});return j;
}
