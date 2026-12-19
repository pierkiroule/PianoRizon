import React,{useEffect,useRef,useState} from 'react'
import {library,MECHANICS,HOME,ALL,KEYS,PEDALS,prepareBank} from './bank'
import {padContext,unlock} from './air'

type Props={active:boolean;mask:number;level:number;busy:boolean;change:(m:number,v:number)=>void;play:()=>void;save:(name:string)=>boolean}
export function Vivarium({active,mask,level,busy,change,play,save}:Props){
 const [msg,say]=useState(''),[name,title]=useState(''),[playing,show]=useState(-1)
 const source=useRef<AudioBufferSourceNode|null>(null),ticket=useRef(0)
 function stop(){
  ticket.current++
  source.current?.stop()
  source.current=null
 }
 useEffect(()=>()=>stop(),[])
 useEffect(()=>{if(busy){stop();show(-1)}},[busy])
 async function preview(i:number){
  stop()
  const id=ticket.current
  if(i===playing){show(-1);return}
  show(i);say('')
  try{
   await unlock()
   const c=padContext()!,samples=await prepareBank(c)
   if(ticket.current!==id)return
   const s=c.createBufferSource(),g=c.createGain()
   source.current=s;s.buffer=samples[i];g.gain.value=.18
   s.connect(g).connect(c.destination)
   s.onended=()=>{if(ticket.current===id){show(-1);source.current=null}}
   s.start()
  }catch{if(ticket.current===id){show(-1);say('Lecture impossible. Rouvre le Vivarium pour réessayer.')}}
 }
 const count=library.filter((_,i)=>mask&(1<<i)).length
 function choose(m:number){
  say('')
  change(m,active?level:.48)
 }
 return <details className="atelier-details" onToggle={e=>{if(!e.currentTarget.open){stop();show(-1)}}}>
  <summary>Vivarium •° · {active?count+' sons actifs':'11 sons à explorer'}</summary>
  <p>Choisis un milieu ou coche tes sons. Il remplace l’ambiance en cours et conserve le timbre du piano.</p>
  <div className="work-actions">{([[MECHANICS,'Mécanique'],[HOME,'Maison'],[ALL,'Les deux']] as const).map(([m,label])=>
   <button key={m} disabled={busy} aria-pressed={active&&mask===m} className={active&&mask===m?'selected':''} onClick={()=>choose(m)}>{label}</button>)}</div>
  {([[KEYS,'Marteaux','Le registre choisit le marteau au relâchement.'],[PEDALS,'Pédale','Appui et retour de la pédale forte.'],[HOME,'Maison ancienne','Une matière à la fois, au fil des phrases.']] as const).map(([bits,label,hint])=>
   <details key={bits} className="atelier-details">
    <summary>{label} · {library.filter((_,i)=>bits&mask&(1<<i)).length} / {library.filter((_,i)=>bits&(1<<i)).length}</summary>
    <small>{hint}</small>
    {library.map((s,i)=>bits&(1<<i)?<div key={s.name} style={{display:'flex',alignItems:'center',gap:8,marginBlock:10}}>
     <label style={{flex:1}}><input type="checkbox" disabled={busy} checked={!!(mask&(1<<i))} onChange={()=>choose(mask^(1<<i))}/> {s.name}<br/><small>{s.tag}</small></label>
     <button style={{minWidth:44,minHeight:44}} disabled={busy} aria-label={(playing===i?'Arrêter ':'Écouter ')+s.name} onClick={()=>void preview(i)}>{playing===i?'■':'▶'}</button>
    </div>:null)}
   </details>)}
  {active&&<>
   <label>Volume du milieu · {Math.round(level*100)} %<input style={{width:'100%'}} type="range" min="0" max="1" step=".01" value={level} disabled={busy} onChange={e=>change(mask,+e.target.value)}/></label>
   <div className="work-actions"><button className="primary" disabled={busy} onClick={play}>Jouer au piano</button><button disabled={busy} onClick={()=>choose(0)}>Désactiver</button></div>
   <div className="study-save"><input value={name} onChange={e=>title(e.target.value)} aria-label="Nom de l’Orizon" maxLength={40} placeholder="Nom de mon O•°"/><button disabled={busy} onClick={()=>say(save(name.trim())?'Enregistré dans Mes O•°.':'Collection pleine.')}>Garder cet O•°</button></div>
  </>}
  <small role="status">{msg}</small>
  <details><summary>Crédits des enregistrements</summary>
   <p>Salamander Grand Piano v3 · Alexander Holm · Yamaha C5 · SFZ par kinwie, réaccordage de Markus Fiedler. Filtrage, mono, normalisation, conversion WAV et coupe de la pédale.</p>
   <a href="https://github.com/sfzinstruments/SalamanderGrandPiano">Source</a> · <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>
   <p>Maison · Kenney, RPG Audio · CC0 · conversion WAV par jinglescript.</p>
  </details>
 </details>
}
