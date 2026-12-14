// Stitch only with a private copy of the active legacy runtime.
export function composeQpayWorker(legacy, qpay) {
 if(!legacy||typeof legacy.fetch!=='function'||!qpay||typeof qpay.fetch!=='function')throw Error('Invalid runtime');
 const paths=new Set(['/garden/qpay/begin','/garden/qpay/status','/garden/qpay/upload','/garden/qpay/replace','/garden/qpay/gift','/garden/qpay/receipt']);
 return {...legacy,
  fetch(req, env, ctx) {
   if(paths.has(new URL(req.url).pathname))return qpay.fetch(req,env,ctx);
   return legacy.fetch(req,env,ctx);
  },
  scheduled(event, env, ctx) {
   const legacyWork=legacy.scheduled?.(event,env,ctx);
   if(env.QPAY_PREVIEW==='enabled')ctx.waitUntil(Promise.resolve().then(()=>qpay.scheduled(env)).catch(()=>console.error('QPay scheduled settlement did not complete')));
   return legacyWork;
  }
 };
}
