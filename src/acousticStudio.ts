import type {PCM} from './edition.ts';
import type {Event} from './score.ts';
import {inspectAudio} from './quality.ts';
const mono=(p:PCM,i:number)=>((p.channels[0][i]??0)+(p.channels[1]?.[i]??p.channels[0][i]??0))*.5;
const cap=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
export function setReplayOffset(p:PCM,events:Event[]){
 const on=events.find(e=>e.kind==='on'),nominal=p.replayOffsetMs??200;
 if(!on)return {...p,replayOffsetMs:nominal};
 // Find the first real attack near the scheduled MIDI event. Use a short RMS
 // envelope, not the sign of a periodic waveform. Fall back to measured pre-roll.
 const expected=(nominal+on.t)*p.rate/1000,hop=Math.max(1,Math.round(p.rate*.005));
 const start=Math.max(0,Math.floor(expected-p.rate*.12)),end=Math.min(p.frames,Math.ceil(expected+p.rate*.23));
 const blocks:{i:number;r:number}[]=[];
 for(let i=start;i+hop<end;i+=hop){let e=0;for(let j=i;j<i+hop;j++)e+=mono(p,j)**2;blocks.push({i,r:Math.sqrt(e/hop)});}
 const top=Math.max(0,...blocks.map(b=>b.r)),floor=blocks.slice(0,5).map(b=>b.r).sort((a,b)=>a-b)[2]??0;
 const threshold=Math.max(.00008,top*.045,floor*3);
 const attack=blocks.find((b,i)=>b.r>=threshold&&(blocks[i+1]?.r??0)>=threshold);
 const offset=attack?cap(attack.i/p.rate*1000-on.t,0,nominal+230):nominal;
 return {...p,replayOffsetMs:offset};
}
export function alignRegister(reference:PCM,stem:PCM):{lag:number;score:number}{
 if(reference.rate!==stem.rate)return {lag:0,score:0};
 const rate=reference.rate,base=Math.round(((stem.replayOffsetMs??200)-(reference.replayOffsetMs??200))*rate/1000);
 // Bounded waveform refinement around the onset-derived delay. The score is a
 // confidence gate, not a claim that independent performances are phase locked.
 const step=Math.max(1,Math.round(rate/4000)),radius=Math.round(rate*.018),stride=step*6;
 const end=Math.min(reference.frames,stem.frames,rate*12)-Math.abs(base)-radius-1;
 let best=-1,lag=base;
 for(let shift=base-radius;shift<=base+radius;shift+=step){
  let xy=0,xx=0,yy=0;
  for(let i=Math.abs(base)+radius;i<end;i+=stride){
   const x=mono(stem,i+shift),y=mono(reference,i);xy+=x*y;xx+=x*x;yy+=y*y;
  }
  const score=xy/Math.sqrt(Math.max(1e-14,xx*yy));
  if(score>best){best=score;lag=shift;}
 }
 // refine the sample position around the best coarse step
 const coarse=lag;
 for(let shift=coarse-step;shift<=coarse+step;shift++){
  let xy=0,xx=0,yy=0;
  for(let i=Math.abs(base)+radius+step;i<end;i+=stride){const x=mono(stem,i+shift),y=mono(reference,i);xy+=x*y;xx+=x*x;yy+=y*y;}
  const score=xy/Math.sqrt(Math.max(1e-14,xx*yy));if(score>best){best=score;lag=shift;}
 }
 return {lag,score:Math.max(0,best)};
}
export function alignedStem(reference:PCM,stem:PCM,lag:number):PCM{
 const channels=stem.channels.map(()=>new Float32Array(reference.frames));let peak=0;
 for(let k=0;k<channels.length;k++)for(let i=0;i<reference.frames;i++){
  const j=i+lag;const x=j>=0&&j<stem.frames?stem.channels[k][j]:0;channels[k][i]=x;peak=Math.max(peak,Math.abs(x));
 }
 return {rate:reference.rate,frames:reference.frames,channels,peak,replayOffsetMs:reference.replayOffsetMs};
}
export function addRegisterSide(reference:PCM,stereo:PCM,stem:PCM,pan:number,confidence:number){
 if(confidence<.15)return false;
 let stemEnergy=0,refEnergy=0;
 for(let i=0;i<reference.frames;i+=4){stemEnergy+=mono(stem,i)**2;refEnergy+=mono(reference,i)**2;}
 if(!stemEnergy||!refEnergy)return false;
 const gain=pan*Math.min(1,Math.sqrt(refEnergy/stemEnergy))*Math.min(1,confidence*1.6);
 // Pure side signal. Summing to mono reveals exactly the full piano capture,
 // not an additional direct piano attack.
 for(let i=0;i<reference.frames;i++){const x=mono(stem,i)*gain;stereo.channels[0][i]-=x;stereo.channels[1][i]+=x;}
 return true;
}
export function phaseGuard(p:PCM):PCM{
 if(p.channels.length!==2)return p;
 const [l,r]=p.channels;let mid=0,side=0,peak=0;
 for(let i=0;i<p.frames;i++){mid+=((l[i]+r[i])*.5)**2;side+=((l[i]-r[i])*.5)**2;}
 if(mid<side*.012&&side>1e-12){
  // Severe polarity inversion cannot be widened safely. Keep the stronger un-cancelled channel.
  const image=inspectAudio(p.channels),mono=(image.left>=image.right?l:r).slice();
  l.set(mono);r.set(mono);mid=side;side=0;
 }
 const width=Math.min(1,Math.sqrt(.7*mid/Math.max(1e-20,side)));
 for(let i=0;i<p.frames;i++){const m=(l[i]+r[i])*.5,s=(l[i]-r[i])*.5*width;l[i]=m+s;r[i]=m-s;peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));}
 const trim=Math.min(1,.86/Math.max(1e-12,peak));if(trim<1)for(const ch of p.channels)for(let i=0;i<ch.length;i++)ch[i]*=trim;
 return {...p,peak:peak*trim};
}
export function mixResonance(piano:PCM,resonance:PCM,reference:PCM=piano,cap=.1585):{mix:PCM;layer:PCM}{
 let a=0,b=0;
 for(let i=0;i<piano.frames;i+=4){a+=mono(reference,i)**2;b+=((resonance.channels[0][i]??0)**2+(resonance.channels[1][i]??0)**2)*.5;}
 // Cap the auxiliary RMS at -16 dB relative to the primary piano.
 const gain=Math.min(1,cap*Math.sqrt(a/Math.max(1e-20,b)));
 const layer={...resonance,channels:resonance.channels.map(ch=>ch.map(v=>v*gain)),peak:resonance.peak*gain};
 const mix={...piano,channels:[piano.channels[0].slice(),(piano.channels[1]??piano.channels[0]).slice()]};
 for(let k=0;k<2;k++)for(let i=0;i<piano.frames;i++)mix.channels[k][i]+=layer.channels[k][i];
 return {mix:phaseGuard(mix),layer};
}
// Mix all wet-only layers once with a shared RMS headroom budget. Independent
// exports retain their actual gain in this mix; no additional direct piano.
export function mixAcousticStems(source:PCM,reference:PCM,stems:{key:string;pcm:PCM;cap:number}[]){
 const frames=source.frames,channels=[source.channels[0].slice(),(source.channels[1]??source.channels[0]).slice()];
 let dry=0;for(let i=0;i<frames;i+=4)dry+=mono(reference,i)**2;
 const scaled=stems.filter(s=>s.pcm.rate===source.rate&&s.pcm.frames===frames).map(s=>{
  let energy=0;for(let i=0;i<frames;i+=4)energy+=((s.pcm.channels[0][i]??0)**2+(s.pcm.channels[1]?.[i]??s.pcm.channels[0][i]??0)**2)*.5;
  return {...s,energy,gain:Math.min(1,s.cap*Math.sqrt(dry/Math.max(1e-20,energy)))};
 });
 // Worst-case coherent addition bound, rather than assuming uncorrelated layers.
 const total=scaled.reduce((sum,s)=>sum+s.gain*Math.sqrt(s.energy),0);
 const budget=Math.min(1,.24*Math.sqrt(dry)/Math.max(1e-20,total));
 const layers:Record<string,PCM>={};
 for(const s of scaled){
  const gain=s.gain*budget,wet=[s.pcm.channels[0].map(v=>v*gain),(s.pcm.channels[1]??s.pcm.channels[0]).map(v=>v*gain)];
  layers[s.key]={...s.pcm,channels:wet,peak:s.pcm.peak*gain};
  for(let k=0;k<2;k++)for(let i=0;i<frames;i++)channels[k][i]+=wet[k][i];
 }
 return {mix:phaseGuard({...source,channels}),layers};
}
export function masterChoice(raw:PCM){
 const image=inspectAudio(raw.channels);const candidates=[100,112];
 // Estimate the mono-compatible side/mid ratio for each candidate. Choose the widest
 // candidate that keeps at least ~70% of stereo energy in the mono reference.
 const w=image.width;const side=w*w,mid=Math.max(0,1-side);
 const scores=candidates.map(width=>({width,monoRatio:mid/Math.max(1e-12,mid+side*(width/100)**2)}));
 return scores.filter(x=>x.monoRatio>=.70).at(-1)?.width??Math.min(100,Math.sqrt(.42*mid/Math.max(1e-12,side))*100);
}
