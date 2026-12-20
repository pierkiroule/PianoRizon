import type {Morph} from './morph.ts';
export const ROOM_KINDS=['studio','salon','chapelle','cathedrale','concert'] as const;
export type RoomKind=typeof ROOM_KINDS[number];
export const ROOMS:Record<RoomKind,{label:string;seconds:number;early:number;damping:number;send:number}>={
 studio:{label:'Studio intime',seconds:.42,early:.008,damping:.38,send:.60},
 salon:{label:'Salon',seconds:.85,early:.012,damping:.31,send:.75},
 chapelle:{label:'Chapelle',seconds:1.75,early:.021,damping:.23,send:1},
 cathedrale:{label:'Cathédrale',seconds:3.2,early:.038,damping:.16,send:1.45},
 concert:{label:'Salle de concert',seconds:2.1,early:.024,damping:.30,send:1.15},
};
export function roomKind(m:Morph):RoomKind{return ROOM_KINDS.includes(m.roomKind as RoomKind)?m.roomKind!:'studio';}
export function roomImpulse(c:BaseAudioContext,kind:RoomKind){
 const r=ROOMS[kind],rate=c.sampleRate,n=Math.ceil(rate*r.seconds),b=c.createBuffer(2,n,rate);
 for(let k=0;k<2;k++){
  const a=b.getChannelData(k),start=Math.round(rate*(r.early+k*.003));let seed=17311+k*13971,lp=0;
  for(let i=start;i<n;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;lp+=r.damping*(seed/2147483648-1-lp);
   const elapsed=(i-start)/rate;
   a[i]=lp*Math.exp(-6.9*elapsed/r.seconds)*Math.min(1,elapsed/.026);
  }
  for(const [ms,amp] of [[0,.20],[11,.14],[27,.09],[43,.05]]){const i=start+Math.round(rate*(ms+k*2)/1000);if(i<n)a[i]+=amp;}
 }
 return b;
}
// Wet-only, no direct impulse at t=0. One static convolver per selected room,
// with smoothed input sends so offline automation and live changes are identical.
export class AcousticSpace {
 private lanes=new Map<RoomKind,{send:GainNode;conv:ConvolverNode}>();
 private retire=new Map<RoomKind,ReturnType<typeof setTimeout>>();
 private c:BaseAudioContext;private input:AudioNode;private out:AudioNode;
 constructor(c:BaseAudioContext,input:AudioNode,out:AudioNode){this.c=c;this.input=input;this.out=out;}
 configure(m:Morph,amount:number,t:number){
  const kind=roomKind(m);
  const live=this.c instanceof AudioContext;
  if(amount>.0001){const pending=this.retire.get(kind);if(pending!==undefined){clearTimeout(pending);this.retire.delete(kind);}}
  if(!this.lanes.has(kind)&&amount>.0001){
   const send=this.c.createGain(),conv=this.c.createConvolver();send.gain.value=0;conv.buffer=roomImpulse(this.c,kind);
   this.input.connect(send).connect(conv).connect(this.out);this.lanes.set(kind,{send,conv});
  }
  for(const [id,lane] of this.lanes){
   const active=id===kind&&amount>.0001;
   lane.send.gain.setTargetAtTime(active?Math.min(.65,amount*ROOMS[id].send):0,t,.045);
   if(live&&!active&&!this.retire.has(id))this.retire.set(id,setTimeout(()=>{
    this.retire.delete(id);if(this.lanes.get(id)!==lane)return;
    this.input.disconnect(lane.send);lane.send.disconnect();lane.conv.disconnect();this.lanes.delete(id);
   },Math.ceil((ROOMS[id].seconds+.35)*1000)));
  }
 }
 dispose(){for(const timer of this.retire.values())clearTimeout(timer);this.retire.clear();for(const {send,conv} of this.lanes.values()){this.input.disconnect(send);send.disconnect();conv.disconnect();}this.lanes.clear();}
}

// Export-only wet return of the native capture. The live path never opens USB
// input or feeds a delayed direct piano copy back to its loudspeakers.
export async function renderPianoRoom(raw:import('./edition.ts').PCM,events:import('./score.ts').Event[],signal:AbortSignal){
 if(!events.some(e=>e.kind==='setting'&&e.morph.acoustic&&e.morph.roomKind&&e.mix>0&&e.morph.reverb>0))return null;
 signal.throwIfAborted();const c=new OfflineAudioContext(2,raw.frames,raw.rate),buffer=c.createBuffer(raw.channels.length,raw.frames,raw.rate);
 raw.channels.forEach((ch,i)=>buffer.copyToChannel(ch,i));const source=c.createBufferSource();source.buffer=buffer;
 // Band-limit the additional diffuse return, preserving the direct piano's attacks.
 const hp=c.createBiquadFilter();hp.type='highpass';hp.frequency.value=140;
 const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=4800;source.connect(hp).connect(lp);
 const space=new AcousticSpace(c,lp,c.destination),offset=(raw.replayOffsetMs??200)/1000;
 for(const e of events){if(e.kind!=='setting')continue;const t=offset+e.t/1000;if(t>=raw.frames/raw.rate)break;
  const m=e.morph;space.configure(m,m.acoustic&&m.roomKind?Math.min(.32,Math.max(0,e.mix*m.reverb/127*(.12+.20*(m.micDistance??.3)))):0,t);
 }
 source.start(0);const b=await c.startRendering();signal.throwIfAborted();
 const channels=[b.getChannelData(0),b.getChannelData(1)];let peak=0;for(const ch of channels)for(const x of ch)peak=Math.max(peak,Math.abs(x));
 return {rate:raw.rate,frames:raw.frames,channels,peak,replayOffsetMs:raw.replayOffsetMs};
}
