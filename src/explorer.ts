import {AcousticSpace} from './acousticSpace';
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
async function piano(c:AudioContext){
 const [data,map]=await Promise.all([asset('kw.bin').then(r=>r.arrayBuffer()),asset('kw.json').then(r=>r.json())]);
 return Promise.all(map.map(async([lo,hi,root,start,end,pos,size]:number[])=>{
  const buffer=await c.decodeAudioData(data.slice(pos,pos+size));let peak=0;
  for(let k=0;k<buffer.numberOfChannels;k++){const a=buffer.getChannelData(k);for(let i=0;i<a.length;i++)peak=Math.max(peak,Math.abs(a[i]));}
  return {lo,hi,root,start:start/44100,end:(end+1)/44100,buffer,trim:Math.min(12,.85/Math.max(.001,peak))};
 }));
}
type Voice={key:number,held:boolean,release:(fast:boolean)=>void};
function instrument(c:AudioContext,zones:Zone[],destination:AudioNode){
 const out=c.createGain(),limit=c.createDynamicsCompressor();
 out.gain.value=.65;
 limit.threshold.value=-8;limit.ratio.value=2;limit.attack.value=.003;
 out.connect(limit).connect(destination);
 const voices=new Set<Voice>();
 const positions=new Map<StereoPannerNode,number>();
 let spread=.12;
 const reflection=c.createGain(),reflectionFilter=c.createBiquadFilter();
 reflectionFilter.type='lowpass';reflectionFilter.frequency.value=4600;
 reflection.gain.value=0;
 const taps=[[.019,-.85,.55],[.031,.85,.48],[.047,-.45,.27],[.063,.45,.22]];
 for(const [seconds,side,amount] of taps){const d=c.createDelay(.1),p=c.createStereoPanner(),g=c.createGain();d.delayTime.value=seconds;p.pan.value=side;g.gain.value=amount;reflectionFilter.connect(d).connect(p).connect(g).connect(out);}
 const sourceGain=c.createGain();sourceGain.gain.value=1.25;
 const level=c.createGain(),pan=c.createStereoPanner(),tone=c.createBiquadFilter(),body=c.createBiquadFilter(),wet=c.createGain();
 tone.type='lowpass';tone.Q.value=.15;body.type='lowshelf';body.frequency.value=320;
 tone.frequency.value=9500;wet.gain.value=.12;
 const bass=c.createBiquadFilter(),clarity=c.createBiquadFilter(),softness=c.createBiquadFilter();
 bass.type='lowshelf';bass.frequency.value=95;
 clarity.type='peaking';clarity.frequency.value=310;clarity.Q.value=.85;
 softness.type='peaking';softness.frequency.value=2900;softness.Q.value=.8;
 tone.connect(body).connect(bass).connect(clarity).connect(softness).connect(sourceGain).connect(level).connect(pan).connect(out);pan.connect(wet);const space=new AcousticSpace(c,wet,out);pan.connect(reflection).connect(reflectionFilter);
 let volume=100,expression=127,pedal=false;
 function send([s,n,v]:number[]){
  if((s&15)!==1)return true; // CFX is the only voice in the new explorer.
  const op=s>>4,t=c.currentTime;
  const set=(p:AudioParam,x:number)=>p.setTargetAtTime(x,t,.014);
  if(op===11){
   if(n===7)volume=v;if(n===11)expression=v;
   if(n===7||n===11)set(level.gain,Math.max(.65,volume*expression/12700));
   if(n===10)set(pan.pan,(v-64)/64);
   // Demo tone is mapped directly from the acoustic recipe below.
   // Demo room send is mapped directly from the acoustic recipe below.
   if(n===64)pedal=v>=64;
   if(n===120||n===123||n===64&&!pedal)for(const a of voices)if(n!==64||!a.held)a.release(n===120);
  }
  if(op!==8&&op!==9)return true;
  for(const a of voices)if(a.key===n){a.held=false;if(!pedal||op===9&&v)a.release(false);}
  if(op===8||!v)return true;
  const budget=12;
  if(voices.size>=budget)([...voices].find(a=>!a.held)??voices.values().next().value!) .release(true);
  const z=zones.find(z=>z.lo<=n&&z.hi>=n);if(!z)return true;
  const src=c.createBufferSource(),filter=c.createBiquadFilter(),g=c.createGain();
  src.buffer=z.buffer;src.playbackRate.value=2**((n-z.root)/12);
  src.detune.value=0;
  // Play the natural sample decay: avoid discontinuities at sample loop boundaries.
  src.loop=false;
  const position=c.createStereoPanner();const keyPosition=Math.max(-1,Math.min(1,(n-64)/43))*(n<45?.42:1);
  position.pan.value=keyPosition*spread;positions.set(position,keyPosition);
  filter.frequency.value=10000*(.18+.82*v/127);src.connect(filter).connect(g).connect(position).connect(tone);
  g.gain.setValueAtTime(0,t).linearRampToValueAtTime(.72*z.trim*(v/127)**.85/Math.sqrt(1+voices.size*.12),t+.009);
  g.gain.setTargetAtTime(0,t+.009,5);
  const a:Voice={key:n,held:true,release(fast){
   if(!voices.delete(a))return;const now=c.currentTime;
   g.gain.cancelAndHoldAtTime(now);g.gain.setTargetAtTime(0,now,fast?.012:.065);
   try{src.stop(now+(fast?.09:.48));}catch{}
  }};
  src.onended=()=>{voices.delete(a);src.disconnect();filter.disconnect();g.disconnect();position.disconnect();positions.delete(position);};
  voices.add(a);src.start(t);src.stop(t+45);return true;
 }
 function configure(m:Morph,mix:number){
  const x=Math.max(0,Math.min(1,mix)),t=c.currentTime;
  const felt=Math.max(0,(64-m.brightness)/64),distance=m.micDistance??.3;
  bass.gain.setTargetAtTime(3.2*x,t,.08);
  clarity.gain.setTargetAtTime(-1.8*x,t,.08);
  softness.gain.setTargetAtTime(-2.6*x,t,.08);
  tone.frequency.setTargetAtTime(11000*Math.pow(0.20,x*felt)*Math.pow(.82,x*distance),t,.045);
  sourceGain.gain.setTargetAtTime(1.25*(1+.15*x*felt),t,.08);
  body.gain.setTargetAtTime(x*((m.presence??.5)-.25)*6,t,.045);
  spread=.12+x*(.58+.30*Math.abs(m.pan??.65));
  for(const [p,key] of positions)p.pan.setTargetAtTime(key*spread,t,.06);
  reflection.gain.setTargetAtTime(x*(.12+.25*distance),t,.08);
  wet.gain.setTargetAtTime(1,t,.08);
  space.configure(m,0,t);
 }
 return {send,configure,dispose(){for(const a of voices)a.release(true);limit.disconnect();space.dispose();tone.disconnect();body.disconnect();bass.disconnect();clarity.disconnect();softness.disconnect();level.disconnect();pan.disconnect();wet.disconnect();sourceGain.disconnect();reflection.disconnect();reflectionFilter.disconnect();out.disconnect()}};
}

