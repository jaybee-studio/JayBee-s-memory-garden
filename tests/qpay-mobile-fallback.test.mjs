import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../checkout.mjs',import.meta.url),'utf8');
const handler=source.slice(source.indexOf('manualChoice.onclick=async()=>'),source.indexOf('\nif(QPAY_PREVIEW_API){',source.indexOf('manualChoice.onclick=async()=>')));
function fixture({session=true,admission=true,error=404,inFlight=false}={}){
 let cleared=0,rendered=0,statusCalls=0;
 const el=()=>({hidden:false,disabled:false,textContent:'',scrollIntoView(){},classList:{remove(){}}});
 const c={manualChoice:el(),qb:el(),qStartNote:el(),model:{},selected:{},qSession:session?{token:'test'}:null,qAdmissionRejected:admission,qBeginning:inFlight,busy:false,qSeq:0,qChallenge:{hide(){}},qProof:null,sessionDraft:{},receiptEmailStart:{},qChooser:el(),pay:el(),manual:el(),form:el(),submit:el(),planSelect:el(),dialog:el(),status:el(),QPAY_PREVIEW_API:'mock',qpayCall:async(_api,route)=>{assert.equal(route,'status');statusCalls++;if(error)throw {status:error};return {status:'pending'}},renderQ(){rendered++},qPoll(){},history:{replaceState(){}},location:{pathname:'/',search:''},saveDraft:async()=>{cleared++}};
 vm.runInNewContext(handler,c);return {c,stats:()=>({cleared,rendered,statusCalls})};
}
for(const [name,opts,expect] of [
 ['no invoice attempt',{session:false},{session:false,open:true,cleared:0,statusCalls:0}],
 ['admission rejected + confirmed 404',{}, {session:false,open:true,cleared:1,statusCalls:1}],
 ['existing invoice',{error:0},{session:true,open:false,cleared:0,statusCalls:1}],
 ['status network/server failure',{error:500},{session:true,open:false,cleared:0,statusCalls:1}],
 ['unknown invoice state',{admission:false},{session:true,open:false,cleared:0,statusCalls:0}],
 ['begin in flight',{inFlight:true},{session:true,open:false,cleared:0,statusCalls:0}]
]){
 const {c,stats}=fixture(opts);await c.manualChoice.onclick();const result={session:!!c.qSession,open:!!c.manual.open,cleared:stats().cleared,statusCalls:stats().statusCalls};assert.deepEqual(result,expect);console.log('PASS',name);
}
