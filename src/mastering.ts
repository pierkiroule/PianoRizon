import {inspectAudio} from './quality.ts';
import {room,scoreTouch,masterLevel,type Scene} from './scene.ts'
import type {Event} from './score.ts'
import type {PCM} from './edition';
export type MasterSettings={professional?:boolean;scene?:Scene;spatial?:boolean;warmth:number;air:number;space:number;width:number;dynamics:number;level:number};
export const MASTER_PRESETS:Record<string,MasterSettings>={
 Cristal:{warmth:-1.5,air:3,space:6,width:110,dynamics:12,level:-20},
 Présence:{warmth:.5,air:1,space:3,width:98,dynamics:45,level:-17},
 Naturel:{warmth:0,air:0,space:0,width:100,dynamics:3,level:-21},
 Velours:{warmth:2,air:-2,space:8,width:100,dynamics:25,level:-19},
 Horizon:{warmth:1,air:1,space:10,width:115,dynamics:8,level:-20},
 Intime:{warmth:1,air:-1,space:4,width:105,dynamics:5,level:-23}
};
const db=(n:number)=>Math.pow(10,n/20);
export const CEILING=db(-1.5);
export function measure(channels:Float32Array[]){
 let peak=0,sum=0,count=0;
 for(const ch of channels)for(const x of ch){if(!Number.isFinite(x))throw Error('Échantillon audio invalide.');peak=Math.max(peak,Math.abs(x));sum+=x*x;count++;}
 return {peak,rms:Math.sqrt(sum/Math.max(1,count))};
}
export function finishMaster(pcm:PCM,s:MasterSettings):PCM{
 const {channels,frames,rate}=pcm;
 // Work on rendered buffers only, never on the raw input.
 if(channels.length===2){const [l,r]=channels,w=s.width/100;for(let i=0;i<frames;i++){const m=(l[i]+r[i])*.5,d=(l[i]-r[i])*.5*w;l[i]=m+d;r[i]=m-d;}}
 const {peak,rms}=measure(channels);
 if(!peak||!rms)return {...pcm,peak:0};
 // Full-buffer RMS target, conservative gain cap, linked peak limiter with lookahead.
 const gain=Math.min(db(s.level)/rms,db(9),CEILING/peak);
 const ahead=Math.max(1,Math.round(rate*.005)),release=Math.exp(-1/(rate*.09));
 let envelope=1,actualPeak=0;
 // Block lookahead bounds the future peak, with a smooth release and hard safety ceiling.
 for(let start=0;start<frames;start+=ahead){
  const end=Math.min(frames,start+ahead),future=Math.min(frames,end+ahead);let p=0;
  for(const ch of channels)for(let i=start;i<future;i++)p=Math.max(p,Math.abs(ch[i])*gain);
  const target=p>CEILING?CEILING/p:1;
  for(let i=start;i<end;i++){envelope=Math.min(target,1-(1-envelope)*release);
   for(const ch of channels){const x=Math.max(-CEILING,Math.min(CEILING,ch[i]*gain*envelope));ch[i]=x;actualPeak=Math.max(actualPeak,Math.abs(ch[i]));}
  }
 }
 return {...pcm,peak:actualPeak};
}
const check=(signal:AbortSignal)=>{if(signal.aborted)throw new DOMException('Interrompu','AbortError');};
export async function renderMaster(raw:PCM,s:MasterSettings,signal:AbortSignal,events:Event[]=[]):Promise<PCM>{
 check(signal);
 if(raw.peak>=.9999)throw Error('Capture saturée : baisse le niveau USB du piano puis recapture. Le mastering ne répare pas l’écrêtage.');
 const image=inspectAudio(raw.channels);const spatial=s.spatial!==false&&image.width<.075;
 const n=s.scene||spatial||s.space>0?2:raw.channels.length,c=new OfflineAudioContext(n,raw.frames,raw.rate),buffer=c.createBuffer(raw.channels.length,raw.frames,raw.rate);
 raw.channels.forEach((ch,i)=>buffer.copyToChannel(ch,i));
 const src=c.createBufferSource();src.buffer=buffer;
 const low=c.createBiquadFilter();low.type='highpass';low.frequency.value=25;low.Q.value=.707;
 const warm=c.createBiquadFilter();warm.type='lowshelf';warm.frequency.value=240;warm.gain.value=s.warmth;
 const air=c.createBiquadFilter();air.type='highshelf';air.frequency.value=3500;air.gain.value=s.air;
 src.connect(low).connect(warm).connect(air);
 const comp=c.createDynamicsCompressor();comp.threshold.value=-16-s.dynamics*.18;comp.ratio.value=1+s.dynamics*.035;comp.knee.value=24;comp.attack.value=.035;comp.release.value=.28;
 const dry=c.createGain();dry.gain.value=1-s.space/200;air.connect(dry).connect(comp);
 if(s.space>0){
  const impulse=c.createBuffer(n,Math.round(c.sampleRate*1.6),c.sampleRate);let seed=17;
  for(let k=0;k<n;k++){const a=impulse.getChannelData(k);for(let i=0;i<a.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const t=i/a.length;a[i]=(seed/2147483648-1)*Math.pow(1-t,4)*(1-Math.exp(-t*100));}}
  const room=c.createConvolver();room.buffer=impulse;const wet=c.createGain();wet.gain.value=s.space/100;air.connect(room).connect(wet).connect(comp);
 }
 if(s.scene){room(c,air,comp,s.scene);scoreTouch(c,comp,s.scene,events)}
 if(spatial){
  // Complementary spectral placement, not a reconstruction of individual notes.
  const mono=c.createGain();mono.channelCount=1;mono.channelCountMode='explicit';air.connect(mono);
  for(const [hz,pan] of [[220,-.38],[880,.12],[2600,.38]]){
   const band=c.createBiquadFilter();band.type='bandpass';band.frequency.value=hz;band.Q.value=.7;
   const p=c.createStereoPanner();p.pan.value=pan;const g=c.createGain();g.gain.value=.14;
   // MIDI-informed register emphasis, smoothed to avoid audible gain jumps.
   const held=new Map<number,number>();let last=-1;
   for(const e of events){
    if(e.kind==='on')held.set(e.n,e.v);else if(e.kind==='off')held.delete(e.n);else if(e.kind==='boundary')held.clear();else continue;
    const t=Math.max(0,e.t/1000);if(t>=raw.frames/raw.rate||t-last<.045)continue;last=t;
    let weight=0,total=0;
    for(const [note,velocity] of held){const f=440*2**((note-69)/12);const distance=Math.log2(f/hz);weight+=velocity*Math.exp(-distance*distance/2);total+=velocity;}
    g.gain.setTargetAtTime(.10+.12*(total?weight/total:0),t,.08);
   }
   mono.connect(band).connect(p).connect(g).connect(comp);
  }
  stereoField(c,mono,comp).gain.value=.55;
 }
 comp.connect(c.destination);src.start();
 const out=await c.startRendering();check(signal);
 const result=finishMaster({rate:out.sampleRate,frames:out.length,channels:Array.from({length:n},(_,i)=>out.getChannelData(i)),peak:0},s);
 return s.scene||s.professional?masterLevel(result,signal,s.professional?-20:undefined):result;
}
// Output-only preview. No microphone, USB input, MIDI scheduling or capture graph.
export async function previewPCM(pcm:PCM,signal:AbortSignal,progress:(ms:number)=>void,onStart:()=>void):Promise<void>{
 check(signal);const c=new AudioContext({latencyHint:'playback'});let src:AudioBufferSourceNode|null=null;let timer=0;
 try{
  await c.resume();check(signal);const b=c.createBuffer(pcm.channels.length,pcm.frames,pcm.rate);
  pcm.channels.forEach((ch,i)=>b.copyToChannel(ch,i));src=c.createBufferSource();src.buffer=b;
  const gain=c.createGain();gain.gain.value=.65;src.connect(gain).connect(c.destination);
  await new Promise<void>((resolve,reject)=>{
   const stop=()=>{try{src?.stop();}catch{};reject(new DOMException('Interrompu','AbortError'));};
   const end=()=>{signal.removeEventListener('abort',stop);resolve();};
   src!.onended=end;signal.addEventListener('abort',stop,{once:true});if(signal.aborted){stop();return;}
   const start=c.currentTime;src!.start();onStart();timer=window.setInterval(()=>progress((c.currentTime-start)*1000),150);
  });
 }finally{clearInterval(timer);src?.disconnect();await c.close().catch(()=>{});}
}

// Short, opposite early reflections cancel on a mono downmix. Leave the bass centred.
export function stereoField(c:BaseAudioContext,src:AudioNode,destination:AudioNode){
 const high=c.createBiquadFilter(),join=c.createChannelMerger(2);
 high.type='highpass';high.frequency.value=320;high.Q.value=.7;
 src.connect(high);
 for(const [ms,weight] of [[11,.11],[19,-.075],[31,.05]]){
  const tap=c.createDelay(.05);tap.delayTime.value=ms/1000;high.connect(tap);
  for(const side of [0,1]){
   const g=c.createGain();g.gain.value=side?-weight:weight;
   tap.connect(g);g.connect(join,0,side);
  }
 }
 const amount=c.createGain();join.connect(amount).connect(destination);return amount;
}

