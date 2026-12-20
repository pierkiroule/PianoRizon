import {acousticParams} from './acousticRecipe.ts';
import type {Morph} from './morph.ts';
import type {Event} from './score.ts';
import {yamahaMessages} from './yamaha.ts';

const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export class AdaptiveArp {
 held=new Map<number,number>(); sustained=new Set<number>(); pedal=false;
 private last=-Infinity; private gap=340; private step=0;
 on(n:number,v:number,t:number){
  const gap=t-this.last;
  if(gap>85&&gap<1300)this.gap=.78*this.gap+.22*gap;
  this.last=t;this.held.set(n,v);this.sustained.delete(n);
 }
 off(n:number){this.held.delete(n);if(this.pedal)this.sustained.add(n);}
 sustain(on:boolean){this.pedal=on;if(!on)this.sustained.clear();}
 reset(){this.held.clear();this.sustained.clear();this.pedal=false;this.last=-Infinity;this.gap=340;this.step=0;}
 next(m:Morph,mix:number){
  if(m.midiOff||m.arp==='off'||!m.arp||mix<.03||this.held.size<2)return null;
  const keys=[...this.held.keys()].sort((a,b)=>a-b),i=this.step++,organic=m.arp==='organic';
  const span=2*(keys.length-1),k=organic?(i*3+Math.floor(i/keys.length))%keys.length:Math.min(i%span,span-i%span);
  const target=keys[k],candidates=target<84?[target+12,target-12]:[target-12,target+12];
  const n=candidates.find(p=>p>=21&&p<=108&&!this.held.has(p)&&!this.sustained.has(p));
  const interval=clamp((organic?this.gap:380)*(1.32-.8*(m.arpRate??.42)),145,650);
  const v=Math.round((this.held.get(target)??64)*clamp(m.arpAmount??.28,0,1)*mix*(organic?(i%3===0?.85:.58):.65));
  return {n:n??-1,v:clamp(v,0,60),interval,duration:Math.min(220,interval*.60)};
 }
}

// Offline score expansion runs once before all capture passes. Generated pitches
// are therefore identical even when only one register is replayed.
export function compileAcousticScore(events:Event[]):Event[]{
 if(!events.some(e=>e.kind==='setting'&&e.morph.acoustic))return events;
 const arp=new AdaptiveArp(),out:Event[]=[];let m:Morph|undefined,mix=0,tick=Infinity;
 let reply:{n:number;until:number}|undefined;
 const release=(t:number)=>{if(reply){if(arp.pedal)arp.sustained.add(reply.n);out.push({kind:'off',t,n:reply.n,v:0});reply=undefined;}};
 function advance(t:number){
  while(Math.min(tick,reply?.until??Infinity)<t){
   if(reply&&reply.until<=tick){release(reply.until);continue;}
   const at=tick;tick=Infinity;
   const r=m?.acoustic?arp.next(m,mix):null;
   if(!r)continue;
   if(r.n>=0&&r.v>0){release(at);out.push({kind:'on',t:at,n:r.n,v:r.v});reply={n:r.n,until:at+r.duration};}
   tick=at+r.interval;
  }
 }
 for(const e of events){
  advance(e.t);
  if(e.kind==='setting'){
   m=e.morph;mix=e.mix;out.push(m.acoustic?{...e,morph:{...m,arp:'off'}}:e);
   if(!m.acoustic||m.midiOff||m.arp==='off'||!m.arp||mix<.03){release(e.t);tick=Infinity;}
   else if(arp.held.size>=2&&!Number.isFinite(tick))tick=e.t+175;
  }else if(e.kind==='on'){
   if(reply?.n===e.n)release(e.t);
   arp.on(e.n,e.v,e.t);out.push(e);
   if(m?.acoustic&&m.arp&&m.arp!=='off'&&!m.midiOff&&mix>=.03&&arp.held.size>=2&&!Number.isFinite(tick))tick=e.t+175;
  }else if(e.kind==='off'){
   arp.off(e.n);out.push(e);if(arp.held.size<2){release(e.t);tick=Infinity;}
  }else if(e.kind==='pedal'){arp.sustain(e.on);out.push(e);}
  else{release(e.t);tick=Infinity;arp.reset();out.push(e);}
 }
 return out;
}

