// Original eight-bar music-box loop. The record is its play/pause control.
let ctx,timer,next,step=0
const chords=[[50,57,66,69],[47,54,62,66],[43,50,59,66],[45,52,61,64],[50,57,64,66],[42,49,57,62],[43,50,59,62],[45,52,59,61]]
const tune=[78,81,85,86,85,81,78,76,74,78,81,83,81,78,76,73,74,76,78,81,85,83,81,78,79,83,86,85,81,76,73,76]
function note(n,t,v,d){
 const o=ctx.createOscillator(),g=ctx.createGain()
 o.frequency.value=440*2**((n-69)/12)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.024)
 g.gain.exponentialRampToValueAtTime(.0001,t+d)
 o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+d+.02)
}
function schedule(){
 while(next<ctx.currentTime+.4){
  const chord=chords[Math.floor(step/8)%8]
  note(chord[[0,1,2,3,1,2,3,2][step%8]],next,.043,1.9)
  if(!(step%2)){const n=tune[(step/2)%32];note(n,next,.065,2.3);note(n+12,next,.011,.85)}
  step++;next+=.36
 }
}
export function silence(){
 clearInterval(timer);timer=null
 if(ctx){ctx.close().catch(()=>{});ctx=null}
 step=0
}
export async function toggle(){
 if(!ctx){ctx=new AudioContext();next=ctx.currentTime+.04}
 if(timer){clearInterval(timer);timer=null;await ctx.suspend();return false}
 const active=ctx
 await active.resume()
 if(active!==ctx)return false
 schedule();timer=setInterval(schedule,160);return true
}
