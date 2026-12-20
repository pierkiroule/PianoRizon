import {environmentBuffer,isEnvironment} from './environment.ts';
import {airVolume,airCeiling} from './airLevel.ts';
import {bufferFor,loadSound,releaseExcept} from './sounds.ts';
import type {Morph} from './morph.ts';
import type {Event} from './score.ts';
import type {PCM} from './edition.ts';

export function legacyAir(m:Morph){const id=m.air??0;return id!==0&&!isEnvironment(id)&&(id!==4||m.autoAir===true);}
let archiveModule:typeof import('./legacyAtmosphere.ts')|undefined,reference=440;
async function prepareArchive(){
 archiveModule??=await import('./legacyAtmosphere.ts');archiveModule.tuneLegacyAtmosphere(reference);return archiveModule;
}
export function tuneAtmosphere(hz:number){if(Number.isFinite(hz)){reference=hz;archiveModule?.tuneLegacyAtmosphere(hz);}}
type Atmosphere={ctx:BaseAudioContext;out:GainNode;set:(m:Morph,t:number)=>void;hit:(n:number,v:number,t:number)=>void;release:(n:number,t:number)=>void;pedal:(on:boolean,t:number)=>void;stopLoop:(t:number)=>void;reset:(t:number)=>void;mode:number;begin:(t:number)=>void};
class Landscape implements Atmosphere{
 readonly ctx:BaseAudioContext;readonly out:GainNode;private gain:GainNode;private loop?:AudioBufferSourceNode;private fade?:GainNode;private volume=-1;private id='';private buffer?:AudioBuffer;mode=0;
 constructor(c:BaseAudioContext,destination:AudioNode=c.destination){
  this.ctx=c;this.out=c.createGain();this.gain=c.createGain();this.gain.gain.value=0;
  this.gain.connect(this.out).connect(destination);
 }
 set(m:Morph,t:number){
  const mode=m.air??0,id=mode===4?m.soundId??'':'';
  if(mode!==this.mode||id!==this.id){this.stopLoop(t);this.mode=mode;this.id=id;this.buffer=isEnvironment(mode)?environmentBuffer(this.ctx,mode):mode===4?bufferFor(id):undefined;}
  const level=mode===4?Math.min(1,airVolume(m.airLevel))*.55:isEnvironment(mode)?Math.min(1,airVolume(m.airLevel))*.32:0;
  if(level!==this.volume){this.volume=level;this.gain.gain.setTargetAtTime(level,t,.04);}
 }
 begin(t:number){
  if(this.loop||!this.mode||this.volume<=0)return;
  const b=this.buffer??(this.mode===4?bufferFor(this.id):undefined);if(!b)return;
  const source=this.ctx.createBufferSource(),fade=this.ctx.createGain();source.buffer=b;source.loop=true;
  if(isEnvironment(this.mode))source.loopStart=.09;
  fade.gain.value=0;fade.gain.setTargetAtTime(1,t,.08);source.connect(fade).connect(this.gain);
  source.onended=()=>{source.disconnect();fade.disconnect();};source.start(t);this.loop=source;this.fade=fade;
 }
 hit(_n:number,_v:number,t:number){this.begin(t)}
 release(_n:number,_t:number){}
 pedal(_on:boolean,_t:number){}
 stopLoop(t:number){
  this.gain.gain.setTargetAtTime(0,t,.025);this.volume=-1;
  if(this.loop){this.fade?.gain.setTargetAtTime(0,t,.025);try{this.loop.stop(t+.12)}catch{}this.loop=undefined;this.fade=undefined}
 }
 reset(t:number){this.stopLoop(t);}
}
let live:Atmosphere|undefined,liveLegacy=false,liveDestination:AudioNode|undefined,ctx:AudioContext|undefined,aux:WaveShaperNode|undefined;
// All phone-generated enrichments share a peak ceiling. This cannot meter or
// limit the direct piano inside the Yamaha; the USB recording is independently guarded.
export function auxOutput(){
 if(!ctx)return undefined;
 if(!aux){aux=ctx.createWaveShaper();aux.curve=Float32Array.from({length:4097},(_,i)=>airCeiling((i-2048)/2048));aux.connect(ctx.destination);}
 return aux;
}
export function silence(){if(live){
 const previous=live,t=previous.ctx.currentTime;previous.stopLoop(t);
 previous.out.gain.setTargetAtTime(0,t,.02);
 setTimeout(()=>previous.out.disconnect(),140);
 }live=undefined;liveLegacy=false;liveDestination=undefined;}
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
 if(events.some(e=>e.kind==='setting'&&legacyAir(e.morph))){await prepareArchive();if(events.some(e=>e.kind==='setting'&&e.morph.air===17)){await unlock();await (await import('./bank.ts')).prepareBank(ctx!);}}
 const ids=new Set<string>();
 for(const e of events)if(e.kind==='setting'&&e.morph.air===4)ids.add(e.morph.soundId??'');
 if(!ids.size)return;
 if(ids.has(''))throw Error('Fichier d’ambiance manquant.');
 await unlock();releaseExcept([keep,...ids]);
 for(const id of ids)await loadSound(ctx!,id);
}
export function endLoop(){if(live){live.stopLoop(live.ctx.currentTime);live.reset(live.ctx.currentTime)}}
export function configureAir(m:Morph,destination?:AudioNode){
 const outputContext=destination?.context??ctx;if(capturing||!outputContext)return;
 if(!m.air){silence();return;}
 const legacy=legacyAir(m);if(legacy&&!archiveModule)throw Error('Ambiance historique non préparée.');
 if(live&&(liveLegacy!==legacy||liveDestination!==destination))silence();
 liveLegacy=legacy;liveDestination=destination;const out=destination??auxOutput()??outputContext.destination;
 live??=legacy?new (archiveModule!.LegacyAtmosphere)(outputContext,out):new Landscape(outputContext,out);live.set(m,outputContext.currentTime);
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
 const c=new OfflineAudioContext(raw.channels.length,raw.frames,raw.rate);
 const legacy=events.some(e=>e.kind==='setting'&&legacyAir(e.morph));
 const layer:Atmosphere=legacy?new (await prepareArchive()).LegacyAtmosphere(c):new Landscape(c);
 if(events.some(e=>e.kind==='setting'&&e.morph.air===17))await (await import('./bank.ts')).prepareBank(c);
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

