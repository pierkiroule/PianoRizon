import {compileAcousticScore} from './acousticMidi';
import {archive} from './studio';
import {renderAtmosphere} from './air';
import {sequence} from './score';
import {discoverInputs,wav24} from './edition';
import React,{useState,useEffect,useRef} from 'react';
import {MORPHS} from './morph';
import {ATELIER} from './sunset';
import {MASTER_PRESETS,type MasterSettings} from './mastering';
import {choosePianoAudio} from './usbPiano';
import type {Study} from './collection';
import {cleanClip,cleanWork,splitClip,remorph,workDuration,midiFile,uid,type Work,type Clip,type Note} from './score';
type Props={goPlay:()=>void;studies:Study[];work:Work;change:(w:Work)=>void;undo:()=>void;canUndo:boolean;ready:boolean;busy:boolean;recording:boolean;play:(clips:Clip[],device?:string,allowMono?:boolean,signature?:boolean)=>Promise<void>;stop:()=>void;replace:(id:string)=>void;selected:string;choose:(id:string)=>void;position:number;message:string;hasMaster:boolean;masterInfo:{title:string;rawPeak:number;peak?:number;rate:number;channels:number;seconds:number}|null;studio:React.ReactNode;restoring:boolean;encoding:boolean};
const secs=(ms:number)=>(ms/1000).toFixed(1)+' s';
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),4000);}
const slug=(s:string)=>s.replace(/[^\p{L}\p{N}_ -]/gu,'').trim().slice(0,60)||'pianOrizon';
export function WorkPanel(p:Props){
 const {work,change,busy,recording,ready}=p;
 const [ports,setPorts]=useState<MediaDeviceInfo[]>([]),[device,setDevice]=useState(''),[notice,setNotice]=useState(''),[reading,setReading]=useState(false);
 const detecting=useRef(false),active=useRef(true);
 const clip=work.clips.find(c=>c.id===p.selected)??work.clips.at(-1),capturedClips=clip?[clip]:[],captureDuration=clip?.duration??0,lock=busy||recording||reading;
 const file=useRef<HTMLInputElement>(null);
 function selectDevice(id:string){setDevice(id);}
 async function exportAir(){
   if(!clip||lock)return;
   setReading(true);setNotice('Préparation de la piste d’ambiance…');
   try{
     const pcm=await renderAtmosphere(sequence([clip]),clip.duration);
     if(active.current){download(wav24(pcm),slug(clip.name)+' - Ambiance.wav');setNotice('Aligne le WAV et le MIDI au même départ.');}
   }catch(e){if(active.current)setNotice(String(e));}finally{if(active.current)setReading(false);}
 }
 const [again,retry]=useState(false);
 const [manual,chooseManual]=useState(false);
 useEffect(()=>{retry(false);setNotice('')},[clip?.id]);
 async function getDevices(ask=false){
   if(detecting.current||lock)return;
   detecting.current=true;setReading(true);
   try{
    const a=await discoverInputs(ask);if(!active.current)return;
    setPorts(a);
    let preferred='';
    try{preferred=localStorage.getItem('po-usb-input')??''}catch{}
    const found=a.find(d=>d.deviceId===preferred&&d.label)||choosePianoAudio(a);
    selectDevice(found?.deviceId??'');
    chooseManual(!found&&a.some(d=>d.label));
    setNotice(found?'':a.some(d=>d.label)?'Choisis l’entrée du piano parmi les appareils disponibles.':ask?'Entrée USB introuvable. Vérifie le câble et l’autorisation audio.':'');
    return found?.deviceId;
   }catch(e){if(ask&&active.current)setNotice((e as Error).name==='NotAllowedError'?'Autorise l’accès audio dans le navigateur pour identifier le piano.':String(e));}
   finally{detecting.current=false;if(active.current)setReading(false);}
 }
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 useEffect(()=>{
   if(!ready||busy)return;
   const refresh=()=>void getDevices();
   refresh();navigator.mediaDevices?.addEventListener?.('devicechange',refresh);
   return()=>navigator.mediaDevices?.removeEventListener?.('devicechange',refresh);
 },[ready,busy]);
 async function capture(allowMono=true,signature=true){
   const id=device||await getDevices(true);
   if(!id||!active.current)return;
   retry(false);setNotice('');await p.play(capturedClips,id,allowMono,signature);
 }
 async function importWork(f:File|undefined){if(!f)return;try{if(f.size>20*1024*1024)throw Error('Fichier trop volumineux.');const w=cleanWork(JSON.parse(await f.text()));if(work.clips.length&&!confirm('Remplacer les prises actuelles par cette sauvegarde ?'))return;if(!w)throw Error('Partition pianOrizon invalide.');change(w);p.choose('');setNotice('Œuvre importée.');}catch(e){setNotice(String(e));}finally{if(file.current)file.current.value='';}}
 return <section className="work-panel">
 <div className="work-top"><h2>Mon impro</h2>{clip&&<span>{secs(clip.duration)}</span>}</div>
 <div className="clip-editor edition-editor">
 {clip?<><select disabled={lock} aria-label="Prise MIDI" value={clip.id} onChange={e=>p.choose(e.target.value)}>{[...work.clips].reverse().map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
 <div className="work-actions">{busy?<button className="primary" onClick={p.stop}>Arrêter · {secs(p.position)}</button>:<button className="primary" disabled={!ready||lock} onClick={()=>void p.play([clip])}>Réécouter en MIDI</button>}
 </div>
 </>:<div className="first-take"><p>Ta première impro apparaîtra ici.</p><p>Touche Enregistrer dans Mon Piano. La prise commence à la première note.</p><button className="primary" onClick={p.goPlay}>Aller jouer</button></div>}
 {notice&&<p role="status">{notice}</p>}{p.message&&<p role="status">{p.message}</p>}
 {clip&&<>{p.restoring?<p>Recherche de l’original…</p>:!p.hasMaster||again||((p.masterInfo?.rawPeak??0)>=.9999)?<div className="master-step usb-flow">
 <h3>Créer mon audio</h3>
 <p>{!ready?'Connecte ton piano en USB pour enregistrer son timbre.':device?'Le piano rejoue ta prise. Une seconde lecture est possible si le niveau est trop fort.':'Autorise l’accès audio si demandé. Le piano rejouera ensuite ta prise.'}</p>
 {ready&&<><small>{device?'✓ '+(ports.find(d=>d.deviceId===device)?.label||'Entrée sélectionnée'):'Recherche automatique du piano USB'}</small>
 <button className="primary" disabled={lock||!clip||captureDuration>180000} onClick={()=>void capture()}>{reading?'Détection…':busy?'Capture en cours…':'Créer mon audio HD'}</button>
 <small>Production HD automatique : capture intégrale puis rejeux sélectifs des registres. Durée jusqu’à quatre lectures ou davantage en cas de nouvelle capture.</small>
 <small>Coupe les autres sons et tout retour micro. La source USB est vérifiée ; une image stéréo peut ensuite être reconstruite. Tu pourras ajouter l’ambiance après la capture.</small>
 {ports.some(d=>d.label)&&<details className="usb-help" open={manual}><summary>Entrée audio</summary>
 <select aria-label="Entrée audio du piano" disabled={lock} value={device} onChange={e=>{
   const id=e.target.value;selectDevice(id);setNotice('');
   try{localStorage.setItem('po-usb-input',id)}catch{}
 }}><option value="">Automatique</option>{ports.filter(d=>d.label).map(d=><option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}</select></details>}</>}
 {again&&<button disabled={lock} onClick={()=>retry(false)}>Garder la prise précédente</button>}
 {captureDuration>180000&&<small>Limite de 3 minutes par capture.</small>}
 </div>:<>{p.studio}<details><summary>Refaire la capture USB</summary><p>Une nouvelle capture réussie remplacera l’audio de cette prise.</p><button disabled={lock} onClick={()=>retry(true)}>Choisir l’entrée et recommencer</button></details></>}</>}
 {clip&&<details><summary>Exporter les pistes séparées</summary><div className="work-actions">
  <button disabled={lock} onClick={()=>download(new Blob([midiFile([clip])],{type:'audio/midi'}),slug(clip.name)+'.mid')}>MIDI du piano</button>
 {clip.settings.some(s=>s.morph.acoustic&&s.morph.arp&&s.morph.arp!=='off')&&<button disabled={lock} onClick={()=>download(new Blob([midiFile([clip],compileAcousticScore(sequence([clip])))],{type:'audio/midi'}),slug(clip.name)+' - MIDI FX.mid')}>MIDI avec arpèges</button>}
 {clip.settings.some(x=>x.morph.air)&&<button disabled={lock} onClick={()=>void exportAir()}>WAV de l’ambiance</button>}
 </div><small>Export séparé sans entrée audio. Le MIDI contient les notes et le sustain. Pour conserver le son réel des O°, utilise la capture audio USB.</small>
</details>}
  <details><summary>Conserver · prises MIDI et O•°</summary><div className="work-actions">
 <button disabled={lock||!clip} onClick={()=>download(new Blob([JSON.stringify(work)],{type:'application/json'}),'Improvisations.morpho.json')}>Sauvegarder avec les Orizons</button>
 <button disabled={lock} onClick={()=>file.current?.click()}>Restaurer</button><input ref={file} type="file" accept=".json" hidden onChange={e=>void importWork(e.target.files?.[0])}/>
 {clip&&<button disabled={lock} onClick={()=>{if(confirm('Supprimer cette prise ?')){void archive(clip.id).then(async raw=>{for(const key of raw?.registers??[])await archive(key,null);await archive(clip.id,null);}).catch(()=>setNotice("Suppression audio impossible."));localStorage.removeItem("pianorizon-recipe-"+clip.id);change({...work,clips:work.clips.filter(c=>c.id!==clip.id)});p.choose('');}}}>Supprimer cette prise</button>}
 <button disabled={lock||!p.canUndo} onClick={p.undo}>Annuler</button></div><small>Le fichier MIDI conserve les notes et le sustain. La sauvegarde complète inclut la morphose et ses variations.</small></details>
 </div>
</section>;
}


