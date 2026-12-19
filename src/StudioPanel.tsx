import {Waves} from './Console';
import {inspectAudio,dbPeak} from './quality';
import React,{useEffect,useRef,useState} from 'react';
import {automatic,level,effective,modes,type Recipe,type Listen} from './studio';
import type {PCM} from './edition';
import type {Seat} from './scene'
type Props={initialTouch:boolean;analysis?:PCM['analysis'];hasFX?:boolean;mix:(withAir:boolean)=>void;hasAir:boolean;separate:boolean;raw:PCM;id:string;busy:boolean;live:boolean;start:(params:{current:Listen})=>void;stop:()=>void;render:(s:Listen['settings'])=>void;clear:()=>void;ready:boolean;hear:()=>void;save:(format:string,original:boolean)=>void};
export function Studio(p:Props){
 const key='pianorizon-recipe-'+p.id;
 const [r,set]=useState<Recipe>(()=>{try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(saved&&Object.hasOwn(modes,saved.mode)&&saved.settings)return saved;}catch{}return automatic(p.raw,'Naturel');});
 const [dry,A]=useState(true),[open,show]=useState(false),[loop,L]=useState(false),[from,F]=useState(0),[to,T]=useState(p.raw.frames/p.raw.rate);
 const duration=p.raw.frames/p.raw.rate,base=React.useMemo(()=>level(p.raw),[p.raw]);
 const [seat,place]=useState<Seat>('Confident'),[phones,headphones]=useState(false),[touch,texture]=useState(p.initialTouch)
 const [spatial,setSpatial]=useState(true);
 const s={...effective(r,base),scene:{seat,phones,touch},spatial:p.raw.channels.length===1&&spatial&&r.amount>0},params=useRef<Listen>({settings:s,dry,loop,from,to,rawLevel:base});
 params.current={settings:s,dry:dry||!r.amount,loop,from,to,rawLevel:base};
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(r));}catch{}},[r,key]);
 function update(next:Recipe){set(next);A(false);p.clear();}
 const lock=p.busy&&!p.live;
 const input=React.useMemo(()=>p.raw.input??inspectAudio(p.raw.channels),[p.raw]);
 const choice=(name:string,selected:boolean,action:()=>void)=><button type="button" key={name} disabled={p.busy} className={selected?'selected':''} aria-pressed={selected} onClick={()=>{action();p.clear()}}>{name}</button>
 const formats=(original:boolean)=><div className="work-actions">{['WAV 24 bits','MP3','Vidéo'].map(f=><button key={f} disabled={p.busy} onClick={()=>p.save(f,original)}>{f}</button>)}</div>;
 return <div className="master-step"><h3>Ma prise audio</h3><Waves pcm={p.raw}/>{p.hasFX&&<small>Audio FX enregistré. Écoute les effets après « Préparer l’export ». L’original reste sans effets audio.</small>}
 {p.separate&&p.hasAir&&<>
 <div className="work-actions" role="group" aria-label="Contenu de l’export">
 {[false,true].map(withAir=><button key={String(withAir)} disabled={p.busy} aria-pressed={withAir!==p.raw.pianoOnly} className={withAir!==p.raw.pianoOnly?'selected':''} onClick={()=>{if(withAir===p.raw.pianoOnly)p.mix(withAir)}}>{withAir?'Piano + ambiance':'Piano seul'}</button>)}
 </div>
 <small>{p.raw.pianoOnly?'O•° conservés, sans Grain ni boucle.':'Ambiance ajoutée hors ligne.'} Ce choix s’applique à l’écoute et à tous les exports. Changer de mix demande de recalculer le master.</small></>}
 {!p.separate&&p.hasAir&&<small>Ancienne capture avec ambiance intégrée. Refais la capture USB depuis le MIDI pour obtenir le piano seul.</small>}
 <div className="input-readout"><strong>{input.image} · {p.raw.rate/1000} kHz</strong>
 <span>G {dbPeak(input.left)}{input.image!=='Mono'&&'   /   D '+dbPeak(input.right)}</span></div>
 {p.raw.channels.length===1&&<><small>Original mono conservé. Le Studio peut créer une image stéréo à partir de cette prise.</small>
 <label><input type="checkbox" checked={spatial} disabled={lock} onChange={e=>{setSpatial(e.target.checked);p.clear();show(true);A(false)}}/> Élargir le piano mono</label></>}
 <button className="primary" disabled={lock} onClick={()=>p.live?p.stop():p.start(params)}>{p.live?'Arrêter l’écoute':dry?'Écouter l’original':'Préécouter le traitement'}</button>
 <details><summary>Exporter l’original{p.separate?(p.raw.pianoOnly?" · piano seul":" · avec ambiance"):""}</summary>{formats(true)}</details>
 <h3>Mon espace d’écoute</h3>
 <div className="work-actions">{choice('Stéréo',!phones,()=>headphones(false))}{choice('Immersion',phones,()=>headphones(true))}</div>
 <small>{phones?'Casque · réflexions binaurales et matières en 3D':'Enceintes · piano stable et scène stéréo'}</small>
 <div className="work-actions">{(['Pianiste','Confident','Auditeur'] as Seat[]).map(name=>choice(name,name===seat,()=>place(name)))}</div>
 <small>{seat==='Pianiste'?'Au clavier · mécanique proche et pièce discrète':seat==='Confident'?'À côté du piano · équilibre entre bois et espace':'Dans la salle · profondeur et réflexions plus longues'}</small>
 <label><input type="checkbox" checked={touch} disabled={p.busy} onChange={e=>{texture(e.target.checked);p.clear()}}/> Présence · bois et froissements</label>
 {p.ready?<><button className="primary" disabled={p.busy} onClick={p.hear}>Écouter le master</button>
 {p.analysis&&<small role="status">{p.analysis.lufs.toFixed(1)} LUFS · {p.analysis.tp.toFixed(1)} dBTP estimés · {p.analysis.monoLoss< -4?'Vérifier le rendu mono':'Repli mono '+p.analysis.monoLoss.toFixed(1)+' dB'}</small>}
 {formats(false)}</>:<button className="primary" disabled={p.busy} onClick={()=>p.render({...s,level:-20})}>Créer le master {phones?'immersif':'stéréo'}</button>}
 <small>WAV 24 bits pour la distribution. Le master privilégie les nuances et garde une marge sur les crêtes.</small>
 {!open?<button disabled={lock} onClick={()=>{show(true);A(false);}}>Affiner le son</button>:<>
 <div className="work-actions">{['Original','Sublimé'].map((name,i)=><button key={name} disabled={lock} aria-pressed={dry===(i===0)} className={dry===(i===0)?'selected':''} onClick={()=>A(i===0)}>{name}</button>)}</div>
 <div className="master-presets">{Object.entries(modes).map(([name,label])=><button key={name} disabled={lock} aria-pressed={r.mode===name} onClick={()=>update(automatic(p.raw,name,r.amount))}><strong>{name}</strong><small style={{display:'block',marginTop:5}}>{label}</small></button>)}</div>
 <label>Intensité · {r.amount} %<input type="range" min="0" max="100" disabled={lock} value={r.amount} onChange={e=>update({...r,amount:+e.target.value})}/></label>
 <details><summary>Réglages fins</summary><div className="master-sliders">{([['warmth','Chaleur',-5,5],['air','Clarté',-5,5],['space','Espace',0,30],['width','Largeur',50,140],['dynamics','Compression',0,60],] as const).map(([k,label,min,max])=><label key={k}>{label} · {r.settings[k]}<input type="range" min={min} max={max} step=".5" value={r.settings[k]} disabled={lock||(k==='width'&&p.raw.channels.length===1)} onChange={e=>update({...r,settings:{...r.settings,[k]:+e.target.value}})}/></label>)}</div></details>
 <label className="local-check"><input type="checkbox" checked={loop} disabled={p.busy} onChange={e=>L(e.target.checked)}/>Écouter un passage en boucle</label>
 {loop&&<><label>Début · {from.toFixed(1)} s<input disabled={p.busy} type="range" min={0} max={to-.25} step=".1" value={from} onChange={e=>F(+e.target.value)}/></label><label>Fin · {to.toFixed(1)} s<input disabled={p.busy} type="range" min={from+.25} max={duration} step=".1" value={to} onChange={e=>T(+e.target.value)}/></label></>}

 <small>La préécoute rapide exclut la scène spatiale. Écoute le master pour juger le rendu final.</small></>}
 </div>;
}