export async function makePlayer(c:AudioContext,signal:(n:number,v:number,reply?:boolean)=>void){
 cache??=piano(c).catch(e=>{cache=undefined;throw e});
 const master=c.createGain(),limiter=c.createDynamicsCompressor();
 master.gain.value=.85;limiter.threshold.value=-12;limiter.knee.value=12;limiter.ratio.value=2.5;limiter.attack.value=.001;limiter.release.value=.15;
 
 const headroom=c.createGain();headroom.gain.value=2.2;
 const outputGuard=c.createDynamicsCompressor();outputGuard.threshold.value=-2;outputGuard.knee.value=0;outputGuard.ratio.value=20;outputGuard.attack.value=.001;outputGuard.release.value=.12;
 const meter=c.createAnalyser();meter.fftSize=2048;const meterData=new Float32Array(meter.fftSize);
 master.connect(limiter).connect(headroom).connect(outputGuard).connect(meter).connect(c.destination);
 function levels(){meter.getFloatTimeDomainData(meterData);let sum=0,peak=0;for(const v of meterData){sum+=v*v;peak=Math.max(peak,Math.abs(v));}return {rmsDb:20*Math.log10(Math.max(1e-8,Math.sqrt(sum/meterData.length))),peakDb:20*Math.log10(Math.max(1e-8,peak))};}
 const synth=instrument(c,await cache,master);
 const layer=new AcousticLayer(c,await preloadResonances(c),master,await preloadMechanics(c));
 const engine=new AcousticMidi(synth);
 let hits:Hit[]=[],cursor=0,start=0,timer=0,version=0,position=0;
 let lastTick=0,lateTicks=0,lastCalibration=0,averagePower=0,calibrationGain=2.2;
 function calibrate(now:number){if(now-lastCalibration<250)return;lastCalibration=now;const {rmsDb,peakDb}=levels();if(rmsDb< -45)return;const power=10**(rmsDb/10);averagePower=averagePower?averagePower*.85+power*.15:power;const db=10*Math.log10(averagePower);const delta=Math.max(-.5,Math.min(.5,-17-db));if(peakDb>-.8&&delta>0)return;calibrationGain=Math.max(.5,Math.min(12,calibrationGain*10**(delta/20)));headroom.gain.setTargetAtTime(calibrationGain,c.currentTime,.5);}
 let profile:Morph,mix=0;
 const pedals=new Set<number>(),keys=new Map<number,number>();
 function configure(m:Morph,x:number){profile=m;mix=x;engine.configure({...m,arp:'off'},x);synth.configure(m,x);layer.configure(m,x*.55);if(timer)configureAir({...m,air:x>0?m.air:0,airLevel:(m.airLevel??.32)*x})}
 function clear(){layer.reset();engine.panic();keys.clear();pedals.clear();silence()}
 function pause(){
  if(timer)position=performance.now()-start;
  clearInterval(timer);timer=0;clear();
 }
 function tick(){
  const now=performance.now();if(lastTick&&now-lastTick>45)lateTicks++;lastTick=now;
  calibrate(now);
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
 return {configure,pause,play,diagnostics:()=>({lateTicks,limiterReduction:limiter.reduction,...levels(),makeupDb:20*Math.log10(calibrationGain)}),async load(source:string|File){
  const id=++version;pause();
  if(typeof source!=='string'&&source.size>4194304)throw Error('Fichier trop lourd. Maximum 4 Mo.');
  const data=typeof source==='string'?await (await asset(source+'.mid')).arrayBuffer():await source.arrayBuffer();
  if(id!==version)return;
  hits=readMidi(new Uint8Array(data));position=cursor=0;play();
 },dispose(){version++;pause();layer.dispose();synth.dispose();master.disconnect();limiter.disconnect();headroom.disconnect();outputGuard.disconnect();meter.disconnect()}};
}

