import type {Morph} from './morph.ts';
import type {PCM} from './edition.ts';
import type {Event} from './score.ts';
import {Roundness} from './roundness.ts';

const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,Number.isFinite(v)?v:lo));
// tube blend, drive, parallel body, attack (s), hammer cutoff fraction, release constant (s), finishing shelf dB, demo trim dB
const signatures:Record<string,[number,number,number,number,number,number,number,number]>={
 felt:     [.64,3.8,.34,.056,.46,.115,-4.5,-4.4],
 cinema:   [.72,4.2,.46,.014,.85,.115,-1.7,-5.3],
 dream:    [.34,2.4,.28,.009,1.10,.080,0,-3.8],
 noir:     [.62,3.7,.34,.064,.39,.135,-5.0,-4.1],
 vintage:  [.82,4.8,.42,.032,.66,.105,-3.3,-5.0],
 ether:    [.54,3.1,.37,.017,.76,.130,-1.8,-5.0],
 archipel: [.52,3.2,.36,.027,.69,.165,-2.5,-3.8],
 pluie:    [.50,3.0,.38,.015,.92,.150,-.4,-5.2],
};
export function studioTextureParams(m:Morph,mix:number){
 const x=m.acoustic?clamp(mix,0,1):0,body=clamp(m.presence??.5,0,1),b=clamp(m.brightness,0,127);
 const [tube,drive,parallel,attack,hammer,release,finish,trim]=signatures[m.id]??[.53,3.1,.34,.017,.8,.115,-1.5,-3.2];
 return {x,tube:x*tube,drive,parallel:x*parallel*(.65+.70*body),
  attack:.009+x*(attack-.009),hammer:1+x*(clamp(hammer*(.85+.30*b/64),.33,1.22)-1),
  release:.065+x*(release-.065),finish:x*finish,trim:10**(x*trim/20)};
}
// Explicit asymmetric transfer, with unity slope around silence and bounded
// output. The positive/negative curvature generates even as well as odd
// harmonics, unlike simply clipping the master. The graph removes its DC.
export function tubeTransfer(x:number){
 const bias=.26,zero=Math.tanh(bias);
 return (Math.tanh(x+bias)-zero)/(1-zero*zero);
}
export const TEXTURE_LATENCY=.006;
export class StudioTexture {
 readonly input:GainNode;
 private clean:GainNode;private tube:GainNode;private push:GainNode;private body:GainNode;private finish:BiquadFilterNode;
 private nodes:AudioNode[]=[];private c:BaseAudioContext;private warmth:Roundness;
 constructor(c:BaseAudioContext,destination:AudioNode){
  this.c=c;
  const keep=<T extends AudioNode>(n:T)=>{this.nodes.push(n);return n;};
  const delay=()=>{const d=keep(c.createDelay(.025));d.delayTime.value=TEXTURE_LATENCY;return d;};
  const filter=(type:BiquadFilterType,hz:number)=>{const f=keep(c.createBiquadFilter());f.type=type;f.frequency.value=hz;f.Q.value=.707;return f;};
  this.input=keep(c.createGain());
  const sum=keep(c.createGain());this.finish=filter('highshelf',2100);
  this.warmth=new Roundness(c,destination);
  sum.connect(this.finish).connect(this.warmth.input);
  this.clean=keep(c.createGain());this.clean.gain.value=1;
  this.input.connect(delay()).connect(this.clean).connect(sum);
  // A low-mid focused valve/tape-style parallel path, not a distorted full mix.
  const shaper=keep(c.createWaveShaper());
  shaper.curve=Float32Array.from({length:4097},(_,i)=>tubeTransfer((i-2048)/512));
  shaper.oversample='2x';
  this.push=keep(c.createGain());this.push.gain.value=.25;
  this.tube=keep(c.createGain());this.tube.gain.value=0;
  this.input.connect(filter('highpass',115)).connect(this.push).connect(shaper)
   .connect(filter('highpass',58)).connect(filter('lowpass',4600)).connect(delay()).connect(this.tube).connect(sum);
  // Body compression is band-limited: reinforce quiet tone and decay without
  // flattening the hammer attack, deep sub-bass or harsh top end.
  const comp=keep(c.createDynamicsCompressor());
  comp.threshold.value=-27;comp.knee.value=18;comp.ratio.value=5;comp.attack.value=.013;comp.release.value=.17;
  this.body=keep(c.createGain());this.body.gain.value=0;
  // DynamicsCompressor's six-ms pre-delay is matched by the direct path.
  this.input.connect(filter('highpass',95)).connect(filter('lowpass',1900)).connect(comp).connect(this.body).connect(sum);
 }
 configure(m:Morph,mix:number,t=this.c.currentTime){
  const p=studioTextureParams(m,mix),set=(param:AudioParam,v:number)=>param.setTargetAtTime(v,t,.04);
  const tube=p.tube*.45,drive=Math.min(2.2,p.drive),body=p.parallel*.70;
  set(this.clean.gain,1-.48*tube-.26*body);
  set(this.push.gain,.25*drive);set(this.tube.gain,tube/drive);
  set(this.body.gain,body*2.15);set(this.finish.gain,p.finish);this.warmth.configure(m,mix,t);
 }
 dispose(){this.warmth.dispose();for(const node of this.nodes)node.disconnect();this.nodes=[];}
}
// The gentle studio rack processes an actual USB recording offline. Align its
// fixed clean-path latency, match global RMS conservatively, and leave the
// original capture intact. No live USB monitor or feedback loop is opened.
export async function renderStudioTexture(raw:PCM,events:Event[],signal:AbortSignal):Promise<PCM>{
 if(!events.some(e=>e.kind==='setting'&&e.morph.acoustic&&e.mix>0))return raw;
 signal.throwIfAborted();if(raw.peak>=.9999)throw Error("Capture saturée : baisse le niveau USB puis recapture.");
 const n=raw.channels.length,shift=Math.round(raw.rate*TEXTURE_LATENCY);
 const c=new OfflineAudioContext(n,raw.frames+shift,raw.rate),buffer=c.createBuffer(n,raw.frames,raw.rate);
 raw.channels.forEach((ch,k)=>buffer.copyToChannel(ch,k));
 const source=c.createBufferSource(),rack=new StudioTexture(c,c.destination);source.buffer=buffer;source.connect(rack.input);
 for(const e of events)if(e.kind==='setting'){
  const t=((raw.replayOffsetMs??200)+e.t)/1000;if(t>=raw.frames/raw.rate)break;
  // For the first setting include the natural capture pre-roll, so its first
  // attack already has the intended texture.
  rack.configure(e.morph,e.mix,e.t===0?0:t);
 }
 source.start();const rendered=await c.startRendering();signal.throwIfAborted();
 const channels=Array.from({length:n},(_,k)=>rendered.getChannelData(k).slice(shift,shift+raw.frames));
 let a=0,b=0,peak=0;
 for(let k=0;k<n;k++)for(let i=0;i<raw.frames;i++){const y=channels[k][i];if(!Number.isFinite(y))throw Error('Texture audio invalide.');peak=Math.max(peak,Math.abs(y));if(i%4===0){a+=raw.channels[k][i]**2;b+=y*y;}}
 const gain=Math.min(1.6,Math.sqrt(a/Math.max(1e-20,b)),.86/Math.max(1e-12,peak));
 for(const ch of channels)for(let i=0;i<ch.length;i++)ch[i]*=gain;
 return {...raw,channels,peak:peak*gain};
}
