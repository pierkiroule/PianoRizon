import {AcousticSpace} from './acousticSpace.ts';
import {unit,type Morph} from './morph.ts';
import type {Event} from './score.ts';
import type {PCM} from './edition.ts';

const urls=[
 new URL('./vivarium/rel16.wav',import.meta.url),new URL('./vivarium/rel28.wav',import.meta.url),
 new URL('./vivarium/rel40.wav',import.meta.url),new URL('./vivarium/rel52.wav',import.meta.url),
 new URL('./vivarium/rel64.wav',import.meta.url),new URL('./vivarium/rel76.wav',import.meta.url),
 new URL('./vivarium/pedalD1.wav',import.meta.url),new URL('./vivarium/pedalU1.wav',import.meta.url)
];
export type MechanicalSample={buffer:AudioBuffer;offset:number};
let cached:Promise<MechanicalSample[]>|undefined;
export function preloadMechanics(c:BaseAudioContext){
 cached??=Promise.all(urls.map(async url=>{
  const r=await fetch(url);if(!r.ok)throw Error('Banque mécanique indisponible.');
  const buffer=await c.decodeAudioData(await r.arrayBuffer()),a=buffer.getChannelData(0),hop=Math.max(1,Math.round(buffer.sampleRate*.005));
  let max=0;const energy:number[]=[];
  for(let i=0;i<a.length;i+=hop){let e=0;for(let j=i;j<Math.min(i+hop,a.length);j++)e+=a[j]**2;energy.push(Math.sqrt(e/hop));max=Math.max(max,energy.at(-1)!);}
  const start=Math.max(0,energy.findIndex(e=>e>max*.12)-1)*hop/buffer.sampleRate;
  return {buffer,offset:start};
 })).catch(e=>{cached=undefined;throw e;});
 return cached;
}
export function mechanicalKey(n:number){return Math.max(0,Math.min(5,Math.round((n-36)/12)));}
export class MechanicalGesture {
 held=new Map<number,number>();pedal=false;lastPedal=-Infinity;
 on(n:number,v:number){if(n<21||n>108||v<=0)return false;this.held.set(n,v);return true;}
 off(n:number){const v=this.held.get(n);this.held.delete(n);return v;}
 sustain(on:boolean,t:number){if(this.pedal===on)return false;this.pedal=on;if(t-this.lastPedal<.06)return false;this.lastPedal=t;return true;}
 reset(){this.held.clear();this.pedal=false;this.lastPedal=-Infinity;}
}
type Playing={source:AudioBufferSourceNode;gain:GainNode;end:number};
export class MechanicsLayer {
 readonly gesture=new MechanicalGesture();
 private bus:GainNode;private output:GainNode;private space:AcousticSpace;
 private playing=new Set<Playing>();private m?:Morph;private mix=0;private serial=0;
 private c:BaseAudioContext;private samples:MechanicalSample[];
 constructor(c:BaseAudioContext,samples:MechanicalSample[],destination:AudioNode){
  this.c=c;this.samples=samples;
  this.bus=c.createGain();this.output=c.createGain();this.output.gain.value=0;
  this.bus.connect(this.output);this.space=new AcousticSpace(c,this.bus,this.output);
  const guard=c.createDynamicsCompressor();guard.threshold.value=-24;guard.ratio.value=4;guard.attack.value=.003;guard.release.value=.09;
  this.output.connect(guard).connect(destination);
 }
 configure(m:Morph,mix:number,t=this.c.currentTime){
  this.m=m;this.mix=mix;
  const x=m.acoustic?unit(mix)*unit(m.mechanics??0):0;
  const distance=unit(m.micDistance??.3),budget=1/(1+.40*unit(m.reverb/127)+.30*unit(m.presence??.5));
  this.output.gain.setTargetAtTime(x*(1-.65*distance)*budget,t,.025);
  this.space.configure(m,x>0?unit(m.reverb/127)*(.22+.30*distance):0,t);
 }
 private play(i:number,v:number,t:number,n:number,attack=false){
  if(!this.m?.acoustic||this.mix<=.001||!this.m.mechanics)return;
  const sample=this.samples[i];if(!sample)return;
  for(const voice of this.playing)if(voice.end<=t)this.playing.delete(voice);
  if(this.playing.size>=14){const old=this.playing.values().next().value!;old.gain.gain.setTargetAtTime(0,t,.006);try{old.source.stop(t+.025)}catch{}this.playing.delete(old);}
  const source=this.c.createBufferSource(),g=this.c.createGain(),hp=this.c.createBiquadFilter(),lp=this.c.createBiquadFilter(),pan=this.c.createStereoPanner();
  const pedal=i>=6,width=unit(Math.abs(this.m.pan??.7)),distance=unit(this.m.micDistance??.3);
  source.buffer=sample.buffer;source.playbackRate.value=.965+((++this.serial*7)%11)*.007;
  // Release recordings also provide a short, filtered, non-pitched contact
  // transient for simulated key presses. No tonal piano attacks are loaded.
  hp.type='highpass';hp.frequency.value=pedal?115:attack?900:430;
  lp.type='lowpass';lp.frequency.value=(pedal?2600:4400)-distance*1100;lp.Q.value=.5;
  pan.pan.value=pedal?.04*width:Math.tanh((n-63)/22)*.70*width;
  const duration=Math.min(sample.buffer.duration-sample.offset,pedal?.48:attack?.045:.19)/source.playbackRate.value;
  if(duration<=.008)return;
  const amp=(pedal?.14:attack?.039:.078)*(.22+.78*Math.pow(unit(v/127),.85))/Math.sqrt(1+this.playing.size*.3);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+.003);g.gain.setValueAtTime(amp,t+duration*.48);g.gain.linearRampToValueAtTime(0,t+duration);
  source.connect(hp).connect(lp).connect(g).connect(pan).connect(this.bus);
  const voice={source,gain:g,end:t+duration};this.playing.add(voice);
  source.onended=()=>{this.playing.delete(voice);source.disconnect();hp.disconnect();lp.disconnect();g.disconnect();pan.disconnect();};
  source.start(t,sample.offset,duration*source.playbackRate.value);
 }
 on(n:number,v:number,t=this.c.currentTime){if(this.gesture.on(n,v))this.play(mechanicalKey(n),v,t,n,true);}
 off(n:number,t=this.c.currentTime){const v=this.gesture.off(n);if(v!==undefined)this.play(mechanicalKey(n),v*(this.gesture.pedal?.65:1),t,n);}
 sustain(on:boolean,t=this.c.currentTime){if(this.gesture.sustain(on,t))this.play(on?6:7,87,t,60);}
 reset(t=this.c.currentTime){this.gesture.reset();for(const voice of this.playing){if(voice.end<=t)continue;voice.gain.gain.cancelScheduledValues(t);voice.gain.gain.setTargetAtTime(0,t,.008);try{voice.source.stop(t+.035)}catch{}}this.playing.clear();}
 dispose(){this.reset();this.space.dispose();this.output.disconnect();this.bus.disconnect();}
}
export async function renderMechanics(raw:PCM,events:Event[],signal:AbortSignal):Promise<PCM|null>{
 if(!events.some(e=>e.kind==='setting'&&e.morph.acoustic&&e.mix>0&&(e.morph.mechanics??0)>0))return null;
 const c=new OfflineAudioContext(2,raw.frames,raw.rate),samples=await preloadMechanics(c);signal.throwIfAborted();
 const layer=new MechanicsLayer(c,samples,c.destination),offset=(raw.replayOffsetMs??200)/1000;
 for(const e of events){const t=offset+e.t/1000;if(t>=raw.frames/raw.rate)break;
  if(e.kind==='setting')layer.configure(e.morph,e.mix,t);
  else if(e.kind==='on')layer.on(e.n,e.v,t);
  else if(e.kind==='off')layer.off(e.n,t);
  else if(e.kind==='pedal')layer.sustain(e.on,t);
  else layer.gesture.reset(); // natural recorded decay over the end of the take
 }
 const b=await c.startRendering();signal.throwIfAborted();const channels=[b.getChannelData(0),b.getChannelData(1)];let peak=0;for(const ch of channels)for(const x of ch)peak=Math.max(peak,Math.abs(x));
 return {rate:raw.rate,frames:raw.frames,channels,peak,replayOffsetMs:raw.replayOffsetMs};
}
