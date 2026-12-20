import type {Morph} from './morph.ts';

// A wide, minimum-phase tonal curve, not a second voice or a distortion stage.
// Bass foundations and the first few harmonics remain audible on small speakers.
const unit=(x:number)=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
export const ROUNDNESS_BANDS=[
 {type:'lowshelf',hz:155,q:.707},
 {type:'peaking',hz:285,q:.82},
 {type:'peaking',hz:1350,q:.70},
 {type:'highshelf',hz:2450,q:.707},
] as const;
export function roundnessGains(m:Morph,mix:number){
 const x=m.acoustic?unit(mix):0,body=unit(m.presence??.5),brightness=unit(m.brightness/127);
 return [x*(4.8+1.6*body),x*(2.5+1.4*body),-x*(2.4+.5*(1-brightness)),-x*(3.0+1.2*(1-brightness))];
}
export class Roundness {
 readonly input:BiquadFilterNode;
 private readonly filters:BiquadFilterNode[];
 private readonly c:BaseAudioContext;
 constructor(c:BaseAudioContext,destination:AudioNode){
  this.c=c;
  this.filters=ROUNDNESS_BANDS.map(({type,hz,q})=>{const f=c.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;f.gain.value=0;return f;});
  this.input=this.filters[0];
  this.filters.forEach((f,i)=>f.connect(this.filters[i+1]??destination));
 }
 configure(m:Morph,mix:number,t=this.c.currentTime){
  roundnessGains(m,mix).forEach((gain,i)=>this.filters[i].gain.setTargetAtTime(gain,t,.06));
 }
 dispose(){for(const f of this.filters)f.disconnect();}
}
