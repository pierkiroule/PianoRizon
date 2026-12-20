import {ENVIRONMENTS,environmentBuffer,isEnvironment} from './environment.ts';
import {VIVARIUM,Habitat,selection,prepareBank} from './bank.ts'
import {Justesse,Shelter} from './justesse.ts'
import {airVolume,airCeiling} from './airLevel.ts';
import {remaining} from './arrange.ts';
import {grains,texture} from './grain.ts';
import {bufferFor,loadSound,releaseExcept} from './sounds.ts';
import type {Morph} from './morph.ts';
import type {Event} from './score.ts';
import type {PCM} from './edition.ts';

export const skies=['Aucune','Embruns','Cosmos','Pulsation','Mes sons',...grains,'Vivarium •°',...ENVIRONMENTS.filter(e=>isEnvironment(e.id)).map(e=>e.label)];
export const hints=['','Une vague se lève avec ton toucher.','Une lueur prolonge tes notes à l’octave.','Les graves portent une percussion discrète.','La première note lance la boucle. Choisis Aucune pour l’arrêter.'];

// The same MIDI-driven score feeds the live output and the offline renderer.
let atmosphereReference=440;
export function tuneAtmosphere(hz:number){if(Number.isFinite(hz))atmosphereReference=Math.max(415,Math.min(466,hz));}
export class Pattern{
 last=-Infinity; beat=.52; count=0;
 hit(mode:number,n:number,v:number,t:number){
   const gap=t-this.last;
   if(gap<(mode===1?.36:mode===2?.18:.24)||!mode||mode===3&&n>55)return [];
   if(gap>1.6){this.count=0;this.beat=.52;}
   if(mode===3&&gap<=1)this.beat=.35*this.beat+.65*gap;
   this.last=t;
   const i=this.count++,amp=(.32+.68*v/127);
   if(mode===1)return [[0,0,.8+.11*(i%4),amp*.46]];
   if(mode===2)return [[1,.08,2**(((n<=84?n+12:n>96?n-12:n)-69)/12),amp*.13]];
   return [[2,0,1,amp*.32],[3,this.beat/2,1,amp*(i%2?.13:.08)]];
 }
}
function sample(c:BaseAudioContext,k:number){
 const rate=c.sampleRate,b=c.createBuffer(1,Math.ceil(rate*[2.6,2.4,.36,.13][k]),rate);
 const a=b.getChannelData(0);
 let seed=2147,low=0,slow=0;
 for(let i=0;i<a.length;i++){
   const t=i/rate,x=i/a.length;
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   const noise=seed/2147483648-1;
   low+=.16*(noise-low);slow+=.024*(low-slow);
   a[i]=k===0?(low-slow)*Math.sin(Math.PI*x)**2*(.8+.2*Math.sin(10*t)):
     k===1?(Math.sin(2764.6015*t)+.21*Math.sin(5531*t))*Math.sin(Math.PI*x)*Math.exp(-2*x):
     k===2?Math.sin(2*Math.PI*(54*t+1.6*(1-Math.exp(-38*t))))*Math.exp(-17*t)*(1-x):
     (noise-low)*Math.exp(-41*t)*Math.min(1,t*500)*(1-x);
 }
 return b;
}
class Layer{
 habitat?:Habitat
 release(n:number,t:number){
   this.ear.release(n)
   this.habitat?.release(this.bus,n,t)
 }
 pedal(on:boolean,t:number){
   if(on!==this.ear.down)this.habitat?.pedal(this.bus,on,t)
   this.ear.pedal(on)
 }
 ear=new Justesse()
 shelter:Shelter
 response?:GainNode
 pitch?:number
 reset(t:number){
   this.response?.gain.setTargetAtTime(0,t,.012)
   if(this.habitat){
    this.habitat.stop(t)
    this.habitat=new Habitat(this.habitat.mask)
   }
   this.response=undefined;this.pitch=undefined;this.ear=new Justesse()
 }
 
