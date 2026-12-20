import {roomImpulse,roomKind,type RoomKind} from './acousticSpace';
import {demoVoicing} from './demoVoicing';
import {StudioTexture,studioTextureParams} from './studioTexture';
import {preloadMechanics} from './mechanics';
import {AcousticLayer,preloadResonances} from './acousticLayer';
import {AcousticMidi} from './acousticMidi';
import type {Morph} from './morph';
import {readMidi,type Hit} from './demoMidi';
import {airNote,airRelease,airPedal,silence,configureAir} from './air';

async function asset(name:string){
 const r=await fetch('./explorer/'+name);
 if(!r.ok)throw Error('Téléchargement impossible. Vérifie ta connexion.');
 return r;
}
type Zone={lo:number,hi:number,root:number,start:number,end:number,buffer:AudioBuffer,trim:number};
let cache:Promise<Zone[]>|undefined;
export async function piano(c:BaseAudioContext){
 const [data,map]=await Promise.all([asset('kw.bin').then(r=>r.arrayBuffer()),asset('kw.json').then(r=>r.json())]);
 return Promise.all(map.map(async([lo,hi,root,start,end,pos,size]:number[])=>{
  const buffer=await c.decodeAudioData(data.slice(pos,pos+size));let peak=0;
  for(let k=0;k<buffer.numberOfChannels;k++){const a=buffer.getChannelData(k);for(let i=0;i<a.length;i++)peak=Math.max(peak,Math.abs(a[i]));}
  return {lo,hi,root,start:start/44100,end:(end+1)/44100,buffer,trim:Math.min(12,.85/Math.max(.001,peak))};
 }));
}
type Voice={key:number,held:boolean,release:(fast:boolean,t:number)=>void};
// Explicit energy normalization: the diffuse room is audible and bounded, rather
// than depending on browser-specific convolver normalization. One active room;
// old rooms fade out after a change, and no convolution runs during dry playback.
class DemoRoom{
 private lanes=new Map<RoomKind,{send:GainNode;conv:ConvolverNode;return:GainNode;timer?:ReturnType<typeof setTimeout>}>();
 constructor(private c:BaseAudioContext,private input:AudioNode,private out:AudioNode){}
 configure(m:Morph,amount:number,t:number){
  const kind=roomKind(m);
  if(amount>.0001&&!this.lanes.has(kind)){
   const send=this.c.createGain(),conv=this.c.createConvolver(),returnGain=this.c.createGain();
   const impulse=roomImpulse(this.c,kind);
   for(let ch=0;ch<impulse.numberOfChannels;ch++){
    const a=impulse.getChannelData(ch);let total=0;for(const sample of a)total+=sample*sample;
    const gain=.80/Math.sqrt(Math.max(1e-8,total));for(let i=0;i<a.length;i++)a[i]*=gain;
   }
   conv.normalize=false;conv.buffer=impulse;send.gain.value=1;returnGain.gain.value=0;
   this.input.connect(send).connect(conv).connect(returnGain).connect(this.out);
   this.lanes.set(kind,{send,conv,return:returnGain});
  }
  for(const [id,lane] of this.lanes){
   const active=id===kind&&amount>.0001;
   lane.return.gain.setTargetAtTime(active?amount:0,t,.045);
   if(active){clearTimeout(lane.timer);lane.timer=undefined;}
   else if(this.c instanceof AudioContext&&!lane.timer)lane.timer=setTimeout(()=>{
    this.input.disconnect(lane.send);lane.send.disconnect();lane.conv.disconnect();lane.return.disconnect();this.lanes.delete(id);
   },300);
  }
 }
 dispose(){for(const lane of this.lanes.values()){
  clearTimeout(lane.timer);this.input.disconnect(lane.send);lane.send.disconnect();lane.conv.disconnect();lane.return.disconnect();
 }this.lanes.clear();}
}
export function instrument(c:BaseAudioContext,zones:Zone[],destination:AudioNode){
 const out=c.createGain();out.gain.value=.78;out.connect(destination);
 const voices=new Set<Voice>();
 const positions=new Map<StereoPannerNode,number>();
 let texture:ReturnType<typeof studioTextureParams>|undefined;
 let spread=.16;
 const reflection=c.createGain(),reflectionFilter=c.createBiquadFilter();
 reflectionFilter.type='lowpass';reflectionFilter.frequency.value=4700;
 reflection.gain.value=0;
 const taps=[[.019,-.85,.55],[.031,.85,.48],[.047,-.45,.27],[.063,.45,.22]];
 for(const [seconds,side,amount] of taps){const d=c.createDelay(.1),p=c.createStereoPanner(),g=c.createGain();d.delayTime.value=seconds;p.pan.value=side;g.gain.value=amount;reflectionFilter.connect(d).connect(p).connect(g).connect(out);}
 const level=c.createGain(),pan=c.createStereoPanner(),tone=c.createBiquadFilter(),body=c.createBiquadFilter();
 tone.type='lowpass';tone.Q.value=.707;
 tone.frequency.value=20000;
 const bass=c.createBiquadFilter(),middle=c.createBiquadFilter(),presence=c.createBiquadFilter(),air=c.createBiquadFilter();
 bass.type='lowshelf';bass.frequency.value=100;
 body.type='peaking';body.frequency.value=260;body.Q.value=.75;
 middle.type='peaking';middle.frequency.value=700;middle.Q.value=.75;
 presence.type='peaking';presence.frequency.value=2400;presence.Q.value=.9;
 air.type='highshelf';air.frequency.value=4200;
 const rack=new StudioTexture(c,pan);
 tone.connect(bass).connect(body).connect(middle).connect(presence).connect(air).connect(level).connect(rack.input);pan.connect(out);
 const hp=c.createBiquadFilter(),lp=c.createBiquadFilter();hp.type='highpass';hp.frequency.value=160;lp.type='lowpass';lp.frequency.value=5200;
 pan.connect(hp).connect(lp);const space=new DemoRoom(c,lp,out);pan.connect(reflection).connect(reflectionFilter);
 let volume=100,expression=127,pedal=false;
 function send([s,n,v]:number[],t=c.currentTime){
  if((s&15)!==1)return true; // CFX is the only voice in the new explorer.
  const op=s>>4;
  const set=(p:AudioParam,x:number)=>p.setTargetAtTime(x,t,.014);
  if(op===11){
   if(n===7)volume=v;if(n===11)expression=v;
   if(n===7||n===11)set(level.gain,Math.max(.65,volume*expression/12700));
   if(n===10)set(pan.pan,(v-64)/64);
   // Demo tone is mapped directly from the acoustic recipe below.
   // Demo room send is mapped directly from the acoustic recipe below.
   if(n===64)pedal=v>=64;
   if(n===120||n===123||n===64&&!pedal)for(const a of voices)if(n!==64||!a.held)a.release(n===120,t);
  }
  if(op!==8&&op!==9)return true;
  for(const a of voices)if(a.key===n){a.held=false;if(!pedal||op===9&&v)a.release(false,t);}
  if(op===8||!v)return true;
  const budget=12;
  if(voices.size>=budget)([...voices].find(a=>!a.held)??voices.values().next().value!).release(true,t);
  const z=zones.find(z=>z.lo<=n&&z.hi>=n);if(!z)return true;
  const src=c.createBufferSource(),filter=c.createBiquadFilter(),g=c.createGain();
  src.buffer=z.buffer;src.playbackRate.value=2**((n-z.root)/12);
  src.detune.value=0;
  // Play the natural sample decay: avoid discontinuities at sample loop boundaries.
  src.loop=false;
  const position=c.createStereoPanner();const keyPosition=Math.max(-1,Math.min(1,(n-64)/43))*(n<45?.42:1);
  position.pan.value=keyPosition*spread;positions.set(position,keyPosition);
  const hammer=texture?.hammer??1,attack=.009+((texture?.attack??.009)-.009)*(1-.20*v/127);
  const cutoff=10000*(.18+.82*v/127)*hammer;
  filter.frequency.setValueAtTime(attack>.023?cutoff*.60:cutoff,t);
  if(attack>.023)filter.frequency.setTargetAtTime(cutoff,t+.006,attack*.48);
  src.connect(filter).connect(g).connect(position).connect(tone);
  const amplitude=.72*z.trim*(v/127)**.85/Math.sqrt(1+voices.size*.12);
  g.gain.setValueAtTime(0,t);
  if(attack>.023)g.gain.linearRampToValueAtTime(amplitude*.25,t+attack*.48);
  g.gain.linearRampToValueAtTime(amplitude,t+attack);g.gain.setTargetAtTime(0,t+attack,5);
  const a:Voice={key:n,held:true,release(fast,now){
   if(!voices.delete(a))return;
   const release=fast?.012:texture?.release??.065;
   g.gain.cancelAndHoldAtTime(now);g.gain.setTargetAtTime(0,now,release);
   try{src.stop(now+(fast?.09:release*7.4));}catch{}
  }};
  src.onended=()=>{voices.delete(a);src.disconnect();filter.disconnect();g.disconnect();position.disconnect();positions.delete(position);};
  voices.add(a);src.start(t);src.stop(t+45);return true;
 }
 function configure(m:Morph,mix:number,t=c.currentTime){
  texture=studioTextureParams(m,mix);rack.configure(m,mix,t);
  const v=demoVoicing(m,mix),set=(param:AudioParam,value:number)=>param.setTargetAtTime(value,t,.045);
  set(bass.gain,v.bass);set(body.gain,v.low);set(middle.gain,v.mid);set(presence.gain,v.presence);set(air.gain,v.air);
  set(tone.frequency,v.cutoff);set(out.gain,.78*v.trim);
  spread=v.width;for(const [p,key] of positions)set(p.pan,key*spread);
  set(reflection.gain,v.reflection);space.configure(m,v.room,t);
 }
 return {send,configure,dispose(){for(const a of voices)a.release(true,c.currentTime);space.dispose();rack.dispose();tone.disconnect();bass.disconnect();body.disconnect();middle.disconnect();presence.disconnect();air.disconnect();level.disconnect();pan.disconnect();hp.disconnect();lp.disconnect();reflection.disconnect();reflectionFilter.disconnect();out.disconnect()}};
}

