import {seal} from './gift-crypto.mjs';
import {normalize,unsealStory} from './story-crypto.mjs';
import {saveDraft} from './qpay-draft.mjs?v=timeout2';
import {QPAY_CONSENT_VERSION} from './qpay-terms.mjs';
import {prepareOrder} from './story-checkout.mjs?v=retry2';

export async function prepareAlbum(state,save=saveDraft){
 const album=normalize(state);
 if(!album.blocks.some(b=>b.type==='photo'))throw Error('Өөрийн зургийг оруулна уу.');
 const order=await prepareOrder(album);
 const stripped={...album,blocks:album.blocks.map(b=>b.type==='photo'?{...b,src:'data:image/jpeg;base64,AA=='}:b)};
 const {bytes}=await seal({tier:3,album:stripped},order.key);
 if(bytes.size>90000)throw Error('Цомгийн бичвэр хэт урт байна.');
 const data=new Uint8Array(await bytes.arrayBuffer());
 let raw='';
 for(let i=0;i<data.length;i+=16384)raw+=String.fromCharCode(...data.subarray(i,i+16384));
 const draft={tier:3,cipher:order.cipher,recovery:btoa(raw),consentVersion:QPAY_CONSENT_VERSION};
 await save(order.token,draft);
 return '/#qpay='+order.token+'.'+order.share+'.'+order.key;
}
export async function albumMetadata(bytes,key){
 const album=await unsealStory(bytes,key);
 return {tier:3,album,memories:album.blocks.filter(b=>b.type==='photo')};
}
export async function restoreAlbum(album,photos,key){
 let index=0;
 const blocks=album.blocks.map(b=>b.type==='photo'?{...b,src:photos[index++]}:b);
 if(index!==photos.length)throw Error('Зургийн тоо зөрүүтэй.');
 return seal({tier:3,album:normalize({...album,blocks})},key);
}
