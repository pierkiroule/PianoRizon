import {preloadMechanics} from './mechanics';
import {AcousticLayer,preloadResonances} from './acousticLayer';
import {NativeMorph} from './nativeMorph';
import type {Morph} from './morph';
import {readMidi,type Hit} from './demoMidi';
import {auxOutput,airNote,airRelease,airPedal,silence,configureAir} from './air';

async function asset(name:string){
 const r=await fetch('./explorer/'+name);
 if(!r.ok)throw Error('Téléchargement impossible. Vérifie ta connexion.');
 return r;
}
type Zone={lo:number,hi:number,root:number,start:number,end:number,buffer:AudioBuffer};
let cache:Promise<Zone[]>|undefined;
async function piano(c:AudioContext){
 const [data,map]=await Promise.all([asset('kw.bin').then(r=>r.arrayBuffer()),asset('kw.json').then(r=>r.json())]);
 return Promise.all(map.map(async([lo,hi,root,start,end,pos,size]:number[])=>({
  lo,hi,root,start:start/44100,end:(end+1)/44100,buffer:await c.decodeAudioData(data.slice(pos,pos+size))
 }))) as Promise<Zone[]>;
}
type Voice={key:number,held:boolean,release:(fast:boolean)=>void};
function instrument(c:AudioContext,zones:Zone[]){
 const out=c.createGain(),limit=c.createDynamicsCompressor(),room=c.createConvolver();
 const ir=c.createBuffer(2,Math.floor(c.sampleRate*2.7),c.sampleRate);
 for(let k=0;k<2;k++){
  const data=ir.getChannelData(k);
  for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(1-i/data.length)**3;
 }
 room.buffer=ir;room.connect(out);out.gain.value=.5;
 limit.threshold.value=-12;limit.ratio.value=8;limit.attack.value=.003;
 out.connect(limit).connect(c.destination);
 const voices=new Set<Voice>();
 const channels=Array.from({length:16},()=>{
  const level=c.createGain(),pan=c.createStereoPanner(),tone=c.createBiquadFilter(),wet=c.createGain();
  tone.frequency.value=9500;wet.gain.value=.12;
  tone.connect(level).connect(pan).connect(out);pan.connect(wet).connect(room);
  return {level,pan,tone,wet,volume:100,expression:127,program:0,lsb:0,pedal:false,chorus:0};
 });
 function send([s,n,v]:number[]){
  const ch=s&15,b=channels[ch],op=s>>4,t=c.currentTime,key=128*ch+n;
  const set=(p:AudioParam,x:number)=>p.setTargetAtTime(x,t,.014);
  if(op===12)b.program=n;
  if(op===11){
   if(n===32)b.lsb=v;
   if(n===7)b.volume=v;
   if(n===11)b.expression=v;
   if(n===7||n===11)set(b.level.gain,b.volume*b.expression/14500);
   if(n===10)set(b.pan.pan,(v-64)/64);
   if(n===74)set(b.tone.frequency,450*2**(v/17));
   if(n===91)set(b.wet.gain,v/145);
   if(n===93)b.chorus=v;
   if(n===64)b.pedal=v>=64;
   if(n===120||n===123||n===64&&!b.pedal)for(const a of voices)
    if((a.key>>7)===ch&&(n!==64||!a.held))a.release(n===120);
  }
  if(op!==8&&op!==9)return true;
  for(const a of voices)if(a.key===key){a.held=false;if(!b.pedal||op===9&&v)a.release(false)}
  if(op===8||!v)return true;
  if(voices.size>=96)voices.values().next().value!.release(true);
  const g=c.createGain(),p=b.program;
  g.connect(b.tone);
  const sources:AudioScheduledSourceNode[]=[];
  const strings=p===48,organ=p===16||p===19;
  const attack=strings?.19:organ?.026:.004;
  let amp=(v/127)**1.35;
  if(p<=1){
   const z=zones.find(z=>z.lo<=n&&z.hi>=n);if(!z)return true;
   const src=c.createBufferSource(),filter=c.createBiquadFilter();
   src.buffer=z.buffer;src.playbackRate.value=2**((n-z.root)/12);
   if(z.end){src.loop=true;src.loopStart=z.start;src.loopEnd=z.end}
   filter.frequency.value=(p===1?15000:b.lsb===6?5100:10000)*(.18+.82*v/127);
   src.connect(filter).connect(g);sources.push(src);amp*=1.6;
  }else{
   const ratios=strings?[1,1.005,2]:organ?[1,2,p===19?3:4]:p===11?[1,4.01]:p===5?[1,2,5.02]:p===6?[1,2,3,4]:[1,2,3];
   ratios.forEach((r,i)=>{
    const osc=c.createOscillator(),part=c.createGain();
    osc.type=strings?'sawtooth':p===6?'triangle':'sine';
    osc.frequency.value=440*2**((n-69)/12)*r;osc.detune.value=i?b.chorus*.07:0;
    part.gain.value=i?(strings&&i===1?.7:.36/i):1;
    if(i&&!strings&&!organ)part.gain.setTargetAtTime(0,t,p===11?.4:.18);
    osc.connect(part).connect(g);sources.push(osc);
   });
   amp*=strings?.074:organ?.14:.24;
  }
  g.gain.setValueAtTime(0,t).linearRampToValueAtTime(amp,t+attack);
  if(!strings&&!organ)g.gain.setTargetAtTime(0,t+attack,p<=1?7:p===6?.47:1.55);
  const a:Voice={key,held:true,release(fast){
   if(!voices.delete(a))return;
   const now=c.currentTime;
   g.gain.cancelScheduledValues(now);g.gain.setTargetAtTime(0,now,fast?.009:strings?.23:.105);
   sources.forEach(x=>x.stop(now+(fast?.05:1.4)));
  }};
  voices.add(a);
  for(const x of sources){x.start(t);x.stop(t+45)}
  return true;
 }
 return {send,dispose(){for(const a of voices)a.release(true);limit.disconnect();room.disconnect()}};
}