 grain?:Morph;serial=0;lastGrain=-Infinity;
 cache=new Map<string,AudioBuffer>();
 dust(n:number,v:number,t:number,dest:GainNode){
   const m=this.grain!,r=m.reactivity??.55,wear=m.wear??.4;
   if(t-this.lastGrain<.68)return;
   const gap=t-this.lastGrain;
   this.lastGrain=t;
   const seed=((m.seed??2147)+Math.imul(++this.serial,7919))>>>0;
   const choices=[this.mode-5];
   if(m.second&&m.second!==this.mode-4)choices.push(m.second-1);
   choices.forEach((kind,i)=>{
    const key=[kind,seed%5,wear,m.seed].join('/');
    let b=this.cache.get(key);
    if(!b){
     b=this.ctx.createBuffer(1,88200,22050);
     b.getChannelData(0).set(texture(kind,(m.seed??2147)+seed%5,wear));
     if(this.cache.size>=16)this.cache.delete(this.cache.keys().next().value!);
     this.cache.set(key,b);
    }
    const source=this.ctx.createBufferSource(),g=this.ctx.createGain(),pan=this.ctx.createStereoPanner();
    source.buffer=b;source.playbackRate.value=.93+(seed%19)/160+r*(n-60)/420;
    pan.pan.value=Math.sin(seed+i*3)*.58;
    g.gain.value=(.48+r*(v/127-.5)*.4)*Math.min(1,gap/2)/choices.length;
    source.connect(g).connect(pan).connect(dest);source.start(t);
   });
 }

