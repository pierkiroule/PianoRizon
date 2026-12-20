import React,{useEffect,useRef,useState} from 'react';
import {discoverInputs} from './edition';
import {choosePianoAudio} from './usbPiano';

function Orb(){
 return <svg viewBox="0 0 300 160" aria-hidden="true" className={'cosmos-mark'}>
  <g fill="none" stroke="currentColor" strokeWidth=".75">
   {Array.from({length:25},(_,i)=><ellipse key={i} cx="150" cy="80" rx="68" ry={2+i*2.75} opacity={.35+i*.023} transform={'rotate('+((i-24)*2.6)+' 150 80)'}/>)}
   <path d="M5 80H295"/><circle cx="221" cy="21" r="6"/><circle cx="205" cy="32" r="3" fill="currentColor"/>
  </g>
 </svg>
}
import './home.css';
type Page='home'|'usb';
type Props={connect:()=>void;loading:boolean;explore?:()=>void;ready:boolean;name:string;scan:()=>void;status:string;close:()=>void;current:string;resume:boolean;recording:boolean};
export function Cosmos({connect,loading,explore,ready,name,scan,status,close,current,resume,recording}:Props){
 const ref=useRef<HTMLDialogElement>(null);
 const [page,go]=useState<Page>('home'),[audio,set]=useState('Entrée audio à vérifier');
 async function check(ask=false){
  try{const inputs=await discoverInputs(ask);set(choosePianoAudio(inputs)?.label||'Entrée USB à confirmer dans le Studio')}catch{set('Accès audio indisponible · MIDI possible')}
 }
 useEffect(()=>{const d=ref.current!;d.showModal();return()=>d.close()},[]);
 useEffect(()=>{
  const d=ref.current!;d.scrollTop=0;d.querySelector<HTMLElement>('h2')?.focus({preventScroll:true});
  if(page==='usb')void check()
 },[page]);
 return <dialog ref={ref} className="cosmos foyer" aria-labelledby="home-name" onCancel={e=>{e.preventDefault();if(page==='home')close();else go('home')}}>
 <div className="home-wrap">
 <header>
 {page==='home'?<button className="usb-chip" onClick={()=>go('usb')}><i className={ready?'online':''}/>{ready?'Piano connecté':'Aide au branchement'}</button>:<button onClick={()=>go('home')}>‹ Accueil</button>}
 <button onClick={close}>Mon piano ›</button>
 </header>
 {page==='home'?<>
 <div className="entry-brand"><Orb/><h2 id="home-name" tabIndex={-1}>pian<em>O</em>rizon<sup>•°</sup></h2>
 <p>Donnez une âme à votre piano numérique.</p>
 <p className="promise">Un smartphone. Un câble USB. <span>Votre piano devient plus vivant.</span></p>
 <details className="sensitive"><summary>La lutherie transnumériste</summary>
 <p>Un seul piano, une matière, une mécanique sensible, des microphones virtuels et des lieux acoustiques. Façonnez son caractère, en direct et dans le Studio.</p><strong>Moteur local. Sans abonnement.</strong></details></div>
 <div className="piano-start">
 {!ready&&<><button className="resume-sound" disabled={loading} onClick={connect}>{loading?'Connexion…':'Connecter mon piano'}</button>
 <small role="status">{status||'Branche le câble USB et autorise le son et les notes.'}</small></>}
 </div>
 <button className={recording?'resume-sound':'quick-sound'} onClick={close}><span>{recording?'Revenir à la prise':resume?'Reprendre':ready?'Jouer':'Ouvrir sans connexion'} · <b>{current}</b></span><span>→</span></button>
 {explore&&<button className="quick-sound explore-start" onClick={explore}><b>▷　Explorer•°</b> Essayer sans piano</button>}
 </>:<>
 <h2 tabIndex={-1} id="home-name">Connexion<sup>•°</sup></h2>
 <p role="status">{ready?'MIDI connecté · '+name:status||'Branchez votre piano.'}</p>
 <small>Utilisez un câble USB de données et un navigateur compatible Web MIDI. Le profil de référence est le Yamaha CLP-825. Pour l’export audio, le piano doit transmettre son son par USB.</small>
 {!ready&&<button onClick={scan}>Détecter le piano MIDI</button>}
 <small>{audio}</small><button onClick={()=>void check(true)}>Vérifier l’audio USB</button>
 <button className="resume-sound" onClick={close}>Mon piano　→</button></>}
 </div></dialog>
}
