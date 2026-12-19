import React,{useEffect,useRef,useState} from 'react'
import page from './vivarium/book-flip.wav?url'
import book from './vivarium/book-place.wav?url'
import creak from './vivarium/door-creak.wav?url'

const sounds=[
 [page,'Page tournée','Papier · froissement · 0,40 s'],
 [book,'Livre posé','Impact · mat · 0,25 s'],
 [creak,'Porte ancienne','Grincement · bois · 0,82 s']
]
export function Vivarium({busy}:{busy:boolean}){
 const player=useRef<HTMLAudioElement>(null)
 const [error,setError]=useState(false)
 function stop(){player.current?.pause()}
 useEffect(()=>{if(busy)stop()},[busy])
 function preview(url:string){
  const audio=player.current
  if(!audio||busy)return
  stop()
  setError(false)
  audio.src=url
  audio.volume=.24
  audio.play().catch(e=>{if(e.name!=='AbortError')setError(true)})
 }
 return <details className="atelier-details" onToggle={e=>{if(!e.currentTarget.open)stop()}}>
  <summary>Vivarium •° · Maison ancienne</summary>
  <p>Écoute les trois matières séparément.</p>
  <audio ref={player} preload="none"/>
  {sounds.map(([url,name,tags])=><div key={name} className="study-row">
   <button type="button" disabled={busy} onClick={()=>preview(url)}>▶ {name}</button>
   <small>{tags}</small>
  </div>)}
  {error&&<p role="alert">Lecture impossible sur cet appareil.</p>}
  <small>Kenney · RPG Audio · CC0 · WAV 48 kHz</small>
 </details>
}