// Musical bus compression with fixed makeup, followed by a fast peak compressor
// and an independent soft ceiling. No time-varying levelling of quiet passages.
export function demoOutput(c:BaseAudioContext,destination:AudioNode){
 const pianoBus=c.createGain(),master=c.createGain(),limiter=c.createDynamicsCompressor(),headroom=c.createGain(),peakLimiter=c.createDynamicsCompressor(),scale=c.createGain(),guard=c.createWaveShaper();
 limiter.threshold.value=-16;limiter.knee.value=16;limiter.ratio.value=3.0;limiter.attack.value=.004;limiter.release.value=.19;
 headroom.gain.value=3.0;scale.gain.value=.25;
 peakLimiter.threshold.value=-3;peakLimiter.knee.value=3;peakLimiter.ratio.value=12;peakLimiter.attack.value=.001;peakLimiter.release.value=.085;
 guard.curve=Float32Array.from({length:4097},(_,i)=>{const a=(i-2048)/512,v=Math.abs(a);return v<=.82?a:Math.sign(a)*(.82+.10*Math.tanh((v-.82)/.10));});
 guard.oversample='2x';
 pianoBus.connect(master);master.connect(limiter).connect(headroom).connect(peakLimiter).connect(scale).connect(guard).connect(destination);
 return {pianoBus,master,limiter,headroom,guard,configure(m:Morph,mix:number,t=c.currentTime){pianoBus.gain.setTargetAtTime(studioTextureParams(m,mix).trim,t,.06)},dispose(){pianoBus.disconnect();master.disconnect();limiter.disconnect();headroom.disconnect();peakLimiter.disconnect();scale.disconnect();guard.disconnect();}};
}

