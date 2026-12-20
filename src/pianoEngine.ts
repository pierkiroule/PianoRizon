import {AcousticMidi} from './acousticMidi.ts';
import {balanceKey} from './equilibre.ts';
import type {Morph} from './morph.ts';
import type {Event} from './score.ts';
import type {NativeMorph} from './nativeMorph.ts';

type Port={send:(data:number[])=>boolean};
// Modern sessions only allocate the single-voice CFX engine. The historic
// orchestration banks are loaded explicitly before an archived score is played.
export class PianoEngine {
 private acoustic:AcousticMidi;
 private legacy?:NativeMorph;
 private active:'acoustic'|'legacy'='acoustic';
 private capture=1;private relief=1;
 private trims=new Map<string,{m:Morph;value:number}>();
 private port:Port;private response?:(n:number,v:number)=>void;
 constructor(port:Port,response?:(n:number,v:number)=>void){this.port=port;this.response=response;this.acoustic=new AcousticMidi(port);}
 async prepare(events:Event[]){
  if(this.legacy||!events.some(e=>e.kind==='setting'&&!e.morph.acoustic))return;
  const {NativeMorph}=await import('./nativeMorph.ts');
  this.legacy=new NativeMorph(this.port,this.response);
  this.legacy.setCaptureLevel(this.capture);this.legacy.setReliefLevel(this.relief);
  for(const {m,value} of this.trims.values())this.legacy.setBalance(m,value);
 }
 configure(m:Morph,mix:number){
  const next=m.acoustic?'acoustic':'legacy';
  if(next!==this.active){this.panic();this.active=next;}
  if(next==='legacy'){
   if(!this.legacy)throw Error('Moteur historique non préparé.');
   this.legacy.configure(m,mix);
  }else this.acoustic.configure({...m,arp:'off'},mix);
 }
 on(n:number,v:number){if(this.active==='legacy')this.legacy?.on(n,v);else this.acoustic.on(n,v);}
 off(n:number){if(this.active==='legacy')this.legacy?.off(n);else this.acoustic.off(n);}
 sustain(on:boolean){if(this.active==='legacy')this.legacy?.sustain(on);else this.acoustic.sustain(on);}
 setCaptureLevel(v:number){this.capture=v;this.acoustic.capture=v;this.legacy?.setCaptureLevel(v);}
 setReliefLevel(v:number){this.relief=v;this.acoustic.relief=v;this.legacy?.setReliefLevel(v);}
 setBalance(m:Morph,value:number){this.trims.set(balanceKey(m),{m,value});this.legacy?.setBalance(m,value);}
 panic(){if(this.active==='legacy')this.legacy?.panic();else this.acoustic.panic();}
}
