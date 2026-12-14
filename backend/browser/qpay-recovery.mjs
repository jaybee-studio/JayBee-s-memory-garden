import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,readFileSync} from 'node:fs';
import {extname,join,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {qpayPreview} from '../qpay-preview.mjs';
import {unseal} from '../../gift-crypto.mjs';
const {chromium,devices}=createRequire(import.meta.url)('playwright');
const db=new DatabaseSync(':memory:');
db.exec(readFileSync('./backend/qpay-preview.sql','utf8'));db.exec(readFileSync('./backend/qpay-ebarimt.sql','utf8'));
const d1={prepare(sql){const stmt=db.prepare(sql);return {bind(...a){return {async first(){return stmt.get(...a)||null},async run(){return {meta:stmt.run(...a)}},async all(){return {results:stmt.all(...a)}}}}}}};
const objects=new Map(), invoices=new Map();let begins=0,tg=0,failNext=false,attempts=0,clock=Date.now;
const simulate={create(code,amount){begins++;const invoiceId='localmock-'+begins,record={invoiceId,amount,status:'OPEN',expiresAt:new Date(Date.now()+86400000).toISOString(),urls:[{name:'Mock bank',link:'bankmock://invoice/'+invoiceId}]};invoices.set(invoiceId,record);return record;},check:id=>invoices.get(id)};
let challengeEnabled=false,widgetLoads=0;
const admitted=new Set();
let receipts=0; const worker=qpayPreview({allowLegacyCheckoutWithoutReceiptEmail:true,receiptTransport:async()=>{receipts++;return {http:201,body:{status:'ISSUED',amount:39900,ddtd:'1'.repeat(33),lottery:'QA 12345678',qrData:'12345678901234567890'}}},now:()=>clock(),admit:async(_e,_req,b,hash)=>{
 if(!challengeEnabled||admitted.has(hash))return true;
 if(b.challenge!=='synthetic-turnstile-proof')return false;
 admitted.add(hash);return true;
},getProvider:()=>simulate,telegram:async()=>{tg++}});
// Host only this isolated local fixture. All non-local browser requests are blocked below.
const srv=createServer(async(req,res)=>{try{
 const u=new URL(req.url,origin);
 if(u.pathname.startsWith('/garden/qpay/')){
  const chunks=[];for await(const x of req)chunks.push(x);
  const b=Buffer.concat(chunks);
  const out=await worker.fetch(new Request(u,{method:req.method,headers:{Origin:origin,'Content-Type':req.headers['content-type']||'application/json'},...(b.length&&{body:b})}),env);
  res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));return;
 }
 if(u.pathname==='/qpay-config.mjs'){res.writeHead(200,{'content-type':'text/javascript','Cache-Control':'no-store'});res.end('export const QPAY_PREVIEW_API = '+JSON.stringify(origin)+'; export const QPAY_TURNSTILE_SITE_KEY='+JSON.stringify(challengeEnabled?'mock-site-key123':'')+';');return;}
 const target=resolve(join(process.cwd(),u.pathname==='/'?'index.html':'.'+u.pathname));if(!target.startsWith(process.cwd()+'/')){res.writeHead(403).end();return;}
 readFile(target,(e,data)=>{if(e){res.writeHead(404).end();return}res.writeHead(200,{'content-type':({'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json'})[extname(target)]||'application/octet-stream'}).end(data)});
}catch{res.writeHead(500).end()}});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+srv.address().port;
const env={QPAY_PREVIEW:'enabled',QPAY_NEW_SALES:'enabled',QPAY_EBARIMT_ENABLED:'enabled',VERIFY_API_KEY:'mock-test-only',QPAY_CAPACITY_BYTES:'96000000',QPAY_ORIGIN:origin,GARDEN_DB:d1,QPAY_GIFTS:{async put(k,v){attempts++;if(failNext){failNext=false;throw Error('mock transient error')};objects.set(k,v);},async get(k){return objects.has(k)?{body:objects.get(k)}:null},async delete(k){objects.delete(k);}}};
let browser;try{
 browser=await chromium.launch({...(process.env.CHROMIUM_EXECUTABLE&&{executablePath:process.env.CHROMIUM_EXECUTABLE}),args:['--no-sandbox']});
 async function context(mobile){
  const c=await browser.newContext(mobile?devices['Pixel 7']:{});
  await c.route('**/*',r=>{
   if(r.request().url()==='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'){
    widgetLoads++;return r.fulfill({contentType:'text/javascript',body:`window.turnstile={render(el,p){if(p.action!=='qpay_begin')throw Error('action');const b=document.createElement('button');b.type='button';b.textContent='Complete mock challenge';b.onclick=()=>p.callback('synthetic-turnstile-proof');el.append(b);return 'mock';},remove(){}};`});
   }
   return r.request().url().startsWith(origin+'/')?r.continue():r.abort();
  });return c;
 }
 const sender=await context(true), receiver=await context(true), p=await sender.newPage();let lastUrl='';
 async function start(tier,photos,plan){
  await p.goto('about:blank');await p.goto(origin+'/');await p.waitForFunction(()=>typeof window.openMemoryOrder==='function');
  const data=await p.evaluate(({tier,photos})=>{
   const c=document.createElement('canvas');c.width=640;c.height=480;const ctx=c.getContext('2d');ctx.fillStyle='#517794';ctx.fillRect(0,0,640,480);ctx.fillStyle='white';ctx.fillRect(0,0,210,240);
   const photo=c.toDataURL('image/jpeg',.88);const names='Туршилтын цэцэрлэг '+photos;const m={tier,names,letter:'Хүлээн авагчид зориулсан жишээ захидал',since:'2026-01-01',memories:Array.from({length:photos},(_,i)=>({imageUrl:photo,title:'Жишээ зураг '+(i+1),date:'2026-01-01',story:'QA'}))};
   window.openMemoryOrder(['Нандин дурсамж','Хайрын музей','Мөнхийн цэцэрлэг'][tier],['39 900₮','79 900₮','149 900₮'][tier],'QA',m);return names;
  },{tier,photos});
  if(plan)await p.getByRole('combobox',{name:'Бэлгийн холбоосын хугацаа'}).selectOption(plan);
  await p.locator('[data-qpay-consent]').check();
  await p.getByLabel('Имэйл', {exact:true}).fill('buyer@example.invalid');await p.getByLabel('Имэйлээ дахин шалгаж бичнэ үү').fill('buyer@example.invalid');await p.getByLabel(/Зөвхөн энэ худалдан авалтын И-баримтыг/).check();
  await p.getByRole('button',{name:'QPay-ээр төлөх'}).click();
  await p.getByText('QPay төлбөр хүлээгдэж байна.').waitFor({timeout:15000});
  lastUrl=p.url();assert.match(lastUrl,/#qpay=/);return data;
 }
 function pay(){const i=[...invoices.values()].at(-1);i.status='PAID';i.paidAt=new Date().toISOString();}
 const names=await start(0,20);const saved=lastUrl;assert.equal(objects.size,0);assert.equal(begins,1);assert.equal(await p.getByRole('button',{name:'И-баримт авах'}).count(),0);
 await p.goto('about:blank');pay();failNext=true;await p.goto(saved);
 await p.getByText(/Дахин төлөхгүйгээр төлөвөө шалгана/).waitFor({timeout:12000});
 await p.getByRole('link',{name:'Бэлгээ нээх',exact:true}).waitFor({timeout:18000});
 const gift=await p.getByRole('link',{name:'Бэлгээ нээх',exact:true}).getAttribute('href');
 assert.deepEqual([begins,tg,objects.size,attempts],[1,1,1,2]);
 const m=await unseal([...objects.values()][0].buffer,gift.split('.').at(-1));assert.equal(m.memories.length,20);assert.equal(m.names,names);
 const r=await receiver.newPage();await r.goto(gift);await r.locator('#giftAccess form button').click();await r.getByText(names+' · Цэцэрлэг бэлэн').waitFor();assert(await r.getByRole('button',{name:/3D цэцэрлэгээр аялах/}).isVisible());
 assert.equal(await r.getByRole('button',{name:'И-баримт авах'}).count(),0);
 await p.getByRole('button',{name:'И-баримт авах'}).click();
 await p.getByRole('img',{name:'И-баримтын QR код'}).waitFor();
 await p.getByText('Сугалааны дугаар: QA 12345678').waitFor();
 assert.equal(await p.locator('canvas[aria-label="И-баримтын QR код"]').evaluate(cv=>cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data.some((v,i)=>i%4!==3&&v===0)),true);
 assert.equal(receipts,1);
 await p.reload();await p.getByRole('button',{name:'И-баримт авах'}).click();
 await p.getByText(/Баримт өмнө үүссэн/).waitFor();
 assert.equal(await p.getByRole('img',{name:'И-баримтын QR код'}).count(),0);assert.equal(receipts,1);
 console.log('PASS real mobile buyer entry with mock eBarimt: paid owner sees local QR just once, reload shows only reference; recipient has no receipt access.');
 console.log('PASS 20-photo mobile checkout: no unpaid upload; tab close + transient storage failure; same paid invoice recovered and fresh mobile context opens gift. Provider/Telegram mocked.');
 for(const [tier,num] of [[1,50],[2,100]]){
  const names=await start(tier,num);pay();await p.getByRole('link',{name:'Бэлгээ нээх',exact:true}).waitFor({timeout:18000});
  const g=await p.getByRole('link',{name:'Бэлгээ нээх',exact:true}).getAttribute('href');await r.goto('about:blank');await r.goto(g);await r.locator('#giftAccess form button').click();await r.getByText(names+' · Цэцэрлэг бэлэн').waitFor();
  const mm=await unseal([...objects.values()].at(-1).buffer,g.split('.').at(-1));assert.equal(mm.memories.length,num);assert.equal(mm.tier,tier);
  console.log('PASS '+num+' synthetic photos stored and unlocked in separate browser profile (tier '+tier+').');
 }
 const namesLost=await start(0,1);pay();
 const jpeg=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=400;const ctx=c.getContext('2d');ctx.fillStyle='#a37d56';ctx.fillRect(0,0,400,400);return c.toDataURL('image/jpeg').split(',')[1];});
 const lost=await context(true), l=await lost.newPage();await p.goto('about:blank');await l.goto(lastUrl);
 const chooser=l.locator('#mgPayment form input[type=file]:visible');
 await chooser.waitFor({timeout:12000});
 await chooser.setInputFiles({name:'qa-image.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')});
 await l.getByRole('button',{name:'Бэлгээ үргэлжлүүлж үүсгэх'}).click();
 await l.getByRole('link',{name:'Бэлгээ нээх',exact:true}).waitFor({timeout:18000});
 const restoredGift=await l.getByRole('link',{name:'Бэлгээ нээх',exact:true}).getAttribute('href');
 const rr=await receiver.newPage();await rr.goto(restoredGift);await rr.locator('#giftAccess form button').click();await rr.getByText(namesLost+' · Цэцэрлэг бэлэн').waitFor();
 const recovered=await unseal([...objects.values()].at(-1).buffer,restoredGift.split('.').at(-1));assert.equal(recovered.letter,'Хүлээн авагчид зориулсан жишээ захидал');
 assert.deepEqual([begins,tg,objects.size],[4,4,4]);
 console.log('PASS lost browser draft: new mobile profile reselects photos, preserves letter, same invoice, unlocks in recipient profile.');
 await start(0,1);const record=[...invoices.values()].at(-1), expireAt=Date.parse(record.expiresAt);clock=()=>expireAt+2000;
 await p.getByRole('button',{name:'Төлөв шалгах',exact:true}).last().click();
 await p.getByText(/Нэхэмжлэхийн хугацаа дууссан/).waitFor({timeout:12000});
 assert.equal(await p.getByRole('link',{name:'Mock bank'}).count(),0);
 record.status='PAID';record.paidAt=new Date(expireAt-1000).toISOString();
 await p.getByRole('button',{name:'Төлөв шалгах',exact:true}).last().click();
 await p.getByRole('link',{name:'Бэлгээ нээх',exact:true}).waitFor({timeout:18000});
 assert.deepEqual([begins,tg,objects.size],[5,5,5]);
 console.log('PASS late payment: no QR after expiry, draft survives, timely bank settlement recognized without recharging.');
 clock=Date.now;
 const forever=await start(2,2,'lifetime');assert.equal([...invoices.values()].at(-1).amount,174900);pay();
 const link=p.getByRole('link',{name:'Бэлгээ нээх',exact:true});await link.waitFor({timeout:18000});
 const firstLink=await link.getAttribute('href');const old=[...objects.keys()].at(-1);
 const viewer=await receiver.newPage();await viewer.goto(firstLink);await viewer.locator('#giftAccess form button').click();
 await viewer.getByText(forever+' · Цэцэрлэг бэлэн').waitFor();assert(await viewer.getByRole('button',{name:'Шифрлэсэн файл татах'}).isVisible());assert.equal(await viewer.getByRole('button',{name:'Зургаа солих'}).count(),0);
 const upload=p.locator('#mgPayment form input[type=file]:visible');await upload.setInputFiles({name:'replacement.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')});await p.locator('#mgPayment form input[type=checkbox]:visible').check();
 await p.getByRole('button',{name:'Зургаа солих',exact:true}).click();await p.getByText('Зургууд шинэчлэгдлээ. Бэлгийн линк хэвээрээ.').waitFor({timeout:18000});
 assert.equal(await link.getAttribute('href'),firstLink);assert.equal(objects.has(old),false);assert.deepEqual([begins,tg,objects.size],[6,6,6]);
 const revised=await unseal([...objects.values()].at(-1).buffer,firstLink.split('.').at(-1));assert.equal(revised.memories.length,1);assert.equal(revised.names,forever);assert.equal(revised.letter,'Хүлээн авагчид зориулсан жишээ захидал');
 await viewer.reload();await viewer.locator('#giftAccess form button').click();await viewer.getByText(forever+' · Цэцэрлэг бэлэн').waitFor();
 console.log('PASS premium lifetime 174900: owner-only photo replacement updates same recipient link, preserves metadata and retires exactly prior synthetic object; encrypted backup offered.');
 assert.equal(widgetLoads,0,'off makes no calls to Turnstile');
 const existingOwner=lastUrl;challengeEnabled=true;
 const reopening=await (await context(true)).newPage();await reopening.goto(existingOwner);
 await reopening.getByRole('link',{name:'Бэлгээ нээх',exact:true}).waitFor({timeout:12000});
 assert.equal(widgetLoads,0,'already paid recovery does not load a widget even when configured');
 const expected=begins;
 const checkout=start(2,1,'days7');
 await p.getByRole('button',{name:'Complete mock challenge'}).waitFor({timeout:16000});
 assert.equal(begins,expected,'no invoice is created by bypassing the configured widget');
 assert.equal(widgetLoads,1);
 await p.getByRole('button',{name:'Complete mock challenge'}).click();
 await checkout;assert.equal(begins,expected+1);assert.equal([...invoices.values()].at(-1).amount,134910);
 pay();await p.getByRole('link',{name:'Бэлгээ нээх',exact:true}).waitFor({timeout:12000});
 assert.equal(widgetLoads,1,'QR and paid states never bootstrap another widget');
 console.log('PASS optional Turnstile: zero off/recovery requests; server refuses until the buyer completes the mock widget; one invoice afterwards.');


}finally{await browser?.close();srv.close();}