export async function makePlayer(c:AudioContext,signal:(n:number,v:number,reply?:boolean)=>void){
 cache??=piano(c).catch(e=>{cache=undefined;throw e});
 const synth=instrument(c,await cache);
 const layer=new AcousticLayer(c,await preloadResonances(c),auxOutput()??c.destination,await preloadMechanics(c));
 const engine=new NativeMorph(synth,(n,v)=>{signal(n,v,true);layer.note(n,v);layer.off(n,c.currentTime+.18)});
 let hits:Hit[]=[],cursor=0,start=0,timer=0,version=0,position=0;
 let profile:Morph,mix=0;
 const pedals=new Set<number>(),keys=new Map<number,number>();
 function configure(m:Morph,x:number){profile=m;mix=x;engine.configure(m,x);layer.configure(m,x);if(timer)configureAir(m)}
 function clear(){layer.reset();engine.panic();keys.clear();pedals.clear();silence()}
 function pause(){
  if(timer)position=performance.now()-start;
  clearInterval(timer);timer=0;clear();
 }
 function tick(){
  const elapsed=performance.now()-start;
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
  timer=window.setInterval(tick,10);configure(profile,mix);
  for(let i=0;i<cursor;i++)if(hits[i].n===-1){const {ch,v}=hits[i];if(v>=64)pedals.add(ch);else pedals.delete(ch)}
  engine.sustain(!!pedals.size);layer.sustain(!!pedals.size);airPedal(!!pedals.size);tick();
 }
 return {configure,pause,play,async load(source:string|File){
  const id=++version;pause();
  if(typeof source!=='string'&&source.size>4194304)throw Error('Fichier trop lourd. Maximum 4 Mo.');
  const data=typeof source==='string'?await (await asset(source+'.mid')).arrayBuffer():await source.arrayBuffer();
  if(id!==version)return;
  hits=readMidi(new Uint8Array(data));position=cursor=0;play();
 },dispose(){version++;pause();layer.dispose();synth.dispose()}};
}