// Exactly one native CFX note per key. A second channel is not used for a
// doubled piano. Optional ornaments share that same voice, with collision guards.
export class AcousticMidi {
 private initialized=false;private m:Morph|null=null;private mix=0;
 private active=new Set<number>();private arp=new AdaptiveArp();
 private timer:ReturnType<typeof setTimeout>|undefined;private end:ReturnType<typeof setTimeout>|undefined;
 private reply:number|undefined;private values=new Map<number,number>();
 capture=1;relief=1;
 private midi:{send:(d:number[])=>boolean};private response?:(n:number,v:number)=>void;
 constructor(midi:{send:(d:number[])=>boolean},response?:(n:number,v:number)=>void){this.midi=midi;this.response=response;}
 private send(d:number[]){return this.midi.send(d);}
 private cc(k:number,v:number){v=clamp(Math.round(v),0,127);if(this.values.get(k)!==v&&this.send([177,k,v]))this.values.set(k,v);}
 configure(m:Morph,mix:number){
  this.m=m;this.mix=mix;
  if(!this.initialized){for(const d of yamahaMessages({voice:'cfx',volume:100,pan:64,expression:115,reverb:0,chorus:0,brightness:64},2))this.send(d);this.initialized=true;}
  const p=acousticParams(m,mix);
  this.cc(7,100*this.capture*this.relief);this.cc(11,115);
  this.cc(10,64);this.cc(74,64+(m.brightness-64)*p.x*.70);
  this.cc(91,12+p.room*p.x*26*p.roomSend);this.cc(93,0);
  if(m.midiOff||m.arp==='off'||!m.arp||mix<.03)this.cancelArp();
  else if(this.arp.held.size>=2&&!this.timer)this.schedule(175);
 }
 on(n:number,v:number){
  if(n<21||n>108)return;
  if(this.reply===n)this.releaseReply();
  if(this.active.has(n))this.send([129,n,0]);
  this.active.add(n);this.send([145,n,clamp(Math.round(v),1,127)]);
  this.arp.on(n,v,performance.now());
  if(this.m?.arp&&this.m.arp!=='off'&&!this.m.midiOff&&this.mix>=.03&&this.arp.held.size>=2&&!this.timer)this.schedule(175);
 }
 off(n:number){if(this.active.delete(n))this.send([129,n,0]);this.arp.off(n);if(this.arp.held.size<2)this.cancelArp();}
 sustain(on:boolean){this.cc(64,on?127:0);this.arp.sustain(on);}
 private schedule(ms:number){this.timer=setTimeout(()=>{
  this.timer=undefined;const r=this.m&&this.arp.next(this.m,this.mix);if(!r)return;
  if(r.n>=0&&r.v>0){this.releaseReply();this.reply=r.n;this.send([145,r.n,r.v]);this.response?.(r.n,r.v);this.end=setTimeout(()=>this.releaseReply(),r.duration);}
  this.schedule(r.interval);
 },ms);}
 private releaseReply(){clearTimeout(this.end);this.end=undefined;if(this.reply!==undefined){if(this.arp.pedal)this.arp.sustained.add(this.reply);this.send([129,this.reply,0]);this.reply=undefined;}}
 private cancelArp(){clearTimeout(this.timer);this.timer=undefined;this.releaseReply();}
 panic(){
  this.cancelArp();for(const n of this.active)this.send([129,n,0]);this.active.clear();this.arp.reset();
  if(this.initialized){this.send([177,64,0]);this.send([177,123,0]);this.send([177,120,0]);}
  this.values.clear();this.initialized=false;
 }
}
