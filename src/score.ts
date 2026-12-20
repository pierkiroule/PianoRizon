import {CATALOG as MORPHS,normalizeMorph,unit,type Morph} from './morph.ts';
export const LIMIT_MS=600000;
export type Note={id:string,t:number,d:number,n:number,v:number};
export type Pedal={t:number,on:boolean};
export type Setting={t:number,morph:Morph,mix:number};
export type Clip={id:string,name:string,duration:number,notes:Note[],pedals:Pedal[],settings:Setting[]};
export type Work={version:1,title:string,clips:Clip[]};
export type Event={t:number,kind:'setting',morph:Morph,mix:number}|{t:number,kind:'on'|'off',n:number,v:number}|{t:number,kind:'pedal',on:boolean}|{t:number,kind:'boundary'};
export const uid=()=>globalThis.crypto.randomUUID();
const bounded=(v:unknown,min:number,max:number,fallback=min)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
const cleanSetting=(s:Partial<Setting>|undefined,t:number):Setting=>{const base=MORPHS.find(m=>m.id===s?.morph?.id)??MORPHS[0];return {t,morph:normalizeMorph(base,s?.morph),mix:unit(bounded(s?.mix,0,1,.85))};};
export const emptyWork=():Work=>({version:1,title:'Étude sans titre',clips:[]});
export function cleanClip(raw:unknown):Clip|null{
 if(!raw||typeof raw!=='object')return null;const c=raw as Partial<Clip>;
 if(!Array.isArray(c.notes)||!Array.isArray(c.settings)||!Array.isArray(c.pedals))return null;
 const duration=Math.round(bounded(c.duration,1,LIMIT_MS,1)),notes:Note[]=[];
 for(const a of c.notes.slice(0,20000)){if(!a||typeof a.n!=='number'||typeof a.t!=='number'||typeof a.d!=='number'||!Number.isFinite(a.t)||!Number.isFinite(a.d))continue;const t=Math.round(bounded(a.t,0,duration-1));notes.push({id:typeof a.id==='string'?a.id.slice(0,80):uid(),t,d:Math.round(bounded(a.d,1,duration-t)),n:Math.round(bounded(a.n,21,108,60)),v:Math.round(bounded(a.v,1,127,80))});}
 const settings=c.settings.slice(0,20000).filter(s=>s&&typeof s.t==='number'&&Number.isFinite(s.t)).map(s=>cleanSetting(s,Math.round(bounded(s.t,0,duration)))).sort((a,b)=>a.t-b.t);
 if(!settings.length||settings[0].t>0)settings.unshift(cleanSetting(settings[0],0));
 const pedals=c.pedals.slice(0,20000).filter(p=>p&&typeof p.on==='boolean'&&typeof p.t==='number'&&Number.isFinite(p.t)).map(p=>({t:Math.round(bounded(p.t,0,duration)),on:p.on})).sort((a,b)=>a.t-b.t);
 notes.sort((a,b)=>a.t-b.t);const mono=new Map<number,Note>(),canonical:Note[]=[];for(const note of notes){const prev=mono.get(note.n);if(prev&&prev.t+prev.d>note.t){prev.d=note.t-prev.t;}mono.set(note.n,note);canonical.push(note);}
 return {id:typeof c.id==='string'?c.id.slice(0,80):uid(),name:typeof c.name==='string'?c.name.trim().slice(0,60)||'Clip':'Clip',duration,notes:canonical.filter(n=>n.d>0),settings,pedals};
}
export function cleanWork(raw:unknown):Work|null{if(!raw||typeof raw!=='object')return null;const r=raw as Partial<Work>;if(r.version!==1||!Array.isArray(r.clips))return null;let total=0;const clips:Clip[]=[];for(const c of r.clips.slice(0,60)){const clip=cleanClip(c);if(!clip||total+clip.duration>LIMIT_MS)break;total+=clip.duration;clips.push(clip);}return {version:1,title:typeof r.title==='string'?r.title.slice(0,80):'Étude',clips};}
export class Take{
 private start:number;private active=new Map<number,Note>();private notes:Note[]=[];private pedals:Pedal[]=[];private settings:Setting[]=[];private lastKey='';private lastMix=-1;private lastPedal=false;private elapsedMax=0;private limit:number;
 constructor(morph:Morph,mix:number,now:number,limit=LIMIT_MS){this.start=now;this.limit=Math.max(1,Math.min(LIMIT_MS,Math.floor(limit)));this.configure(morph,mix,now);}
 private time(now:number){const t=Math.round(bounded(now-this.start,0,this.limit));this.elapsedMax=Math.max(this.elapsedMax,t);return t;}
 on(n:number,v:number,now:number){const t=this.time(now);if(t>=this.limit||this.notes.length>=20000)return;this.off(n,now);const a={id:uid(),n,v,t,d:1};this.active.set(n,a);this.notes.push(a);}
 off(n:number,now:number){const a=this.active.get(n);if(a){a.d=Math.max(1,this.time(now)-a.t);this.active.delete(n);}}
 pedal(on:boolean,now:number){if(on===this.lastPedal)return;this.lastPedal=on;this.pedals.push({t:this.time(now),on});}
 configure(morph:Morph,mix:number,now:number){const key=JSON.stringify(morph),x=Math.round(unit(mix)*1000)/1000;if(key===this.lastKey&&Math.abs(x-this.lastMix)<.0005)return;this.lastKey=key;this.lastMix=x;const t=this.time(now);if(this.settings.length<20000)this.settings.push({t,morph:{...morph},mix:x});}
 finish(now:number,name='Improvisation'):Clip|null{const end=Math.max(1,this.time(now));for(const n of this.active.keys())this.off(n,now);if(this.lastPedal)this.pedal(false,now);if(!this.notes.length)return null;const last=Math.max(this.notes.reduce((max,n)=>Math.max(max,n.t+n.d),1),this.pedals.reduce((max,p)=>Math.max(max,p.t),0));const gestureEnd=this.settings.reduce((max,s)=>s.t<=last+3500?Math.max(max,s.t):max,0);const duration=Math.min(this.limit,end,Math.max(last,gestureEnd)+500);return cleanClip({id:uid(),name,duration,notes:this.notes,pedals:this.pedals.filter(p=>p.t<=duration),settings:this.settings.filter(s=>s.t<=duration)});}
}
export function workDuration(w:Work){return w.clips.reduce((a,c)=>a+c.duration,0);}
export function sequence(clips:Clip[]):Event[]{
 let offset=0;const events:Event[]=[];
 for(const c of clips){const local:Event[]=[];for(const s of c.settings)local.push({...s,kind:'setting'});for(const p of c.pedals)local.push({...p,kind:'pedal'});for(const n of c.notes){local.push({t:n.t,kind:'on',n:n.n,v:n.v},{t:n.t+n.d,kind:'off',n:n.n,v:0});}
 const priority={setting:0,pedal:1,off:2,on:3,boundary:4};local.sort((a,b)=>a.t-b.t||priority[a.kind]-priority[b.kind]);for(const e of local)events.push({...e,t:e.t+offset});offset+=c.duration;events.push({t:offset,kind:'boundary'});}
 return events;
}
export function remorph(c:Clip,morph:Morph):Clip{return {...c,settings:c.settings.map(s=>({...s,morph:{...morph}}))};}
export function splitClip(c:Clip,at:number):[Clip,Clip]|null{
 const t=Math.round(at);if(t<1||t>=c.duration)return null;
 const make=(from:number,to:number,name:string):Clip=>{const setting=[...c.settings].reverse().find(s=>s.t<=from)??c.settings[0];const pedal=[...c.pedals].reverse().find(p=>p.t<=from);const notes=c.notes.filter(n=>n.t<to&&n.t+n.d>from).map(n=>({...n,id:uid(),t:Math.max(n.t,from)-from,d:Math.min(n.t+n.d,to)-Math.max(n.t,from)}));return {...c,id:uid(),name,duration:to-from,notes,settings:[{...setting,t:0},...c.settings.filter(s=>s.t>from&&s.t<to).map(s=>({...s,t:s.t-from}))],pedals:[...(pedal?.on?[{t:0,on:true}]:[]),...c.pedals.filter(p=>p.t>from&&p.t<to).map(p=>({...p,t:p.t-from}))]};};
 return [make(0,t,c.name+' I'),make(t,c.duration,c.name+' II')];
}
export function midiFile(clips:Clip[],rendered?:Event[]):Uint8Array{
 // Standard MIDI file, original notes and sustain, absolute timing at 1000 ticks/s.
 const ev=(rendered??sequence(clips)).filter(e=>e.kind!=='setting');const track:number[]=[0,255,81,3,7,161,32];let previous=0;
 const vlq=(n:number)=>{const a=[n&127];while((n>>=7)>0)a.unshift((n&127)|128);return a;};
 for(const e of ev){const t=Math.max(previous,Math.round(e.t));const bytes=e.kind==='on'?[144,e.n,e.v]:e.kind==='off'?[128,e.n,0]:e.kind==='pedal'?[176,64,e.on?127:0]:[176,64,0];track.push(...vlq(t-previous),...bytes);previous=t;if(e.kind==='boundary')track.push(0,176,123,0);}
 track.push(0,255,47,0);const len=track.length;
 return Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,1,244,77,84,114,107,(len>>>24)&255,(len>>>16)&255,(len>>>8)&255,len&255,...track]);
}

