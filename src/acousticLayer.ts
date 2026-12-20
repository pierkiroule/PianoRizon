import {AcousticSpace} from './acousticSpace.ts';
import {Roundness} from './roundness.ts';
import {MechanicsLayer,type MechanicalSample} from './mechanics.ts';
import {acousticParams} from './acousticRecipe.ts';
import {compileAcousticScore} from './acousticMidi.ts';
import type {Morph} from './morph.ts';
import type {Event} from './score.ts';
import type {PCM} from './edition.ts';

export const ROOTS=[21,27,33,39,45,51,57,63,69,75,81,87,93,99,105,108] as const;
export function closestRoot(n:number){return ROOTS.reduce((a,b)=>Math.abs(n-b)<Math.abs(n-a)?b:a);}
export function notePan(n:number,width:number){
 // Low keys at the left, upper keys at the right; bass remains close to centre.
 if(width===0)return 0;
 return Math.tanh((n-63)/22)*.86*width*(n<40?.65:1);
}
type Bank=Map<number,AudioBuffer>;
let bank:Promise<Bank>|undefined;
export function preloadResonances(c:BaseAudioContext){
 bank??=Promise.all(ROOTS.map(async n=>{
  const r=await fetch('./resonances/'+n+'.flac');
  if(!r.ok)throw Error('Banque de résonances indisponible.');
  return [n,await c.decodeAudioData(await r.arrayBuffer())] as const;
 })).then(entries=>new Map(entries)).catch(e=>{bank=undefined;throw e;});
 return bank;
}
type Voice={n:number;source:AudioBufferSourceNode;gain:GainNode;pan:StereoPannerNode;filter:BiquadFilterNode;down:boolean;stopped:boolean;start:number;end:number};
export class AcousticLayer{
 private input:GainNode;private output:GainNode;private room:GainNode;private echo?:GainNode;private chorus?:GainNode;private echoDelay?:DelayNode;private filtered:AudioNode;
 private mechanical?:MechanicsLayer;private space:AcousticSpace;private warmth?:Roundness;
 private roomPans:{node:StereoPannerNode;pan:number}[]=[];
 private voices=new Set<Voice>();private byKey=new Map<number,Voice>();private pedal=false;
 private m:Morph|null=null;private mix=0;private tuning=440;private lfo?:OscillatorNode;
 readonly c:BaseAudioContext;private bank:Bank;private compact:boolean;
 constructor(c:BaseAudioContext,bank:Bank,destination:AudioNode,mechanical?:MechanicalSample[],compact=false){
  this.c=c;this.bank=bank;this.compact=compact;if(mechanical)this.mechanical=new MechanicsLayer(c,mechanical,destination);
  const input=this.input=c.createGain(),out=this.output=c.createGain();out.gain.value=0;
  const hp=c.createBiquadFilter();hp.type='highpass';hp.frequency.value=55;
  input.connect(hp).connect(out);this.filtered=hp;
  const room=this.room=c.createGain();room.gain.value=0;
  // Virtual near/far microphones: asymmetric early reflections, no inverted copies.
  for(const [ms,pan,gain] of (compact?[]:[[13,-.55,.29],[23,.61,.25],[43,-.35,.17],[67,.42,.13]])){
   const d=c.createDelay(.1);d.delayTime.value=ms/1000;const p=c.createStereoPanner();p.pan.value=pan;this.roomPans.push({node:p,pan});
   const g=c.createGain();g.gain.value=gain;hp.connect(d).connect(p).connect(g).connect(room);
  }
  room.connect(out);this.space=new AcousticSpace(c,hp,out);
  if(compact)out.connect(destination);else{const guard=c.createDynamicsCompressor();guard.threshold.value=-16;guard.knee.value=12;guard.ratio.value=3;guard.attack.value=.012;guard.release.value=.16;this.warmth=new Roundness(c,guard);out.connect(this.warmth.input);guard.connect(destination);}
 }
 configure(m:Morph,mix:number,t=this.c.currentTime){
  this.m=m;this.mix=mix;this.mechanical?.configure(m,mix,t);this.warmth?.configure(m,mix,t);
  const p=acousticParams(m,mix),set=(param:AudioParam,v:number)=>param.setTargetAtTime(v,t,.035);
  set(this.output.gain,m.acoustic?p.level:0);for(const r of this.roomPans)set(r.node.pan,r.pan*p.width);set(this.room.gain,p.room*.22+p.distance*.30);this.space.configure(m,p.room*(.30+.28*p.distance),t);
  if(p.echo>0&&!this.echo){this.echo=this.c.createGain();this.echo.gain.value=0;this.echoDelay=this.c.createDelay(.85);this.filtered.connect(this.echoDelay).connect(this.echo).connect(this.output);}
  if(p.chorus>0&&!this.chorus){
   const c=this.c,mod=c.createDelay(.045);mod.delayTime.value=.019;
   this.chorus=c.createGain();this.chorus.gain.value=0;this.lfo=c.createOscillator();this.lfo.frequency.value=.26;
   const amount=c.createGain();amount.gain.value=.002;this.lfo.connect(amount).connect(mod.delayTime);this.lfo.start();
   this.filtered.connect(mod).connect(this.chorus).connect(this.output);
  }
  if(this.echo&&this.echoDelay){set(this.echo.gain,p.echo*.19);set(this.echoDelay.delayTime,Math.max(.08,Math.min(.8,m.delay||.32)));}
  if(this.chorus)set(this.chorus.gain,p.chorus*.16);
  for(const v of this.voices){if(v.end<=t)continue;set(v.pan.pan,notePan(v.n,p.width));set(v.filter.frequency,4200-p.felt*2350-p.distance*600);}
 }
 tune(hz:number){this.tuning=hz;}
 note(n:number,velocity:number,t=this.c.currentTime){
  this.mechanical?.on(n,velocity,t);
  if(!this.m?.acoustic||this.mix<=.001||!this.m.presence||n<21||n>108)return;
  for(const v of this.voices)if(v.end<=t){this.voices.delete(v);if(this.byKey.get(v.n)===v)this.byKey.delete(v.n);}
  const old=this.byKey.get(n);if(old)this.release(old,t,.12);
  if(this.compact&&this.voices.size>=7)return;
  if(this.voices.size>=(this.c instanceof AudioContext?12:32)){const victim=[...this.voices].find(v=>!v.down)??this.voices.values().next().value;if(victim){this.release(victim,t,.05);this.voices.delete(victim);}}
  const root=closestRoot(n),buffer=this.bank.get(root);if(!buffer)return;
  const source=this.c.createBufferSource(),gain=this.c.createGain(),pan=this.c.createStereoPanner(),filter=this.c.createBiquadFilter();
  const p=acousticParams(this.m,this.mix);
  source.buffer=buffer;source.playbackRate.value=2**((n-root)/12)*this.tuning/440;
  source.detune.value=this.mix*(n<45?.4:1.8)*Math.sin(n*2.399963);
  filter.type='lowpass';filter.frequency.value=4200-p.felt*2350-p.distance*600;filter.Q.value=.55;
  pan.pan.value=notePan(n,p.width);
  // A clearly audible but attackless soundboard layer; its level is still
  // limited by the O sensitivity, voice count, and output compressor.
  const amp=(this.compact?.24:.26)*Math.pow(velocity/127,1.25)/Math.sqrt(1+this.voices.size*.22);
  gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(amp,t+.075);
  source.connect(gain).connect(filter).connect(pan).connect(this.input);
  const start=t+.005*this.mix*(.5+.5*Math.sin(n*1.618));
  const v:Voice={n,source,gain,pan,filter,down:true,stopped:false,start,end:start+buffer.duration/source.playbackRate.value};
  this.voices.add(v);this.byKey.set(n,v);
  source.onended=()=>{this.voices.delete(v);if(this.byKey.get(n)===v)this.byKey.delete(n);source.disconnect();gain.disconnect();filter.disconnect();pan.disconnect();};
  source.start(start);
 }
 off(n:number,t=this.c.currentTime){this.mechanical?.off(n,t);const v=this.byKey.get(n);if(!v)return;v.down=false;if(!this.pedal)this.release(v,t,.32);}
 sustain(on:boolean,t=this.c.currentTime){this.mechanical?.sustain(on,t);this.pedal=on;if(!on)for(const v of this.voices)if(!v.down)this.release(v,t,.40);}
 private release(v:Voice,t:number,seconds:number,force=false){
  if((v.stopped&&!force)||v.end<=t)return;v.stopped=true;v.down=false;
  if(t<v.start){v.gain.gain.cancelScheduledValues(t);v.gain.gain.setValueAtTime(0,t);v.end=t;try{v.source.stop(t);}catch{}return;}
  v.gain.gain.cancelAndHoldAtTime(t);v.gain.gain.setTargetAtTime(0,t,seconds/6);
  v.end=Math.min(v.end,t+seconds);try{v.source.stop(v.end);}catch{}
 }
 dispose(){this.reset();this.mechanical?.dispose();this.space.dispose();this.warmth?.dispose();try{this.lfo?.stop();}catch{}this.output.disconnect();this.input.disconnect();}
 reset(t=this.c.currentTime){this.mechanical?.reset(t);this.pedal=false;for(const v of this.voices)this.release(v,t,.035,true);this.byKey.clear();}
}
export async function renderResonances(raw:PCM,events:Event[],signal:AbortSignal):Promise<PCM|null>{
 if(!events.some(e=>e.kind==='setting'&&e.morph.acoustic&&e.mix>0&&(e.morph.presence??0)>0))return null;
 signal.throwIfAborted();const c=new OfflineAudioContext(2,raw.frames,raw.rate),samples=await preloadResonances(c);
 signal.throwIfAborted();const layer=new AcousticLayer(c,samples,c.destination);
 const offset=(raw.replayOffsetMs??200)/1000;
 for(const e of compileAcousticScore(events)){
  const t=offset+e.t/1000;if(t>=raw.frames/raw.rate)break;
  if(e.kind==='setting')layer.configure(e.morph,e.mix,t);
  else if(e.kind==='on')layer.note(e.n,e.v,t);
  else if(e.kind==='off')layer.off(e.n,t);
  else if(e.kind==='pedal')layer.sustain(e.on,t);
  else layer.sustain(false,t);
 }
 const b=await c.startRendering();signal.throwIfAborted();
 const channels=[b.getChannelData(0),b.getChannelData(1)];let peak=0;for(const ch of channels)for(const x of ch)peak=Math.max(peak,Math.abs(x));
 return {rate:raw.rate,frames:raw.frames,channels,peak,replayOffsetMs:raw.replayOffsetMs};
}
