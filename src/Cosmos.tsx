import React,{useEffect,useRef,useState} from 'react';
import {discoverInputs} from './edition';
import {choosePianoAudio} from './usbPiano';

function Orb({warm=false}){
 return <svg viewBox="0 0 300 160" aria-hidden="true" className={warm?'cosmos-mark gold':'cosmos-mark'}>
  <g fill="none" stroke="currentColor" strokeWidth=".75">
   {Array.from({length:25},(_,i)=><ellipse key={i} cx="150" cy="80" rx="68" ry={2+i*2.75} opacity={.35+i*.023} transform={'rotate('+((i-24)*(warm?.8:2.6))+' 150 80)'}/>)}
   <path d="M5 80H295"/><circle cx="221" cy="21" r="6"/><circle cx="205" cy="32" r="3" fill="currentColor"/>
  </g>
 </svg>
}
import {ALL} from './morph';
import {access,saveAccount,type Account} from './account';
import './home.css';
type Page='home'|'account'|'usb';
type Props={slot:(el:HTMLDivElement|null)=>void;connect:()=>void;loading:boolean;explore?:()=>void;ready:boolean;name:string;scan:()=>void;status:string;choose:(n:number)=>void;close:()=>void;current:string;world:number;account:Account;update:(a:Account)=>void;resume:boolean;recording:boolean};
export function Cosmos({slot,connect,loading,explore,ready,name,scan,status,choose,close,current,world,account,update,resume,recording}:Props){
 const ref=useRef<HTMLDialogElement>(null);
 const [page,go]=useState<Page>('home'),[audio,set]=useState('Entrée audio à vérifier'),[saved,report]=useState('');
 const premium=access(account.plan).homeFavorite;
 const favorite=ALL.findIndex(m=>m.id===account.favorite);
 function change(patch:Partial<Account>){
  const next={...account,...patch};
  update(next);
  report(saveAccount(next)?'Préférences enregistrées sur cet appareil.':'Stockage indisponible. Choix valable pour cette session.');
 }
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
 {page!=='account'?<button onClick={()=>go('account')}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/></svg>Mon compte</button>:<button onClick={close}>Mon piano ›</button>}
 </header>
 {page==='home'?<>
 <div className="entry-brand"><Orb warm={!!world}/><h2 id="home-name" tabIndex={-1}>pian<em>O</em>rizon<sup>•°</sup></h2>
 <p>Réveillez l’horizon infini de votre piano numérique.</p>
 <p className="promise">Un smartphone. Un câble USB. <span>Un nouvel instrument sensible.</span></p>
 <details className="sensitive"><summary>Découvrir le piano sensible</summary>
 <p>Une intelligence musicale qui écoute votre jeu, s’accorde à vos nuances et sublime vos improvisations en révélant les ressources sonores insoupçonnées de votre piano.</p><strong>Sans cloud. Sans VST. Sans abonnement.</strong></details></div>
 <div className="piano-start" ref={slot}>
 {!ready&&<><button className="resume-sound" disabled={loading} onClick={connect}>{loading?'Connexion…':'Connecter mon piano'}</button>
 <small role="status">{status||'Branche le câble USB et autorise le son et les notes.'}</small></>}
 </div>
 <button className={recording?'resume-sound':'quick-sound'} onClick={close}><span>{recording?'Revenir à la prise':resume?'Reprendre':ready?'Jouer':'Ouvrir sans connexion'} · <b>{current}</b></span><span>→</span></button>
 {explore&&<button className="quick-sound explore-start" onClick={explore}><b>▷　Explorer•°</b> Sans piano · Démos et MIDI</button>}
 {premium&&favorite>=0&&<button className="quick-sound" onClick={()=>choose(favorite)}>☆　{ALL[favorite].name}</button>}
 <p className="promise">Tous les Horizons sont réunis dans Piano.</p>
 {!(window as any).PianoAndroid&&<a href="https://github.com/pierkiroule/PianoRizon/releases/download/android-beta/pianOrizon.apk" style={{display:'block',textAlign:'center',padding:'12px 8px',color:'#ffdaba',fontSize:14,lineHeight:1.55,textDecoration:'none'}}>
  ↓ Télécharger l’application Android
  <small style={{display:'block',fontSize:12,opacity:.8}}>APK bêta · Android 10 ou plus · Installation facultative</small>
 </a>}
 <button className="equipment" onClick={()=>go('usb')}>Compatibilité et dépannage　›</button>
 </>:page==='account'?<>
 <h2 tabIndex={-1} id="home-name">Mon compte<sup>•°</sup></h2>
 <small className="demo-tag">Simulation locale · Aucun paiement</small>
 <div className="plan-options" role="group" aria-label="Formule simulée">
 {(['free','premium'] as const).map(plan=><button key={plan} aria-pressed={account.plan===plan} onClick={()=>change({plan})}>
 <b>{plan==='free'?'Freemium':'Premium'}</b>
 <small>{plan==='free'?'Tous les Horizons, le Labo et les exports.':'Tous les outils et un raccourci vers votre O•° favori.'}</small>
 <span>{plan===account.plan?'✓ Formule active':plan==='free'?'Revenir à Freemium':'Simuler Premium'}</span>
 </button>)}</div>
 <div className="home-prefs">
 {premium&&<label>O•° épinglé à l’accueil
 <select value={favorite<0?'':account.favorite} onChange={e=>change({favorite:e.target.value})}><option value="">Aucun</option>
 {ALL.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
 <label><input type="checkbox" checked={account.direct} onChange={e=>change({direct:e.target.checked})}/> Ouvrir directement mon piano au démarrage</label>
 <small>Le logo pianOrizon ramène à l’accueil. Changer de formule conserve vos prises et vos réglages dans ce navigateur.</small>
 </div>
 <small role="status">{saved}</small>
 <button className="resume-sound" onClick={()=>go('home')}>Retour à l’accueil　→</button>
 </>:<>
 <h2 tabIndex={-1} id="home-name">Connexion<sup>•°</sup></h2>
 <p role="status">{ready?'MIDI connecté · '+name:status||'Branchez votre piano.'}</p>
 <small>Utilisez un câble USB de données et un navigateur compatible Web MIDI. Le profil de référence est le Yamaha CLP-825. Pour l’export audio, le piano doit transmettre son son par USB.</small>
 {!ready&&<button onClick={scan}>Détecter le piano MIDI</button>}
 <small>{audio}</small><button onClick={()=>void check(true)}>Vérifier l’audio USB</button>
 <button className="resume-sound" onClick={close}>Mon piano　→</button></>}
 </div></dialog>
}
