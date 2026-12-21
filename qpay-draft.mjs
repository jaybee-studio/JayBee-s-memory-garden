export async function draftTransaction(mode,token,value){
 const db=await new Promise((yes,no)=>{const req=indexedDB.open('dursamj-qpay',1);req.onupgradeneeded=()=>req.result.createObjectStore('drafts');req.onsuccess=()=>yes(req.result);req.onerror=()=>no(req.error)});
 try{return await new Promise((yes,no)=>{const tx=db.transaction('drafts',mode),s=tx.objectStore('drafts');const r=mode==='readonly'?s.get(token):value===null?s.delete(token):s.put(value,token);tx.oncomplete=()=>yes(r.result);tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}finally{db.close();}
}
export const loadDraft=token=>draftTransaction('readonly',token);
export const saveDraft=(token,v)=>draftTransaction('readwrite',token,v);
export async function qpayCall(api,route,data){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),['upload','replace'].includes(route)?90000:25000);
 try{
 const r=await fetch(api+'/garden/qpay/'+route,{signal:controller.signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store'});
 const j=await r.json().catch(()=>null);if(!j)throw Error('Серверийн хариу тодорхойгүй. Дахин бүү төл.');if(!r.ok||!j.ok){
  const msg={receipt_email_unavailable:'И-баримтын үйлчилгээ түр боломжгүй тул шинэ QPay нэхэмжлэх үүсгээгүй.',receipt_email_required:'И-баримтын имэйл хаягаа шалгаж, зөвшөөрөл өгнө үү. Шинэ төлбөр үүсгээгүй.',new_sales_paused:'QPay-ээр шинэ захиалга түр авахгүй байна.',capacity_unreserved:'QPay-ийн шинэ нэхэмжлэх түр зогссон. QPay-ээр төлбөр аваагүй. Банкны шилжүүлгийн сонголтыг ашиглаж болно.',capacity_reserved:'Шинэ төлбөр түр зогссон. Хэрэв мөнгө хасагдсан бол дахин бүү төл; захиалгын төлөвөө шалгана уу.',consent_required:'Нөхцөл шинэчлэгдсэн байна. Шинэ төлбөр хийхээс өмнө нөхцөлөө дахин уншина уу.',admission_required:'Аюулгүй байдлын шалгалт шаардлагатай эсвэл шинэ төлбөрийн хүсэлт түр хязгаарлагдсан. Мөнгө шилжүүлэхгүй түр хүлээгээд дахин оролдоно уу.',initial_recovery_pending:'Өмнөх байршуулалт дуусаагүй байна. Дахин бүү төл. Захиалгын кодоор тусламж авна уу.',stale_revision:'Энэ бэлэг өөр газар шинэчлэгдсэн байна. Шинэ хувилбарыг нээгээд дахин сонгоно уу.',replacement_pending:'Өмнөх шинэчлэлт дуусаагүй байна. Анхны төхөөрөмжөөсөө орж яг тэр шинэчлэлтээ үргэлжлүүлнэ үү.',retirement_pending:'Өмнөх хувилбарын цэвэрлэгээ дуусаагүй байна. Түр хүлээгээд дахин оролдоно уу.',order_reconciled:'Энэ нэхэмжлэхийг дахин ашиглахгүй. Төлсөн бол дахин бүү төл; захиалгын мэдээллээ шалгана уу.'};
  throw Object.assign(Error(Object.hasOwn(msg,j.reason)?msg[j.reason]:'Холболт түр тасарлаа. Дахин төлөхгүйгээр төлөвөө шалгана уу.'),{status:r.status,reason:j.reason,dispatch:j.reason==='receipt_email_managed'?j.dispatch:undefined});
 }return j;
 }catch(err){if(err.name==='AbortError'||err instanceof TypeError)throw Error('Холболт тасарлаа. Дахин төлөхгүйгээр төлөвөө шалгана уу.');throw err}
 finally{clearTimeout(timer)}
}
