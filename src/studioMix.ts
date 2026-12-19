import type {PCM} from './edition'
export type StudioMode='Naturel'|'Horizon'|'Immersif'
export const studioModes:StudioMode[]=['Naturel','Horizon','Immersif']
const db=(n:number)=>10**(n/20)
function rms(p:PCM){
 let sum=0,count=0
 // Gate silent blocks; the level of a landscape must not be based on unrelated silence.
 const step=Math.max(1,Math.round(p.rate*.1))
 for(let i=0;i<p.frames;i+=step){let energy=0,n=0;for(const ch of p.channels)for(let j=i;j<Math.min(p.frames,i+step);j++){const x=ch[j];if(!Number.isFinite(x))throw Error('Signal invalide');energy+=x*x;n++}
  if(n&&energy/n>1e-8){sum+=energy;count+=n}}
 return Math.sqrt(sum/Math.max(1,count))
}
export function balanceStems(piano:PCM,resonance:PCM,air:PCM,mode:StudioMode):PCM {
 const frames=piano.frames,rate=piano.rate
 for(const stem of [resonance,air])if(stem.frames!==frames||stem.rate!==rate)throw Error('Pistes non synchronisées')
 const l=new Float32Array(frames),r=new Float32Array(frames)
 const base=rms(piano),rh=rms(resonance),at=rms(air)
 if(!base)throw Error('Le piano est silencieux.')
 const ambientGain=mode==='Naturel'||!at?0:Math.min(1.7,base*db(mode==='Immersif'?-12:-16)/at)
 const resonanceGain=mode==='Naturel'||!rh?0:Math.min(1.35,base*db(mode==='Immersif'?-16:-20)/rh)
 const step=Math.max(1,Math.round(rate*.025))
 let duck=1,peak=0
 const [pl,pr=pl]=piano.channels,[al,ar=al]=air.channels,[rl,rr=rl]=resonance.channels
 for(let from=0;from<frames;from+=step){
  const end=Math.min(frames,from+step);let e=0
  for(let i=from;i<end;i++)e+=(pl[i]**2+pr[i]**2)*.5
  const loud=Math.sqrt(e/(end-from))/Math.max(.00001,base)
  const target=1/(1+.38*Math.max(0,loud-1))
  const next=duck+(target-duck)*(target<duck?.65:.12)
  for(let i=from;i<end;i++){
   const k=duck+(next-duck)*(i-from)/(end-from)
   l[i]=pl[i]+k*(al[i]*ambientGain+rl[i]*resonanceGain)
   r[i]=pr[i]+k*(ar[i]*ambientGain+rr[i]*resonanceGain)
   peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]))
  }
  duck=next
 }
 // No clipping at the sum, no independent channel normalization.
 if(peak>.88){const gain=.88/peak;for(let i=0;i<frames;i++){l[i]*=gain;r[i]*=gain}peak=.88}
 return {channels:[l,r],rate,frames,peak}
}

// Deterministic common audition window: compare identical musical moments.
export function previewWindow(duration:number,notes:readonly {t:number;v:number}[],seconds=15){
 const total=duration/1000+3.8
 if(total<=seconds)return {start:0,seconds:total}
 let best=0,bestScore=-1
 // Prefer a representative passage rich in playing, without selecting separate
 // points for each mastering variation.
 for(let start=0;start<=Math.max(0,duration/1000-seconds);start+=3){
  let score=0
  for(const n of notes)if(n.t/1000>=start&&n.t/1000<start+seconds)score+=.6+n.v/127*.4
  if(score>bestScore){bestScore=score;best=start}
 }
 return {start:Math.min(best,total-seconds),seconds}
}