export async function makePlayer(c:AudioContext,signal:(n:number,v:number,reply?:boolean)=>void){
 cache??=piano(c).catch(e=>{cache=undefined;throw e});
 const splitter=c.createChannelSplitter(2),left=c.createAnalyser(),right=c.createAnalyser();
 left.fftSize=right.fftSize=2048;const leftData=new Float32Array(left.fftSize),rightData=new Float32Array(right.fftSize);
 const output=demoOutput(c,c.destination),{master,limiter,headroom,guard}=output;
 guard.connect(splitter);splitter.connect(left,0);splitter.connect(right,1);
 function levels(){left.getFloatTimeDomainData(leftData);right.getFloatTimeDomainData(rightData);let sum=0,peak=0;for(let i=0;i<leftData.length;i++){
  const l=leftData[i],r=rightData[i];sum+=(l*l+r*r)*.5;peak=Math.max(peak,Math.abs(l),Math.abs(r));
 }return {rmsDb:20*Math.log10(Math.max(1e-8,Math.sqrt(sum/leftData.length))),peakDb:20*Math.log10(Math.max(1e-8,peak))};}
 const synth=instrument(c,await cache,output.pianoBus);
 const layer=new AcousticLayer(c,await preloadResonances(c),output.pianoBus,await preloadMechanics(c));
 const engine=new AcousticMidi(synth);
 let hits:Hit[]=[],cursor=0,start=0,timer=0,version=0,position=0;
 let lastTick=0,lateTicks=0;
 let profile:Morph,mix=0;
 const pedals=new Set<number>(),keys=new Map<number,number>();
 function configure(m:Morph,x:number){profile=m;mix=x;output.configure(m,x);engine.configure({...m,arp:'off'},x);synth.configure(m,x);layer.configure({...m,reverb:0,micDistance:0},x*.90);if(timer)configureAir({...m,air:x>0?m.air:0,airLevel:(m.airLevel??.32)*x},master)}
 function clear(){layer.reset();engine.panic();keys.clear();pedals.clear();silence()}
 function pause(){
  if(timer)position=performance.now()-start;
  clearInterval(timer);timer=0;clear();
 }
 function tick(){
  const now=performance.now();if(lastTick&&now-lastTick>45)lateTicks++;lastTick=now;
  const elapsed=now-start;
  while(cursor<hits.length&&hits[cursor].time<=elapsed){
   const {ch,n,v}=hits[cursor++];
   if(n===-1){if(v>=64)pedals.add(ch);else pedals.delete(ch);engine.sustain(!!pedals.size);layer.sustain(!!pedals.size);airPedal(!!pedals.size)}
   else if(v){keys.set(n,ch);engine.on(n,v);layer.note(n,v);signal(n,v);airNote(n,v)}
   else if(keys.get(n)===ch){keys.delete(n);engine.off(n);layer.off(n);airRelease(n)}
  }
  if(elapsed>hits.at(-1)!.time+1200){clear();cursor=0;start=performance.now();configure(profile,mix)}
 }
 function play(){
  if(timer||!hits.length)return;
  void c.resume();start=performance.now()-position;
  lastTick=0;lateTicks=0;timer=window.setInterval(tick,12);configure(profile,mix);
  for(let i=0;i<cursor;i++)if(hits[i].n===-1){const {ch,v}=hits[i];if(v>=64)pedals.add(ch);else pedals.delete(ch)}
  engine.sustain(!!pedals.size);layer.sustain(!!pedals.size);airPedal(!!pedals.size);tick();
 }
 return {configure,pause,play,diagnostics:()=>({lateTicks,limiterReduction:limiter.reduction,...levels(),makeupDb:20*Math.log10(headroom.gain.value)}),async load(source:string|File){
  const id=++version;pause();
  if(typeof source!=='string'&&source.size>4194304)throw Error('Fichier trop lourd. Maximum 4 Mo.');
  const data=typeof source==='string'?await (await asset(source+'.mid')).arrayBuffer():await source.arrayBuffer();
  if(id!==version)return;
  hits=readMidi(new Uint8Array(data));position=cursor=0;play();
 },dispose(){version++;pause();layer.dispose();synth.dispose();output.dispose();splitter.disconnect();left.disconnect();right.disconnect()}};
}

