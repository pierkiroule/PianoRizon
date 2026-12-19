import {Waves} from './Console';
import {inspectAudio} from './quality';
import React,{useEffect,useRef} from 'react';
import {automatic,level,effective,type Listen} from './studio';
import type {PCM} from './edition';
type Props={initialTouch:boolean;analysis?:PCM['analysis'];hasFX?:boolean;mix:(withAir:boolean)=>void;hasAir:boolean;separate:boolean;raw:PCM;id:string;busy:boolean;live:boolean;start:(params:{current:Listen})=>void;stop:()=>void;render:(s:Listen['settings'])=>void;clear:()=>void;ready:boolean;hear:()=>void;save:(format:string,original:boolean)=>void};
export function Studio(p:Props){
 const attempted=useRef<PCM|null>(null);
 const settings=React.useMemo(()=>({...effective(automatic(p.raw,'Naturel'),level(p.raw)),spatial:true,level:-20}),[p.raw]);
 useEffect(()=>{
  if(!p.busy&&!p.ready&&attempted.current!==p.raw){attempted.current=p.raw;p.render(settings);}
 },[p.raw,p.busy,p.ready,settings,p.render]);
 const input=React.useMemo(()=>inspectAudio(p.raw.channels),[p.raw]);
 return <div className="master-step"><h3>Mon audio HD</h3><Waves pcm={p.raw}/>
 {p.separate&&p.hasAir&&<div className="work-actions">{[false,true].map(withAir=><button key={String(withAir)} disabled={p.busy} aria-pressed={withAir!==p.raw.pianoOnly} onClick={()=>{if(withAir===p.raw.pianoOnly)p.mix(withAir)}}>{withAir?'Piano + ambiance':'Piano seul'}</button>)}</div>}
 <small>{input.image} · {p.raw.rate/1000} kHz · Optimisation automatique</small>
 {p.ready?<><button className="primary" disabled={p.busy} onClick={p.hear}>Réécouter</button><div className="work-actions">{['WAV 24 bits','MP3','Vidéo'].map(f=><button key={f} disabled={p.busy} onClick={()=>p.save(f,false)}>Exporter {f}</button>)}</div></>:p.busy?<small>Production audio HD en cours…</small>:<button onClick={()=>p.render(settings)}>Relancer la production audio</button>}
 </div>;
}
