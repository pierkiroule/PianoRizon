import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {ALL,normalizeMorph,type Morph} from './morph'
import {HORIZONS} from './horizons'
import {normalizeStudy,readPreset,type Study} from './collection'
import {Take,cleanWork,emptyWork,type Clip,type Work} from './score'
import {airNote,airRelease,airPedal,configureAir,isolatedCapture,padContext,pickSound,silence,startFileLoop,unlock} from './air'
import {listSounds,type Sound} from './sounds'
import {ResonantPiano} from './instrument'
import {pianoEvent} from './performance'
import {prepareBank,VIVARIUM} from './bank'
import {archive} from './studio'
import {wav24,download,type PCM} from './edition'
import {previewPCM} from './mastering'
import {studioSource,studioVariant,type StudioSource} from './studioRender'
import {studioModes,previewWindow,type StudioMode} from './studioMix'
import {nativeStudioCapture} from './studioCapture'
import './simple.css'

type Page='Impro'|'Labo'|'Studio'
const read=(key:string)=>{try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}}
const write=(key:string,value:unknown)=>localStorage.setItem(key,JSON.stringify(value))
const savedInstrument=read('po-instrument')
const shared=readPreset(location.hash)
const featured=HORIZONS
const base=ALL.find(m=>m.id===(shared?.morph.id??savedInstrument?.id))??featured[0]
const factory=featured.find(m=>m.id===base.id)??featured[0]
const oldStudy=read('morphopiano-studies-v1')
const personal=Array.isArray(oldStudy)&&oldStudy.some(x=>x?.name===savedInstrument?.custom?.name&&x?.morph?.id===base.id)
const preserve=!!savedInstrument?.custom&&(personal||savedInstrument.custom.air===4||savedInstrument.custom.horizonKind)
const initial=shared?.morph??(preserve?normalizeMorph(base,savedInstrument.custom):factory)
function studiesFromDisk():Study[]{const a=read('morphopiano-studies-v1');return Array.isArray(a)?a.map(normalizeStudy).filter((x):x is Study=>!!x):[]}
const caption=(c:Clip)=>Math.round(c.duration/1000)+' s'
const err=(e:unknown)=>e instanceof Error?e.message:String(e)
function App(){
 const [page,setPage]=useState<Page>('Impro'),[horizon,setHorizon]=useState<Morph>(initial)
 const [mix,setMix]=useState<number>(shared?.mix??(Number.isFinite(savedInstrument?.mix)?Math.min(1,Math.max(0,savedInstrument.mix)):.65))
 const [studies,setStudies]=useState(studiesFromDisk),[sounds,setSounds]=useState<Sound[]>([])
 const [work,setWork]=useState<Work>(()=>cleanWork(read('morphopiano-work-v1'))??emptyWork())
 const [selected,select]=useState<string>(''),[recording,setRecording]=useState(false),[busy,setBusy]=useState(false)
 const [status,setStatus]=useState(''),[connection,setConnection]=useState(''),[connecting,setConnecting]=useState(false)
 const [activity,setActivity]=useState(0),[name,setName]=useState(''),[expert,setExpert]=useState(false)
 const [capture,setCapture]=useState(false),[readyAudio,setReadyAudio]=useState(false)
 const [devices,setDevices]=useState<MIDIInput[]>([]),[master,setMaster]=useState<{id:string;mode:StudioMode;pcm:PCM}|null>(null)
 const [studioMode,setStudioMode]=useState<StudioMode>('Horizon'),[sourceKind,setSourceKind]=useState(''),[progress,setProgress]=useState(0)
 const sourceRef=useRef<StudioSource|null>(null),midiChannel=useRef(0)
 const [listening,setListening]=useState(false)
 const input=useRef<MIDIInput|null>(null),access=useRef<MIDIAccess|null>(null),engine=useRef<ResonantPiano|null>(null)
 const state=useRef({horizon,mix,work,recording,busy,capture});state.current={horizon,mix,work,recording,busy,capture}
 const held=useRef(new Set<number>()),sustain=useRef(false),middle=useRef(0),gesture=useRef(0),take=useRef<Take|null>(null),armed=useRef(false),timeout=useRef(0)
 const controller=useRef<AbortController|null>(null),file=useRef<HTMLInputElement>(null),mic=useRef<MediaStream|null>(null)
 const soundRequest=useRef(0),switching=useRef(false),initialAudio=useRef<Promise<void>|null>(null)
 const pageRef=useRef(page);pageRef.current=page
 const action=useRef<(e:ReturnType<typeof pianoEvent>)=>void>(()=>{})
 const clip=work.clips.find(c=>c.id===selected)??work.clips.at(-1)
 function tell(s:string){setStatus(s)}
 function soundProfile(m=state.current.horizon,x=state.current.mix):Morph{return {...m,airLevel:(m.airLevel??.35)*x,autoAir:m.autoAir??true,midiOff:false,audioFX:false,resonance:undefined}}
 async function activate(){
  if(!initialAudio.current)initialAudio.current=(async()=>{
   await unlock();engine.current??=new ResonantPiano(padContext()!)
   const m=state.current.horizon
   if(m.air===4&&m.soundId)try{await pickSound(m.soundId)}catch{tell('Paysage absent. Réimporte-le dans le Labo.');setHorizon({...m,air:0,soundId:undefined});state.current.horizon={...m,air:0,soundId:undefined}}
   if(state.current.horizon.air===VIVARIUM)await prepareBank(padContext()!)
   configureAir(soundProfile());if(m.air===4&&!m.autoAir)startFileLoop()
   setReadyAudio(true)
  })().catch(e=>{initialAudio.current=null;throw e})
  await initialAudio.current
  await unlock()
 }
 function updateSound(m:Morph,x=state.current.mix){
  if(!padContext()||switching.current)return
  const p=soundProfile(m,x);configureAir(p);if(p.air===4&&!p.autoAir)startFileLoop()
  take.current?.configure(p,x,performance.now())
 }
 function apply(m:Morph){setHorizon(m);state.current.horizon=m;updateSound(m)}
 async function choose(m:Morph,x=state.current.mix){
  if(state.current.busy||state.current.capture||switching.current)return
  const version=++soundRequest.current
  switching.current=true
  try{
   if(m.air===4&&m.soundId){await activate();await pickSound(m.soundId)}
   if(m.air===VIVARIUM){await activate();await prepareBank(padContext()!)}
   if(version!==soundRequest.current)return
   switching.current=false;silence();engine.current?.reset();setExpert(false);setMix(x);state.current.mix=x;apply(m)
  }catch(e){tell(err(e))}
  finally{switching.current=false}
 }
 function presence(x:number){setMix(x);state.current.mix=x;updateSound(state.current.horizon,x)}
 function stopGesture(){clearInterval(gesture.current);gesture.current=0;middle.current=0}
 function finish(){
  clearTimeout(timeout.current);armed.current=false;setRecording(false)
  const t=take.current;take.current=null;if(!t){tell('');updateSound(state.current.horizon);return}
  const c=t.finish(performance.now(),'Impro · '+new Date().toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))
  if(!c){tell('Aucune note enregistrée.');return}
  const next={...state.current.work,clips:[...state.current.work.clips,c]}
  try{write('morphopiano-work-v1',next)}catch{tell('Stockage plein. Exporte cette prise avant de fermer.')}
  setWork(next);state.current.work=next;select(c.id);setMaster(null);sourceRef.current=null;setSourceKind('');silence();setPage('Studio')
 }
 function resetKeys(){stopGesture();for(const n of held.current){take.current?.off(n,performance.now());airRelease(n)}held.current.clear();sustain.current=false;take.current?.pedal(false,performance.now());airPedal(false);engine.current?.reset()}
 action.current=(e)=>{
  if(!e||state.current.busy||state.current.capture||document.hidden||pageRef.current==='Studio')return
  const c=padContext(),t=c?.currentTime??0,now=performance.now(),p=soundProfile(),x=state.current.mix
  if(e.kind==='reset'){resetKeys();return}
  if(e.kind==='middle'){
   if(e.on&&!gesture.current){middle.current=now;let dir=x>.5?-1:1;gesture.current=window.setInterval(()=>{let value=state.current.mix+dir*.012;if(value<0||value>1){dir*=-1;value=Math.min(1,Math.max(0,value))}presence(value)},90)}
   else if(!e.on)stopGesture()
   return
  }
  if(e.kind==='sustain'){sustain.current=e.on;take.current?.pedal(e.on,now);airPedal(e.on);engine.current?.sustain(e.on,t);return}
  if(e.kind==='on'){
   if(armed.current&&!take.current){armed.current=false;take.current=new Take(p,x,now,180000);if(sustain.current)take.current.pedal(true,now);timeout.current=window.setTimeout(finish,180000);tell('Enregistrement en cours')}
   take.current?.on(e.n,e.v,now);held.current.add(e.n);setActivity(e.v/127)
   engine.current?.on(e.n,e.v,t,p,x)
   airNote(e.n,e.v)
  }else if(e.kind==='off'){
   held.current.delete(e.n);take.current?.off(e.n,now);airRelease(e.n);engine.current?.off(e.n,t)
   if(!held.current.size)setActivity(0)
  }
 }
 async function bind(port:MIDIInput){
  if(input.current===port)return
  if(input.current){input.current.onmidimessage=null;void input.current.close()}
  resetKeys();await port.open();if(port.state==='disconnected')return
  input.current=port;port.onmidimessage=e=>{if(e.data){if((e.data[0]&240)===144&&e.data[2]>0&&!controller.current)midiChannel.current=e.data[0]&15;action.current(pianoEvent(e.data))}}
  setConnection(port.name||'Piano connecté');tell('')
 }
 function refresh(a:MIDIAccess){
  const ports=[...a.inputs.values()].filter(p=>p.state==='connected')
  setDevices(ports)
  if(input.current?.state==='disconnected'){input.current.onmidimessage=null;input.current=null;resetKeys();setConnection('');if(take.current)finish()}
  if(!input.current&&ports.length===1)void bind(ports[0]).catch(e=>tell(err(e)))
 }
 async function connect(){
  if(connecting)return
  setConnecting(true);tell('')
  try{
   await activate()
   if(!navigator.requestMIDIAccess)throw Error('Ce navigateur ne permet pas la connexion au piano. Utilise un navigateur compatible Web MIDI.')
   const a=access.current??await navigator.requestMIDIAccess({sysex:false});access.current=a
   a.onstatechange=()=>refresh(a);refresh(a)
   const ports=[...a.inputs.values()].filter(p=>p.state==='connected')
   if(!ports.length)tell('Branche ton piano avec un câble USB de données.')
   else if(ports.length===1)await bind(ports[0])
   else tell('Choisis ton piano.')
  }catch(e){tell(err(e))}finally{setConnecting(false)}
 }
 async function record(){
  if(recording){finish();return}
  if(busy||capture)return
  if(!input.current){tell('Connecte ton piano pour enregistrer.');return}
  if(work.clips.length>=60||work.clips.reduce((a,c)=>a+c.duration,0)>420000){tell('Mémoire des prises presque pleine. Supprime une ancienne prise après export.');return}
  try{await activate();resetKeys();silence();configureAir(soundProfile());armed.current=true;setRecording(true);tell('Joue ta première note.')}
  catch(e){tell(err(e))}
 }
 async function importSound(f?:File,id=''){
  if(state.current.busy||state.current.recording)return
  setBusy(true);tell('Le paysage prend forme…')
  try{await activate();const s=await pickSound(id,f);setSounds(old=>[s,...old.filter(x=>x.id!==s.id)])
   silence();apply({...state.current.horizon,air:4,soundId:s.id,airLevel:.58,autoAir:true});setName(s.name.replace(/\.[^.]+$/,'').slice(0,40));tell('')
  }catch(e){tell(err(e))}finally{setBusy(false)}
 }
 async function captureLandscape(){
  if(capture||busy||recording)return
  setCapture(true);tell('Écoute du paysage · 10 secondes')
  let result:File|undefined
  try{
   await activate();resetKeys()
   result=await isolatedCapture(async()=>{
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});mic.current=stream
    try{
     const rec=new MediaRecorder(stream),parts:Blob[]=[]
     const blob=await new Promise<Blob>((ok,no)=>{
      rec.ondataavailable=e=>parts.push(e.data);rec.onerror=()=>no(Error('Capture interrompue.'));rec.onstop=()=>ok(new Blob(parts,{type:rec.mimeType}));rec.start();window.setTimeout(()=>{if(rec.state!=='inactive')rec.stop()},10000)
     })
     const ext=blob.type.includes('mp4')?'m4a':blob.type.includes('ogg')?'ogg':'webm'
     return new File([blob],'Paysage '+new Date().toLocaleTimeString('fr-FR').replaceAll(':','-')+'.'+ext,{type:blob.type})
    }finally{stream.getTracks().forEach(t=>t.stop());mic.current=null}
   })
  }catch(e){tell(err(e))}finally{setCapture(false)}
  if(result)await importSound(result);else updateSound(state.current.horizon)
 }
 function keep(){
  if(studies.length>=40){tell('Collection pleine.');return}
  const label=name.trim()||horizon.name+' · '+(studies.length+1),m={...horizon,name:label}
  const next=[{id:crypto.randomUUID(),name:label,morph:m,mix},...studies]
  try{write('morphopiano-studies-v1',next);setStudies(next);apply(m);setName('');setPage('Impro');tell('Horizon conservé.')}
  catch{tell('Stockage indisponible.')}
 }
 async function getMaster(c:Clip,signal:AbortSignal){
  if(master?.id===c.id&&master.mode===studioMode)return master.pcm
  if(sourceRef.current?.id!==c.id){
   let original=await archive(c.id).catch(()=>undefined)
   // New recordings keep MIDI as the portable fallback. Capture real audio only
   // from an unambiguous matched USB device with all app output suspended.
   if(!original&&input.current)try{
    original=await nativeStudioCapture(c,input.current,access.current,midiChannel.current,signal,tell)
    if(original)await archive(c.id,original).catch(()=>{})
   }catch(e){if(signal.aborted)throw e;tell('Audio du piano indisponible · rendu avec le piano de studio.')}
   signal.throwIfAborted()
   sourceRef.current=await studioSource(c,original,signal)
   setSourceKind(sourceRef.current.kind)
  }
  tell('Équilibre du piano et du paysage…')
  const pcm=await studioVariant(sourceRef.current,c,studioMode,signal)
  signal.throwIfAborted();setMaster({id:c.id,mode:studioMode,pcm});return pcm
 }
 async function studio(play:boolean,full=false){
  if(!clip||controller.current)return
  const ctrl=new AbortController();controller.current=ctrl;setBusy(true);setListening(play);setProgress(0);tell('Préparation du rendu stéréo…');resetKeys();silence()
  try{
   const pcm=await getMaster(clip,ctrl.signal);ctrl.signal.throwIfAborted()
   if(play){const window=full?undefined:previewWindow(clip.duration,clip.notes);tell('Écoute · '+studioMode);await previewPCM(pcm,ctrl.signal,ms=>setProgress(ms/((window?.seconds??pcm.frames/pcm.rate)*1000)),()=>{},window)}
   else{download(wav24(pcm),clip.name.replace(/[^\p{L}\p{N} -]/gu,'')+' - '+studioMode+'.wav');tell('WAV stéréo 24 bits exporté.')}
   if(play)tell('')
  }catch(e){tell(ctrl.signal.aborted?'Arrêté.':err(e))}finally{controller.current=null;setBusy(false);setListening(false);setProgress(0)}
 }
 function remove(c:Clip){
  if(!confirm('Supprimer cette improvisation ?'))return
  const next={...work,clips:work.clips.filter(x=>x.id!==c.id)}
  try{write('morphopiano-work-v1',next);setWork(next);setMaster(null);sourceRef.current=null;setSourceKind('');select('');void archive(c.id,null).catch(()=>{})}catch{tell('Suppression impossible.')}
 }
 useEffect(()=>{
  let active=true
  if(navigator.requestMIDIAccess&&navigator.permissions)void navigator.permissions.query({name:'midi',sysex:false} as PermissionDescriptor).then(async p=>{
   if(!active||p.state!=='granted'||access.current)return
   const a=await navigator.requestMIDIAccess({sysex:false});if(!active||access.current)return
   access.current=a;a.onstatechange=()=>refresh(a);refresh(a)
  }).catch(()=>{})
  return()=>{active=false}
 },[])
 useEffect(()=>{listSounds().then(setSounds).catch(()=>{});return()=>{mic.current?.getTracks().forEach(t=>t.stop());controller.current?.abort();clearTimeout(timeout.current);stopGesture();input.current?.close();if(access.current)access.current.onstatechange=null;engine.current?.dispose();silence()}},[])
 useEffect(()=>{try{write('po-instrument',{id:horizon.id,custom:horizon,mix,air:horizon.air,airLevel:horizon.airLevel,soundId:horizon.soundId})}catch{}},[horizon,mix])
 useEffect(()=>{const hidden=()=>{if(document.hidden){controller.current?.abort();resetKeys();if(take.current)finish();silence()}else if(initialAudio.current&&!state.current.busy)updateSound(state.current.horizon)};document.addEventListener('visibilitychange',hidden);return()=>document.removeEventListener('visibilitychange',hidden)},[])
 const blocked=busy||capture
 const options=[...featured.map(m=>({key:m.id,label:m.name,m,mix})),...studies.map(s=>({key:s.id,label:s.name,m:s.morph,mix:s.mix}))]
 const chosen=studies.find(s=>s.name===horizon.name&&s.morph.id===horizon.id)?.id??horizon.id
 const step=(d:number)=>{const i=options.findIndex(o=>o.key===chosen),next=options[(Math.max(0,i)+d+options.length)%options.length];void choose(next.m,next.mix)}
 const switchPage=(p:Page)=>{if(blocked)return;if(recording&&p!=='Impro'){finish();if(p!=='Studio')setPage(p)}else setPage(p);tell('');if(p==='Studio')silence();else if(readyAudio)updateSound(horizon)}
 const landscape=sounds.find(s=>s.id===horizon.soundId)
 return <main className="simple-app">
  <header><span className="brand">pian<span>O</span>rizon<sup>•°</sup></span><button className="connection" disabled={blocked||connecting} onClick={()=>void connect()}><i className={connection?'connected':''}/>{connection?(readyAudio?'Piano connecté':'Activer le son'):connecting?'Connexion…':'Connecter'}</button></header>
  <nav aria-label="Espaces">{(['Impro','Labo','Studio'] as Page[]).map(p=><button key={p} aria-current={page===p?'page':undefined} disabled={blocked} onClick={()=>switchPage(p)}>{p}</button>)}</nav>
  {!connection&&devices.length>1&&<select aria-label="Choisir le piano" defaultValue="" onChange={e=>{const p=devices.find(x=>x.id===e.target.value);if(p)void bind(p).catch(e=>tell(err(e)))}}><option value="" disabled>Choisir le piano</option>{devices.map(p=><option key={p.id} value={p.id}>{p.name||'Piano'}</option>)}</select>}
  {page==='Impro'&&<section className="impro">
   <div className="sunset" style={{'--energy':activity} as React.CSSProperties}><div className="orb"/><div className="horizon-line"/><div className="particles"/></div>
   <div className="chooser"><button aria-label="Horizon précédent" disabled={blocked||recording} onClick={()=>step(-1)}>‹</button><div><select aria-label="Horizon" value={options.some(o=>o.key===chosen)?chosen:''} disabled={blocked||recording} onChange={e=>{const o=options.find(x=>x.key===e.target.value);if(o)void choose(o.m,o.mix)}}>{!options.some(o=>o.key===chosen)&&<option value="">{horizon.name}</option>}{options.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select><p>{landscape&&horizon.air===4?landscape.name.replace(/\.[^.]+$/,''):horizon.description}</p></div><button aria-label="Horizon suivant" disabled={blocked||recording} onClick={()=>step(1)}>›</button></div>
   <label className="presence"><span>Présence de l’horizon</span><input type="range" min="0" max="1" step=".01" value={mix} disabled={blocked} onChange={e=>presence(+e.target.value)}/><small><span>Piano</span><span>Immersion</span></small></label>
   <button className={recording?'record active':'record'} disabled={blocked||(!connection&&!recording)} onClick={()=>void record()}><i/>{recording?'Terminer':'Enregistrer'}</button>
   <button className="subtle" disabled={blocked} onClick={()=>setExpert(!expert)}>{expert?'Fermer les réglages':'Personnaliser'}</button>
   {expert&&<div className="expert"><label>Chaleur<input type="range" min="0" max="127" value={127-horizon.brightness} onChange={e=>apply({...horizon,brightness:127-+e.target.value})}/></label><label>Résonance<input type="range" min="0" max="127" value={horizon.reverb} onChange={e=>apply({...horizon,reverb:+e.target.value})}/></label><label>Volume du paysage<input type="range" min="0" max="1" step=".01" value={horizon.airLevel??.35} onChange={e=>apply({...horizon,airLevel:+e.target.value})}/></label><button onClick={keep}>Conserver cet horizon</button></div>}
  </section>}
  {page==='Labo'&&<section className="lab"><h1>Créer un horizon</h1><label>Couleur du piano<select value={horizon.id} disabled={blocked} onChange={e=>{const m=featured.find(x=>x.id===e.target.value);if(m)void choose(horizon.air===4?{...m,air:4,airLevel:horizon.airLevel,soundId:horizon.soundId,autoAir:horizon.autoAir}:m)}}>{!featured.some(m=>m.id===horizon.id)&&<option value={horizon.id}>{horizon.name}</option>}{featured.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
   <div className="landscape"><span className="landscape-mark">∿</span><strong>{landscape&&horizon.air===4?landscape.name:'Un paysage sonore'}</strong><div className="actions"><button disabled={blocked} onClick={()=>file.current?.click()}>Importer</button><button disabled={blocked} onClick={()=>void captureLandscape()}>{capture?'Capture…':'Capturer'}</button></div><input hidden type="file" ref={file} accept="audio/*,.wav,.mp3,.m4a,.flac,.webm" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void importSound(f)}}/>{sounds.length>0&&<select aria-label="Paysages enregistrés" value={landscape?.id??''} disabled={blocked} onChange={e=>void importSound(undefined,e.target.value)}><option value="" disabled>Mes paysages</option>{sounds.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}</div>
   <div className="modes"><button aria-pressed={horizon.air===4&&!horizon.autoAir} disabled={blocked||!landscape} onClick={()=>{void activate().then(()=>apply({...horizon,air:4,autoAir:false})).catch(e=>tell(err(e)))}}><strong>Ambiance infinie</strong><small>Un paysage en continu.</small></button><button aria-pressed={horizon.air===4&&!!horizon.autoAir} disabled={blocked||!landscape} onClick={()=>{void activate().then(()=>apply({...horizon,air:4,autoAir:true})).catch(e=>tell(err(e)))}}><strong>Milieu vivant</strong><small>Des grains éveillés par ton jeu.</small></button></div>
   <input aria-label="Nom de l’horizon" placeholder="Nom de ton horizon" maxLength={40} value={name} onChange={e=>setName(e.target.value)}/>
   <button className="primary" disabled={blocked} onClick={()=>{setPage('Impro');void activate().then(()=>updateSound(horizon)).catch(e=>tell(err(e)))}}>Jouer cet horizon</button><button className="subtle" disabled={blocked} onClick={keep}>Conserver dans mes horizons</button>
  </section>}
  {page==='Studio'&&<section className="studio"><h1>Mes improvisations</h1>{work.clips.length===0?<div className="empty"><p>Ta prochaine improvisation commence au piano.</p><button className="primary" onClick={()=>switchPage('Impro')}>Jouer</button></div>:<>
   <div className="takes">{[...work.clips].reverse().map(c=><button key={c.id} disabled={blocked} aria-pressed={clip?.id===c.id} onClick={()=>{select(c.id);setMaster(null);sourceRef.current=null;setSourceKind('');tell('')}}><span>{c.name}</span><small>{caption(c)}</small></button>)}</div>
   <div className="studio-modes" aria-label="Rendu">{studioModes.map(m=><button key={m} disabled={blocked} aria-pressed={studioMode===m} onClick={()=>{setStudioMode(m);setMaster(null)}}>{m}</button>)}</div>
   <small>{studioMode==='Naturel'?'Piano seul':studioMode==='Horizon'?'Piano et milieu sonore':'Piano et milieu, espace et profondeur renforcés'}{sourceKind?' · '+sourceKind:''}</small>
   {listening&&<progress value={progress} max={1} aria-label="Progression de l’écoute"/>}
   <div className="studio-actions"><button disabled={blocked&&!listening} onClick={()=>listening?controller.current?.abort():void studio(true)}>{listening?'Arrêter':'Préécouter'}</button><button className="primary" disabled={blocked} onClick={()=>void studio(false)}>Exporter · WAV stéréo</button></div>{clip&&clip.duration>15000&&<button className="subtle" disabled={blocked} onClick={()=>void studio(true,true)}>Écouter toute la prise</button>}<small>WAV 48 kHz · 24 bits · mastering et contrôle stéréo automatiques.{master?.id===clip?.id&&master.mode===studioMode&&master.pcm.analysis?' · Rendu prêt':''}</small>{busy&&!listening&&<button className="subtle" onClick={()=>controller.current?.abort()}>Annuler</button>}<button className="subtle" disabled={blocked||!clip} onClick={()=>clip&&remove(clip)}>Supprimer cette prise</button>
  </>}</section>}
  {status&&<p className="status" role="status">{status}</p>}
 </main>
}
createRoot(document.getElementById('root')!).render(<App/>)
if(!(window as any).PianoAndroid&&import.meta.env.PROD&&'serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{}))

