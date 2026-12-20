import {AcousticMidi} from './acousticMidi.ts';
import {balanceFactor,balanceKey} from './equilibre.ts';
import {particles} from './particles.ts';
import {Listening} from './listening.ts';
import {captureVolume} from './quality.ts';
// Native CLP-825 path. PianoMidi sends Local Control OFF before routing. Two voice banks reserve channels 2–7 and 8–9, 11–14.
import type {PianoMidi} from './midi.ts';
import {YAMAHA_VOICES} from './yamaha.ts';
import {blend,byte,transformedNotes,type Morph} from './morph.ts';
type Routed={channel:number;n:number};
// Channel 5 is free when the lab delay is off. Only reinforce selected registers.
const ranks:Record<string,[string,number,number,number,number,number]>={
 // voice, lowest key, highest key, transpose, expression, pan
 noir:['bosendorfer',40,55,-12,48,59],
 dream:['harpsichord',65,96,0,45,79],
 ether:['jazz',32,55,0,42,50],
 archipel:['stage',36,59,0,56,54],
 pluie:['vibraphone',67,96,0,37,77],
 vestige:['dx',48,76,0,45,55],
 pulsar:['stage',32,52,0,68,61],
 aurore:['cfx',36,53,0,51,60],
 balancier:['stage',42,65,0,64,56]
};
const orchestra:typeof ranks={
 ...ranks,
 felt:['cfx',49,76,-12,29,60],
 cinema:['pipe',45,72,12,25,76],
 dream:['harpsichord',52,94,0,66,79],
 vintage:['bosendorfer',33,84,0,85,62],
 ether:['stage',36,76,-12,52,55],
 archipel:['pop',45,78,0,69,60],
 pluie:['dx',50,84,12,32,76],
 pulsar:['pop',34,79,0,84,62],
 balancier:['vibraphone',46,84,0,52,52]
};
function rank(m:Morph){
 if(!m.color||m.echo||m.voice2)return;
 return (m.editionNo===2?orchestra:ranks)[m.id];
}
// Channel 6 carries a continuous signature. User-specified dual voices take priority.
const profiles=['felt','cinema','dream','noir','vintage','ether','archipel','pluie','vestige','pulsar','aurore','balancier']
const shifts=[0,0,12,0,0,-12,12,0,-12,0,0,12,
 -12,0,-12,0,12,-12,12,0,-12,0,12,0,
 0,12,12,-12,0,0,12,-12,12,-12,0,12]
const levels=[76,68,55,59,80,61,57,65,56,68,88,49,
 63,66,74,60,48,45,56,67,62,70,53,60,
 64,58,50,59,76,80,46,74,79,51,60,57]
