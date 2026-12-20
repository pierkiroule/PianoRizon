import {Waves} from './Console';
import {inspectAudio} from './quality';
import React,{useEffect,useRef} from 'react';
import {automatic,level,effective,type Listen} from './studio';
import type {PCM} from './edition';
type Props={analysis?:PCM['analysis'];mix:(withAir:boolean)=>void;hasAir:boolean;separate:boolean;raw:PCM;busy:boolean;render:(s:Listen['settings'])=>void;ready:boolean;hear:()=>void;hearRaw:()=>void;stems:string[];hasResonances:boolean;hasMechanics:boolean;exportStem:(key:string)=>void;save:(format:string,original:boolean)=>void};
export function Studio(p:Props){
 const attempted=useRef<PCM|null>(null);
 const settings=React.useMemo(()=>({...effective(automatic(p.raw,'Naturel'),level(p.raw)),spatial:true,level:-20}),[p.raw]);
 useEffect(()=>{
  if(!p.busy&&!p.ready&&attempted.current!==p.raw){attempted.current=p.raw;p.render(settings);}
 },[p.raw,p.busy,p.ready,settings,p.render]);
 const input=React.useMemo(()=>inspectAudio(p.raw.channels),[p.raw]);
 return <div className="master-step"><h3>Mon audio HD</h3><Waves pcm={p.raw}/>
 {p.separate&&p.hasAir&&<div className="work-actions">{[false,true].map(withAir=><button key={String(withAir)} disabled={p.busy} aria-pressed={withAir!==p.raw.pianoOnly} onClick={()=>{if(withAir===p.raw.pianoOnly)p.mix(withAir)}}>{withAir?'Avec paysage':'Sans paysage'}</button>)}</div>}
 <small>Finition automatique · {p.raw.rate/1000} kHz</small>
 <details><summary>Qualité et comparaison</summary><small>{input.image} · {p.raw.rate/1000} kHz · Source USB · optimisation automatique</small>
 {p.analysis&&<small>Final · {p.analysis.lufs.toFixed(1)} LUFS · {p.analysis.tp.toFixed(1)} dBTP · mono {p.analysis.monoLoss.toFixed(1)} dB</small>}
 {p.ready&&<button disabled={p.busy} onClick={p.hearRaw}>Comparer à la capture</button>}</details>
 {p.ready?<><button className="primary" disabled={p.busy} onClick={p.hear}>Écouter le rendu HD</button><div className="work-actions">{['WAV 24 bits','MP3','Vidéo'].map(f=><button key={f} disabled={p.busy} onClick={()=>p.save(f,false)}>Exporter {f}</button>)}</div></>:p.busy?<small>Production audio HD en cours…</small>:<button onClick={()=>p.render(settings)}>Relancer la production audio</button>}
 <details><summary>Pistes indépendantes · WAV 24 bits</summary><div className="work-actions"><button disabled={p.busy} onClick={()=>p.exportStem('source')}>Capture USB</button>{p.stems.map(key=><button key={key} disabled={p.busy} onClick={()=>p.exportStem(key)}>{key.split(':').at(-1)}</button>)}{p.hasMechanics&&<button disabled={p.busy} onClick={()=>p.exportStem('mechanics')}>Mécanique stéréo</button>}{p.hasResonances&&<button disabled={p.busy} onClick={()=>p.exportStem('resonances')}>Résonances stéréo</button>}</div><small>Les rejeux alignés et les résonances sont des pistes de travail avant finition, pas des copies à empiler sur le master.</small></details>
 </div>;
}