 // Select diverse energetic fragments once per imported landscape.
 material?:AudioBuffer; seeds:number[]=[];
 sowFile(n:number,v:number,t:number){
   const b=bufferFor(this.fileId);if(!b)return;
   if(this.material!==b){
     this.material=b;this.seeds=[];
     const a=b.getChannelData(0),hop=Math.max(1,Math.floor(b.sampleRate*.18)),scores:{at:number;score:number}[]=[];
     let previous=0;
     for(let i=0;i+hop<a.length;i+=hop){
       let energy=0,detail=0;
       for(let j=i+1;j<i+hop;j+=8){energy+=a[j]*a[j];detail+=Math.abs(a[j]-a[j-1]);}
       const rms=Math.sqrt(energy/(hop/8)),score=rms*.4+Math.max(0,rms-previous)+detail/(hop/8)*.3;
       previous=rms;if(rms>.003)scores.push({at:i/b.sampleRate,score});
     }
     scores.sort((a,b)=>b.score-a.score);
     for(const x of scores){if(this.seeds.every(y=>Math.abs(y-x.at)>.35))this.seeds.push(x.at);if(this.seeds.length>=24)break;}
   }
   if(!this.seeds.length||t-this.lastGrain<.65)return;
   this.density=this.density*Math.exp(-(t-this.lastHit)/.75)+.45+v/150;this.lastHit=t;
   if(this.density>2.8)return;
   this.lastGrain=t;
   const k=++this.serial,at=this.seeds[k%this.seeds.length],rate=.65+(k%5)*.09;
   const length=Math.min(b.duration-at,.18+(k%4)*.09);if(length<=0)return;
   const dur=length/rate,src=this.ctx.createBufferSource(),g=this.ctx.createGain(),pan=this.ctx.createStereoPanner(),filter=this.ctx.createBiquadFilter();
   src.buffer=b;src.playbackRate.value=rate;filter.type='lowpass';filter.frequency.value=1200+v*22;
   pan.pan.value=Math.sin(k*2.399+n*.02)*.8;
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.32*(.4+v/127),t+dur*.25);g.gain.linearRampToValueAtTime(0,t+dur);
   src.connect(filter).connect(g).connect(pan).connect(this.bus);
   src.onended=()=>{src.disconnect();filter.disconnect();g.disconnect();pan.disconnect()};src.start(t,at,length);
 }
 started=0;density=0;lastHit=-Infinity;duck?:GainNode;
 wait(t:number){return this.loop?.buffer?remaining(t,this.started,this.loop.buffer.duration):0}
 fileId='';loop?:AudioBufferSourceNode;environment?:AudioBuffer;
 stopLoop(t:number){
   if(this.loop){this.bus.gain.setTargetAtTime(0,t,.02);this.loop.stop(t+.12);this.loop=undefined;this.level=-1;}
 }
 pattern=new Pattern();mode=0;level=-1;
 out:GainNode;bus:GainNode;ctx:BaseAudioContext;buffers:AudioBuffer[]=[];
 constructor(c:BaseAudioContext,destination:AudioNode=c.destination){this.ctx=c;this.out=c.createGain();const ceiling=c.createWaveShaper();
   ceiling.curve=Float32Array.from({length:4097},(_,i)=>airCeiling((i-2048)/2048));
   this.out.connect(ceiling).connect(destination);this.shelter=new Shelter(c,this.out);this.bus=c.createGain();this.bus.connect(this.out);}
 set(m:Morph,t:number){
   if(this.grain?.autoAir&&!m.autoAir&&this.duck){
     this.duck.gain.cancelScheduledValues(t)
     this.duck.gain.setTargetAtTime(1,t,.08)
   }
   const changedBehavior=this.grain?.autoAir!==m.autoAir;
   this.grain=m;
   if(changedBehavior&&m.air===4){this.stopLoop(t);this.level=-1;}
   const moving=!!this.loop&&m.air===4&&m.soundId!==this.fileId;
   if(moving&&this.wait(t)<.15)t+=this.wait(t);
   const mode=m.air??0,level=airVolume(m.airLevel);
   const id=mode===4?m.soundId??'':mode===VIVARIUM?String(selection(m.habitat)):'';
   if(mode!==this.mode||id!==this.fileId){
     this.reset(t);this.habitat=mode===VIVARIUM?new Habitat(selection(m.habitat)):undefined;this.serial=0;this.lastGrain=-Infinity;this.stopLoop(t);this.fileId=id;
     this.bus.gain.setTargetAtTime(0,t,.014);
     this.bus=this.ctx.createGain();this.bus.connect(mode===4||isEnvironment(mode)?this.out:this.shelter.input);this.environment=isEnvironment(mode)?environmentBuffer(this.ctx,mode):undefined;
     this.pattern=new Pattern();this.mode=mode;this.level=-1;this.bus.gain.value=0;
     if(mode&&mode<4){const k=mode-1;this.buffers[k]??=sample(this.ctx,k);if(mode===3)this.buffers[3]??=sample(this.ctx,3);}
   }
   if(moving&&!m.autoAir)this.begin(t);
   if(level!==this.level){this.level=level;this.bus.gain.setTargetAtTime(mode===4?level*.55:isEnvironment(mode)?Math.min(1,level)*.32:level,t,.02);}
 }
 begin(t:number){
   const b=this.environment??bufferFor(this.fileId);
   if(!b||this.loop||(!this.environment&&this.grain?.autoAir))return;
   const source=this.ctx.createBufferSource(),g=this.ctx.createGain();
   source.buffer=b;source.loop=true;if(this.environment)source.loopStart=.09;g.gain.value=0;g.gain.setTargetAtTime(1,t,.08);source.connect(g).connect(this.bus);source.onended=()=>{source.disconnect();g.disconnect();};source.start(t);
   this.started=t;this.loop=source;this.duck=g;
 }
 hit(n:number,v:number,t:number){

   if(isEnvironment(this.mode)){this.begin(t);return;}
   if(this.mode===4){
     if(this.grain?.autoAir){this.sowFile(n,v,t);return;}
     this.begin(t);
     return;
   }
   if(!this.mode)return
   const p=this.ear.attack(n,v,t)
   this.shelter.follow(p,t)
   if(this.habitat){
     this.habitat.attack(this.bus,n,v,t,p.air,p.tonal)
     return
   }
   if(this.pitch!==undefined&&(!this.ear.supports(this.pitch)||!p.tonal)){
     this.response?.gain.setTargetAtTime(0,t,.016)
     this.pitch=undefined
   }
   if(!p.air||this.mode===2&&!p.tonal||this.mode===3&&n>55)return
   if(this.mode>=5&&t-this.lastGrain<.68)return
   this.response?.gain.setTargetAtTime(0,t,.035)
   const group=this.response=this.ctx.createGain()
   group.connect(this.bus)
   if(this.mode>=5){this.dust(n,v,t,group);return}
   if(this.mode===2)this.pitch=n
   for(const [k,wait,speed,amp] of this.pattern.hit(this.mode,n,v,t)){
     if(k===3)continue // no metronomic reply between gestures
     const s=this.ctx.createBufferSource(),g=this.ctx.createGain();
     s.buffer=this.buffers[k]??=sample(this.ctx,k);
     // Fold into a gentle octave while preserving the played pitch class.
     s.playbackRate.value=k===1?(atmosphereReference/440)*2**(((n-21)%12)/12-1):speed
     g.gain.value=amp;
     s.connect(g).connect(group);s.start(t+wait)
     if(k===1){g.gain.setTargetAtTime(0,t+1.25,.12);s.stop(t+2)}
   }
 }
}
let live:Layer|undefined,ctx:AudioContext|undefined,aux:WaveShaperNode|undefined;
// All phone-generated enrichments share a peak ceiling. This cannot meter or
// limit the direct piano inside the Yamaha; the USB recording is independently guarded.
export function auxOutput(){
 if(!ctx)return undefined;
 if(!aux){aux=ctx.createWaveShaper();aux.curve=Float32Array.from({length:4097},(_,i)=>airCeiling((i-2048)/2048));aux.connect(ctx.destination);}
 return aux;
}
export function silence(){if(live){live.stopLoop(live.ctx.currentTime);live.out.disconnect();}live=undefined;}
let capturing=false;
export async function isolatedCapture<T>(run:()=>Promise<T>){
 if(capturing)throw Error('Capture déjà en cours.');
 capturing=true;
 const output=ctx,wasPlaying=output?.state==='running';
 try{
   silence();
   if(output&&wasPlaying)await output.suspend();
   return await run();
 }finally{
   capturing=false;
   if(output&&wasPlaying)void output.resume().catch(()=>{});
 }
}
export async function unlock(){
 if(capturing)throw Error('Sortie audio suspendue pendant la capture.');
 ctx??=new AudioContext({latencyHint:'interactive'});
 await ctx.resume();
}
export async function pickSound(id:string,file?:File,keep=""){
 await unlock();const item=await loadSound(ctx!,id,file);releaseExcept([keep,item.id]);return item;
}
export async function prepareFiles(events:Event[],keep:string){
 if(events.some(e=>e.kind==='setting'&&e.morph.air===VIVARIUM)){
  await unlock()
  await prepareBank(ctx!)
 }
 const ids=new Set<string>();
 for(const e of events)if(e.kind==='setting'&&e.morph.air===4)ids.add(e.morph.soundId??'');
 if(!ids.size)return;
 if(ids.has(''))throw Error('Fichier d’ambiance manquant.');
 await unlock();releaseExcept([keep,...ids]);
 for(const id of ids)await loadSound(ctx!,id);
}
export function startFileLoop(){if(!capturing&&live?.mode===4)live.begin(live.ctx.currentTime)}
export function nextTurn(){return live&&ctx?live.wait(ctx.currentTime):0}
export function endLoop(){if(live){live.stopLoop(live.ctx.currentTime);live.reset(live.ctx.currentTime)}}
export function configureAir(m:Morph){
 if(capturing||!ctx)return;
 if(!m.air){silence();return;}
 live??=new Layer(ctx,auxOutput()??ctx.destination);live.set(m,ctx.currentTime);
}
export function airRelease(n:number){if(live)live.release(n,live.ctx.currentTime)}
export function airPedal(on:boolean){if(live)live.pedal(on,live.ctx.currentTime)}
export function airNote(n:number,v:number){if(!capturing&&live)live.hit(n,v,live.ctx.currentTime);}
export function usesAir(events:Event[]){return events.some(e=>e.kind==='setting'&&e.morph.air);}
export async function renderAtmosphere(events:Event[],duration:number):Promise<PCM>{
 if(!usesAir(events)||!(duration>0&&duration<=180000))throw Error('Ambiance absente ou durée hors limites.');
 const rate=44100,frames=Math.ceil((duration+3500)*rate/1000);
 // Decode to memory only. Do not request input or resume the live output.
 const decoder=new OfflineAudioContext(2,1,rate);
 const ids=new Set<string>();
 for(const e of events)if(e.kind==='setting'&&e.morph.air===4)ids.add(e.morph.soundId??'');
 for(const id of ids){if(!id)throw Error('Fichier manquant.');await loadSound(decoder,id);}
 const pcm={rate,frames,channels:[new Float32Array(frames),new Float32Array(frames)],peak:0};
 await mixAir(pcm,events,0);
 if(!pcm.peak)throw Error('Aucune ambiance audible dans cette prise.');
 return pcm;
}
export async function mixAir(raw:PCM,events:Event[],offset=.2){
 if(raw.peak>=.9999||!usesAir(events))return;
 const c=new OfflineAudioContext(raw.channels.length,raw.frames,raw.rate),layer=new Layer(c);
 if(events.some(e=>e.kind==='setting'&&e.morph.air===VIVARIUM))await prepareBank(c)
 for(const e of events){
   const t=offset+e.t/1000;
   if(e.kind==='setting')layer.set(e.morph,t);
   if(e.kind==='boundary'){layer.stopLoop(t);layer.reset(t)}
   if(e.kind==='pedal')layer.pedal(e.on,t)
   if(e.kind==='off')layer.release(e.n,t)
   if(e.kind==='on')layer.hit(e.n,e.v,t);
 }
 const rendered=await c.startRendering();
 let peak=0,gainAir=1;
 // Preserve the presence of the primary piano. In new acoustic takes the
 // environment is bounded relative to the captured piano, never normalized over it.
 if(raw.peak>0&&events.some(e=>e.kind==='setting'&&e.morph.acoustic&&e.morph.mechanics!==undefined)){
  let a=0,b=0;for(let k=0;k<raw.channels.length;k++){const wet=rendered.getChannelData(k),dry=raw.channels[k];for(let i=0;i<raw.frames;i+=4){a+=dry[i]**2;b+=wet[i]**2;}}
  if(b>0)gainAir=Math.min(1,.25*Math.sqrt(a/b));
 }
 raw.channels.forEach((ch,k)=>{const a=rendered.getChannelData(k);for(let i=0;i<ch.length;i++)peak=Math.max(peak,Math.abs(ch[i]+=a[i]*gainAir));});
 const gain=peak>.98?.98/peak:1;
 if(gain<1)for(const ch of raw.channels)for(let i=0;i<ch.length;i++)ch[i]*=gain;
 raw.peak=peak*gain;
}

export function padContext(){return ctx;}

// Preserve the piano and decode optional files without opening an input or a live output.
export async function pianoMix(piano:PCM,events:Event[],withAir:boolean){
 if(!withAir||!usesAir(events))return piano;
 const ids=new Set<string>();
 for(const e of events)if(e.kind==='setting'&&e.morph.air===4)ids.add(e.morph.soundId??'');
 for(const id of ids){
  if(!id)throw Error('Fichier d’ambiance manquant.');
  if(!bufferFor(id))await loadSound(new OfflineAudioContext(2,1,piano.rate),id);
 }
 const mix={...piano,pianoOnly:false,channels:[piano.channels[0].slice(),(piano.channels[1]??piano.channels[0]).slice()]};
 await mixAir(mix,events,(piano.replayOffsetMs??200)/1000);
 return mix;
}