function colourIndex(id:string){
 return id.startsWith('pat')?12+Number(id.slice(3)):id.startsWith('cosmos')?24+Number(id.slice(6)):profiles.indexOf(id)
}
function depth(x:number){return .28*x+.72*Math.sqrt(Math.max(0,x))}
class Bank{
 trims=new Map<string,number>();
 private ear:Listening;
 private replies=new Set<Routed>();
 private stopReplies(){
  for(const r of this.replies)this.end(r);
  this.replies.clear();
 }
 private active=new Map<number,Routed[]>();private refs=new Map<string,number>();private echoes=new Set<ReturnType<typeof setTimeout>>();
 private values=new Map<string,number>();private profile:Morph|null=null;private mix=.8;private sustained=false;private held=new Set<number>();private deferred=new Set<number>();
 private midi:Pick<PianoMidi,'send'>;private noteCount=0;
 private response?:(n:number,v:number)=>void;
 constructor(midi:Pick<PianoMidi,'send'>,response?:(n:number,v:number)=>void,ear=new Listening()){this.ear=ear;this.midi=midi;this.response=response;}
 private send(d:number[]){return this.midi.send(d);}
 captureFactor=1;
 reliefFactor=1;
 trimRelief(factor:number){
  this.reliefFactor=factor;
  if(this.profile)this.configure(this.profile,this.mix);
 }
 private cc(ch:number,cc:number,v:number){if(cc===7)v=captureVolume(v,this.captureFactor*this.reliefFactor);const value=byte(v),key=ch+':'+cc;if(this.values.get(key)===value)return;if(this.send([176+ch-1,cc,value]))this.values.set(key,value);}
 private voice(ch:number,id:string){const v=YAMAHA_VOICES.find(x=>x.id===id);if(!v)return;this.send([176+ch-1,0,v.msb]);this.send([176+ch-1,32,v.lsb]);this.send([192+ch-1,v.program]);}
 private responseLevel(){
  const p=this.profile?.presence??.7;
  const x=blend(this.mix).morph;
  // Bring the response forward in the middle of pedal travel. Preserve silence at zero.
  this.cc(7,11,(100+27*p)*x*(1+.45*p*(1-x))*this.envelope);
 }
 get sounding(){return this.refs.size>0;}
 retire(){
   // Cancel generators, leaving scheduled note-offs and held voices intact.
   this.stopReplies();this.memory=[];this.phrase++;this.keys.clear();this.pulseKey=null;this.rain=null;this.profile=null;
 }
 changes(m:Morph){return !this.profile||this.profile.id!==m.id||this.profile.voice!==m.voice||this.profile.voice2!==m.voice2||this.profile.color!==m.color||rank(this.profile)!==rank(m);}
 configure(m:Morph,mix:number){const changed=this.changes(m);if(changed){if(this.profile)this.panic();this.values.clear();this.voice(2,'cfx');if(m.color){this.voice(7,m.color);this.cc(7,64,0);}this.voice(3,m.voice);this.voice(4,m.id.startsWith('pat')?m.voice:'strings');this.voice(5,rank(m)?.[0]??m.voice);this.voice(6,m.voice2??m.color??m.voice);}
  this.profile=m;this.mix=mix;if(mix<.03)this.stopReplies();const b=blend(depth(mix));
  if(m.color){const depth=({felt:30,cinema:104,dream:64,noir:50,vintage:89,ether:19,archipel:88,pluie:98,vestige:80,pulsar:22,aurore:73,balancier:46} as Record<string,number>)[m.id]??60;
   this.cc(7,91,6+.48*mix*depth);this.cc(7,10,64+mix*(m.id==='dream'?19:m.id==='cinema'?-14:0));this.cc(7,7,90+37*(m.presence??.7));this.responseLevel();this.cc(7,74,42+.6*mix*(m.brightness-38));
   this.cc(7,93,m.chorus*mix);
   }

  const level=balanceFactor(m,mix,this.trims.get(balanceKey(m)));
  for(const ch of [2,3,4,5,6]){this.cc(ch,7,ch===2?100:100*level/(1+.22*m.strings+.35*m.echo+.12*m.chorus/127));if(ch===2)this.cc(ch,10,64);else if(!m.drift||changed)this.cc(ch,10,64+48*Math.abs(m.pan??0)*(ch===4||ch===6?-1:ch===5?1:0));}
  this.cc(2,11,m.resonance!=null?115:115*b.original);this.cc(2,91,20);
  const fusion=m.voice2?(m.fusion??.5):0;this.cc(3,11,115*b.morph*Math.sqrt(1-fusion));this.cc(6,11,m.voice2?115*b.morph*Math.sqrt(fusion):m.color?(levels[colourIndex(m.id)]??60)*b.morph*(1-.4*b.morph):0);this.cc(6,74,Math.min(59,m.brightness*.83));this.cc(6,91,.57*m.reverb);this.cc(6,93,m.chorus);this.cc(3,74,Math.min(59,m.brightness*.83));this.cc(3,91,.57*m.reverb);this.cc(3,93,m.chorus);
  this.cc(4,11,115*b.morph*m.strings);this.cc(4,91,.57*m.reverb);this.cc(4,74,55);const layer=rank(m);
  if(layer)this.cc(5,10,layer[5]);
  this.cc(5,11,(layer?.[4]??115)*b.morph);this.cc(5,74,Math.min(59,m.brightness*.83));this.cc(5,91,.57*m.reverb);this.cc(5,93,m.chorus);
 }
 private keys=new Map<number,{at:number;v:number}>();
 private phrase=0;private lastAttack=-Infinity;private gap=Infinity;private density=0;private groupStart=-Infinity;private accent=0;private envelope=1;
 private solo:Routed|null=null;private chord=new Set<number>();private top=0;
 private later(ms:number,f:()=>void){const t=setTimeout(()=>{this.echoes.delete(t);f();},ms);this.echoes.add(t);}
 private arpToken=0;
 private arpStep=0;
 private arpLast=0;
 private arpGap=320;
 private playArp(v:number){
  const token=++this.arpToken,m=this.profile;
  if(!m||!m.arp||m.arp==='off'||m.midiOff||this.mix<.03)return;
  const now=performance.now(),gap=now-this.arpLast;this.arpLast=now;
  if(gap>100&&gap<1200)this.arpGap=.75*this.arpGap+.25*gap;
  const tick=()=>{
   const p=this.profile;
   if(token!==this.arpToken||!p||!p.arp||p.arp==='off'||p.midiOff||this.mix<.03||!this.held.size)return;
   const notes=[...this.held].sort((a,b)=>a-b),i=this.arpStep++;
   const rate=p.arpRate??.4,amount=p.arpAmount??.3;
   const ms=Math.max(95,Math.min(650,(p.arp==='organic'?this.arpGap:420)*(1.3-.85*rate)));
   const n=notes[p.arp==='organic'?(i*3+Math.floor(i/notes.length))%notes.length:i%notes.length];
   if(amount>0&&this.ear.allows(n)){
    const r={channel:5,n};this.start(r,v*amount*.65*(p.arp==='organic'?.8+.2*Math.sin(i*2.4):1));
    this.later(ms*.55,()=>this.end(r));
   }
   this.later(ms,tick);
  };
  this.later(65,tick);
 }
 private spark(n:number,v:number,ms:number){
  if(!this.profile||n<21||n>108||this.mix<.03||!this.ear.allows(n))return;
  const r={channel:7,n};
  this.replies.add(r);
  this.start(r,v);
  // A cancelled timer must never release a newer note at the same pitch.
  this.later(ms,()=>{if(this.replies.delete(r))this.end(r)});
 }
 private endSolo(){if(this.solo)this.end(this.solo);this.solo=null;this.envelope=1;}
 private memory:{n:number;v:number;at:number}[]=[];
 private pulseKey:object|null=null;
 private rain:{token:number;notes:number[];first:number|null;v:number}|null=null;
 private gesture(n:number,v:number,m:Morph,a:Routed[]){
  const A=m.shapeA??1,B=m.shapeB??1;
  const at=performance.now(),key={at,v};this.keys.set(n,key);this.gap=at-this.lastAttack;this.lastAttack=at;this.density=this.density*Math.exp(-this.gap/420)+1;
  const token=++this.phrase;
  if(at-this.groupStart>45){this.groupStart=at;this.chord=new Set(this.held);this.top=n;this.accent=v;}else if(n>=this.top)this.accent=v;
  this.chord.add(n);this.top=Math.max(n,this.top);
  if(m.id.startsWith('cosmos')){
   const id=Number(m.id.slice(6));
   if(this.gap>1450)this.memory=[];
   if(this.gap>=75)this.memory.push({n,v,at});
   this.memory=this.memory.slice(-3);
   const chord=[...this.keys.keys()].sort((a,b)=>a-b).slice(-6);
   const history=this.memory.slice().reverse();
   if((id===9&&history.length<3)||([2,4,5,7,11].includes(id)&&chord.length<(id===11?3:2)))return;
   const times=particles[id][4];
   times.forEach((delay,i)=>this.later(delay*A,()=>{
    if(token!==this.phrase||!this.profile||this.mix<.03)return;
    if(id===8&&!this.keys.has(n)||id===9&&(!this.ear.canRecall(performance.now())||this.keys.size))return;
    if([2,4,11].includes(id)&&this.keys.size<2)return;
    const source=id===9?history[i].n:chord[(id===2?[0,2,1,3][i]:i)%chord.length];
    const oct=id===3?-1:id===1||id===6||id===10?1+(i%2):[2,5,11].includes(id)?i%2:0;
    const pitch=source+12*oct;
    const target=pitch<28||pitch>99?source:pitch;
    if(!this.ear.allows(target))return;
    const power=id===7?[.2,.51,.28,.14,.34,.17][i]:[.27,.45,.43,.48,.41,.26,.4,0,.53,.42,.31,.38][id]*Math.pow(.86,i);
    this.cc(7,10,id===4?(i%2?108:20):64+(i%2?1:-1)*Math.min(30,8*i));
    this.spark(target,(id===9?history[i].v:v)*power*B,[44,130,116,430,190,115,740,255,1700,220,370,210][id]);
   }));
   return;
  }
  if(m.id.startsWith('pat')){
   const id=Number(m.id.slice(3));
   const repeat=(ms:number,pitch:number,gain:number,length=100,tail=false)=>{
    this.later(ms*A,()=>{if(!this.profile||tail&&this.phrase!==token||id===11&&!this.ear.canRecall(performance.now()))return;
     this.spark(pitch,v*gain*B/Math.max(1,this.density/4),length);
    });
   };
   switch(id){
    case 0: if(v<73+this.ear.touch&&n>=55)repeat(14,n-12,.34,220);break;
    case 1: if(v>60&&n>=58)repeat(5,n,.48,45);break;
    case 2: if(n<=55)repeat(18,n>=42?n-12:n,.56,410);break;
    case 3: if(v<85)repeat(49,n,.48,180);break;
    case 4: if(v>=65){repeat(29,n,.5,46);repeat(112,n,.32,80)}break;
    case 5: repeat(890,n,.42,430,true);break;
    case 6: {
     const roll=(i:number)=>{
      if(token!==this.phrase||this.keys.size<3)return;
      const keys=[...this.keys.keys()].sort((a,b)=>a-b).slice(-6);
      const k=keys[i%keys.length];
      this.spark(k+(this.mix>.68&&Math.floor(i/keys.length)%2&&k<=96?12:0),this.keys.get(k)!.v*.51,95*B);
      this.later(this.ear.pace((320-165*this.mix)*A),()=>roll(i+1));
     };
     if(this.keys.size>=3)this.later(270,()=>roll(0));break;
    }
    case 7: [230,490,810].forEach((t,i)=>repeat(t,n,[.26,.49,.22][i],145,true));break;
    case 8: if(n<=52){
     this.pulseKey=key;
     const tick=(i:number)=>{
      if(this.pulseKey!==key||this.keys.get(n)!==key)return;
      this.spark(n+(i%2?12:0),v*(i%4?.38:.62)*B,82);
      this.later(this.ear.pace(300*A)*[1,1,205/300,395/300][i%4],()=>tick(i+1));
     };this.later(300,()=>tick(0));
    }break;
    case 9: if(v>80+this.ear.touch)[104,186,248,293].forEach((t,i)=>repeat(t,n,.6-i*.11,20,true));break;
    case 10: if(n>=65){repeat(57,n,.56,20);repeat(133,n<=96?n+12:n-12,.42,28)}break;
    case 11:
     if(this.gap>1450)this.memory=[];
     this.memory.push({n,v,at});this.memory=this.memory.slice(-3);
     if(this.memory.length===3)[0,1,2,1,2,2].forEach((k,i)=>repeat(650+[0,260,480,660,790,880][i],this.memory[k].n,.56-i*.073,135-i*22,true));
   }
   return;
  }
  if(m.id==='archipel'){
   // A changing chord cancels the previous traversal. Only held keys supply pitches.
   const walk=(step:number)=>{
    const A=this.profile?.shapeA??1,B=this.profile?.shapeB??1;
    if(token!==this.phrase||this.keys.size<3)return;
    const chord=[...this.keys.keys()].sort((a,b)=>a-b).slice(-5);
    const span=2*(chord.length-1),i=step%span;
    const k=this.mix>.78?chord[step%chord.length%2?chord.length-1-((step%chord.length)>>1):(step%chord.length)>>1]:chord[Math.min(i,span-i)];
    const open=m.editionNo===2&&this.mix>.78;
    const time=this.ear.pace((335-155*this.mix)*A);
    if(open){
     const lift=step%5===3&&k<=84?24:k<=96?12:0;
     this.spark(k+lift,this.keys.get(k)!.v*[.68,.37,.45,.56,.32][step%5],time*.78*B);
    }else
    this.spark(k+(k<48||this.mix>.72&&k<=96?12:0),this.keys.get(k)!.v*(step%span===0?.53:.36),time*.78*B);
    this.later(time,()=>walk(step+1));
   };
   if(this.keys.size>=3)this.later(310,()=>walk(0));
  }
  if(m.id==='pluie'){
   this.rain=null;
   if(this.keys.size>=3)this.rain={token,notes:[...this.keys.keys()].sort((a,b)=>b-a).slice(0,5),first:null,v};
  }
  if(m.id==='vestige'){
   if(this.gap>850||this.gap<85)this.memory=[];
   if(this.gap>=85)this.memory.push({n,v,at});
   this.memory=this.memory.slice(-5);
   if(this.memory.length>=3){
    const reverse=m.editionNo===2&&this.mix>.78;
    const motif=this.memory.slice();
    if(reverse)motif.reverse();
    this.later(this.ear.breath*A,()=>{
     if(token!==this.phrase||this.keys.size||!this.ear.canRecall(performance.now()))return;
     let t=0;
     motif.forEach((note,i)=>{
      if(i)t+=Math.min(600,Math.abs(note.at-motif[i-1].at)*1.25*B);
      this.later(t,()=>{if(token===this.phrase)this.spark(reverse?Math.max(21,note.n>=40?note.n-12:note.n):note.n<=96?note.n+12:note.n,note.v*(.47-.045*i),230);});
     });
    });
   }
  }
  if(m.id==='pulsar'&&n<=52){
   this.pulseKey=key;
   const beat=(i:number)=>{
    const A=this.profile?.shapeA??1,B=this.profile?.shapeB??1;
    if(this.pulseKey!==key||this.keys.get(n)!==key)return;
    const pattern=[0,12,12],velocity=[.67,.31,.45];
    this.spark(n+pattern[i],v*velocity[i],(i===0?192:84)*B);
    const sync=m.editionNo===2&&this.mix>.76;
    this.later(this.ear.pace(280*A)*(sync?[1.125,1.125,.75][i]:1),()=>beat((i+1)%3));
   };
   this.later(420,()=>beat(0));
  }
  const melody=[...this.keys.keys()].filter(k=>k>=48&&k<=88);
  if(m.id==='aurore'&&this.ear.allows(n)&&n>=48&&n<=88&&melody.length===2&&this.gap>65&&this.gap<780*A){
   const prev=melody.find(k=>k!==n)!;
   if(Math.abs(prev-n)<=Math.round(7*B)){
    const r={channel:7,n:n+12};this.start(r,v*.62);a.push(r);
   }
  }
  if(m.id==='balancier'&&this.keys.size===2){
   const pair=[...this.keys.keys()].sort((a,b)=>a-b);
   const tremolo=(i:number)=>{
    const A=this.profile?.shapeA??1,B=this.profile?.shapeB??1;
    if(token!==this.phrase||this.keys.size!==2||i>=Math.round(10*B))return;
    if(i===3&&m.editionNo===2&&this.mix>.78&&pair[1]<108&&pair[1]-pair[0]>=3){
     const peak=pair[1],accent=this.keys.get(peak)!.v;
     this.spark(peak<=96?peak+12:peak,accent*.37,82*A);
     this.later(96*A,()=>{if(token===this.phrase&&this.keys.size===2)this.spark(peak,accent*.55,160*A);});
    }else{
    const k=pair[i%2];this.spark(k,this.keys.get(k)!.v*(.47-.032*i),75);
    }
    this.later((92+2*i*i)*A,()=>tremolo(i+1));
   };
   this.later(255,()=>tremolo(0));
  }
  if(m.id==='felt'&&n>=48&&n<=84&&v<(78+this.ear.touch)*A){const r={channel:7,n};this.start(r,v*.94*Math.min(1,((78+this.ear.touch)*A-v)/(32*B)));a.push(r);}
  if(m.id==='cinema'&&this.top>=48){
   const space=Math.min(1,4/this.density);
   const chord=[...this.chord].sort((a,b)=>a-b);
   const root=chord.find(k=>k>=48)??n, fifth=chord.find(k=>k===root+7);
   const reply=fifth??(root<=96?root+12:root);
   const strength=Math.max(...chord.map(k=>this.keys.get(k)?.v??v))*space;
   this.later(360*A,()=>{if(token===this.phrase)this.spark(this.mix>.45?reply:root,strength*.64,330);});
   this.later(820*A,()=>{if(token===this.phrase&&this.mix>.55)this.spark(root<=96?root+12:root,strength*.39*B,310);});
  }
  if(m.id==='vintage'){
   this.later((1100-650*this.mix)*A,()=>{
    if(this.keys.get(n)!==key||this.mix<.03)return;
    const chord=[...this.keys.keys()].sort((a,b)=>a-b);
    const voices=chord.length<=4?chord:[chord[0],...chord.slice(-3)];
    const index=voices.indexOf(n);
    if(index<0)return;
    this.later(index*85,()=>{
     if(this.keys.get(n)!==key||this.active.get(n)!==a||this.mix<.03)return;
     const r={channel:7,n};
     if(![...this.refs.keys()].some(k=>k.startsWith('7:'))){
      const epoch=++this.swell;
      this.envelope=.09;this.responseLevel();
      for(let j=1;j<=20;j++)this.later(j*45*B,()=>{
       if(epoch===this.swell&&this.profile?.id==='vintage'){
        this.envelope=.09+.91*Math.sin(j*Math.PI/40)**2;this.responseLevel();
       }
      });
     }
     this.start(r,v*.82/Math.sqrt(1+.25*(voices.length-1)));a.push(r);
    });
   });
  }
  if(m.editionNo===2&&m.id==='dream'&&this.mix>.72)this.later(185*A,()=>{
   if(token===this.phrase&&this.accent>=(75+this.ear.touch)*B&&this.top<=84&&this.density<6)this.spark(this.top+24,this.accent*.35,75);
  });
  if(m.id==='dream')this.later(75*A,()=>{if(token===this.phrase){const k=this.top,w=this.accent;if(w>=(75+this.ear.touch)*B)this.spark(k+(this.mix>.45&&k<=96?12:0),w*.52*Math.min(1,5/this.density),105);}});
  const bass=m.id==='noir'&&n<=55;
  if(bass&&this.solo&&n<this.owner)this.endSolo();
  if(bass)this.later(500*A,()=>{
   if(this.keys.get(n)!==key||this.solo||this.mix<.03||(bass&&[...this.held].some(k=>k<n)))return;
   const r={channel:7,n:bass&&n>=44&&this.mix>.78?n-12:n};this.solo=r;this.owner=n;
   this.envelope=0;this.cc(7,11,0);this.start(r,v*.78);
   for(let j=1;j<=20;j++)this.later(j*35*B,()=>{if(this.solo===r){this.envelope=.5-.5*Math.cos(Math.PI*j/20);this.responseLevel();}});
  });
 }
 private swell=0;
 private owner=-1;
 private start(note:Routed,v:number){
  // Taper upper-register ornaments without touching the dry piano.
  if(note.channel>=4)v*=1-.43*Math.max(0,Math.min(1,(note.n-58)/31));
  if(note.channel===7)v*=.8*this.ear.replyGain;
  const key=note.channel+':'+note.n;const refs=this.refs.get(key)??0;if(!refs&&this.send([144+note.channel-1,note.n,Math.max(1,byte(v))])&&note.channel===7&&this.mix>.02)this.response?.(note.n,v*this.mix);this.refs.set(key,refs+1);}
 private end(note:Routed){const key=note.channel+':'+note.n;const refs=this.refs.get(key)??0;if(refs<=1){this.refs.delete(key);this.send([128+note.channel-1,note.n,0]);}else this.refs.set(key,refs-1);}
 on(n:number,v:number,direct=false){const m=this.profile;if(!m||n<21||n>108)return;if(this.solo&&this.owner===n)this.endSolo();this.release(n);this.held.add(n);if(m.drift){const d=Math.sin(++this.noteCount*.31)*m.drift*25;for(const ch of [3,4,5,6])this.cc(ch,10,64+48*Math.abs(m.pan??0)*(ch===4||ch===6?-1:ch===5?1:0)+d);}
  const a:Routed[]=direct?[]:[{channel:2,n}];if(!direct)this.start(a[0],v);this.stopReplies();
  if(m.midiOff){this.active.set(n,a);return;}
  for(const p of transformedNotes(n,v,m)){if((direct||m.resonance!=null)&&p.n===n)continue;const r={channel:3,n:p.n};a.push(r);this.start(r,p.v);}
  if(m.voice2){const r={channel:6,n};a.push(r);this.start(r,v);}
  else if(m.color){
   const i=colourIndex(m.id),pitch=n+Math.min(0,shifts[i]??0)
   const r={channel:6,n:pitch<21||pitch>108?n:pitch}
   a.push(r)
   this.start(r,Math.min(127,v+.13*(127-v)*Math.sqrt(v/127)))
  }
  if(m.strings>0){const r={channel:4,n};a.push(r);this.start(r,v);}
  const layer=rank(m);
  if(layer&&n>=layer[1]&&n<=layer[2]&&(m.id!=='dream'||v>=82)&&!(m.editionNo===2&&m.id==='felt'&&v>64)){
   const r={channel:5,n:n+layer[3]};a.push(r);this.start(r,v*.62);
   if(m.editionNo===2&&['dream','ether','pluie'].includes(m.id))this.later(m.id==='ether'?65:105,()=>{
    if(this.active.get(n)!==a)return;
    const index=a.indexOf(r);
    if(index>=0){a.splice(index,1);this.end(r);}
   });
  }
  if(m.color&&!m.midiOff)this.gesture(n,v,m,a);this.active.set(n,a);this.playArp(v);
  // MIDI echo is a transposed-in-time copy of the exact key, never a new melody.
  if(m.echo>0&&m.delay>0){for(let i=1;i<=2;i++){const t=setTimeout(()=>{this.echoes.delete(t);if(this.profile?.id!==m.id||!this.ear.allows(n))return;const r={channel:5,n};this.start(r,Math.max(1,byte(v*m.echo**i)));const end=setTimeout(()=>{this.echoes.delete(end);this.end(r);},180);this.echoes.add(end);},m.delay*1000*i);this.echoes.add(t);}}
 }
 off(n:number){const k=this.keys.get(n);this.keys.delete(n);
 if(this.profile?.id==='vintage'){
  const notes=this.active.get(n);
  if(notes)for(const r of notes.slice())if(r.channel===7){this.end(r);notes.splice(notes.indexOf(r),1);}
 }
 if(k&&this.rain){
  const A=this.profile?.shapeA??1,B=this.profile?.shapeB??1;
  const rain=this.rain,now=performance.now();rain.first??=now;
  if(!this.keys.size){
   this.rain=null;
   if(now-rain.first<150)rain.notes.forEach((pitch,i)=>this.later(65+i*(155-65*this.mix)*A,()=>{
    if(this.phrase===rain.token)this.spark(pitch<=96?pitch+12:pitch,rain.v*(.55-.07*i),150*B);
   }));
  }
 }
 if(this.solo&&this.owner===n)this.endSolo();
 if(k&&this.profile?.id==='ether'&&performance.now()-k.at<170*(this.profile.shapeA??1)&&this.gap>100)this.spark(n+(this.mix>.6&&n>=48&&n<=80?12:0),k.v*.45,85*(this.profile.shapeB??1));
 this.held.delete(n);if(this.sustained)this.deferred.add(n);else this.release(n);}
 sustain(on:boolean){this.sustained=on;for(const ch of [2,3,4,6])this.cc(ch,64,on?127:0);if(!on){for(const n of this.deferred)if(!this.held.has(n))this.release(n);this.deferred.clear();}}
 private release(n:number){const a=this.active.get(n);this.active.delete(n);this.deferred.delete(n);if(a)for(const r of a)this.end(r);}
 panic(){this.arpToken++;this.arpStep=0;this.arpLast=0;this.replies.clear();this.memory=[];this.pulseKey=null;this.rain=null;this.keys.clear();this.chord.clear();this.lastAttack=-Infinity;this.groupStart=-Infinity;this.density=0;this.solo=null;this.envelope=1;this.phrase++;this.noteCount=0;for(const t of this.echoes)clearTimeout(t);this.echoes.clear();for(const key of this.refs.keys()){const [ch,n]=key.split(':').map(Number);this.send([128+ch-1,n,0]);}this.refs.clear();this.active.clear();this.held.clear();this.deferred.clear();this.sustained=false;for(const ch of [2,3,4,5,6,7]){this.send([176+ch-1,64,0]);this.send([176+ch-1,123,0]);this.send([176+ch-1,120,0]);}this.values.clear();}
}


// Retain the previous chord on its original programs until its keys and sustain lift.
export class NativeMorph{
 private ear=new Listening();
 private banks:[Bank,Bank];
 private acoustic:AcousticMidi;private acousticMode=false;
 setBalance(m:Morph,value:number){
  for(const b of this.banks)b.trims.set(balanceKey(m),value);
 }

 setReliefLevel(v:number){this.acoustic.relief=v;for(const b of this.banks)b.trimRelief(v);}
 setCaptureLevel(v:number){this.acoustic.capture=v;for(const b of this.banks)b.captureFactor=v;}
 private index=0;
 private pedal=false;
 private used=[false,false];
 constructor(midi:Pick<PianoMidi,'send'>,response?:(n:number,v:number)=>void){
   this.acoustic=new AcousticMidi(midi,response);
   const channels=[8,9,11,12,13,14];
   const alternate={send:(d:number[])=>{
     const channel=channels[(d[0]&15)-1];
     return midi.send([(d[0]&240)+(channel-1),...d.slice(1)]);
   }};
   this.banks=[new Bank(midi,response,this.ear),new Bank(alternate,response,this.ear)];
 }
 configure(m:Morph,mix:number){
   if(!!m.acoustic!==this.acousticMode){this.panic();this.acousticMode=!!m.acoustic;}
   if(this.acousticMode){this.acoustic.configure(m,mix);return;}
   if(m.midiOff)mix=0;
   const current=this.banks[this.index];
   if(current.changes(m)&&current.sounding){
     current.retire();
     this.index=1-this.index;
     // A third overlapping patch reuses only the oldest bank.
     if(this.used[this.index])this.banks[this.index].panic();
   }
   const bank=this.banks[this.index];
   const changed=bank.changes(m);
   bank.configure(m,mix);
   this.used[this.index]=true;
   if(changed&&this.pedal)bank.sustain(true);
 }
 on(n:number,v:number,direct=false){if(n<21||n>108)return;if(this.acousticMode){this.acoustic.on(n,v);return;}this.ear.on(n,v,performance.now());this.banks[this.index].on(n,v,direct);}
 off(n:number){
   if(this.acousticMode){this.acoustic.off(n);return;}
   this.ear.off(n,performance.now());this.banks[this.index].off(n);
   if(this.used[1-this.index])this.banks[1-this.index].off(n);
 }
 sustain(on:boolean){
   if(this.acousticMode){this.acoustic.sustain(on);return;}
   this.ear.pedal(on);this.pedal=on;
   this.banks.forEach((b,i)=>{if(this.used[i])b.sustain(on);});
 }
 panic(){
   this.acoustic.panic();this.ear.reset();this.pedal=false;
   this.banks.forEach((b,i)=>{if(this.used[i])b.panic();});
 }
}

