import {preloadMechanics,renderMechanics} from './mechanics';
import {ROOMS,ROOM_KINDS,roomKind,renderPianoRoom} from './acousticSpace';
import {ENVIRONMENTS,isEnvironment} from './environment';
import {ACOUSTIC_PRESETS,acousticRecipe} from './acousticRecipe';
import {AcousticLayer,preloadResonances,renderResonances} from './acousticLayer';
import {compileAcousticScore} from './acousticMidi';
import {setReplayOffset,alignRegister,alignedStem,addRegisterSide,phaseGuard,mixAcousticStems,masterChoice} from './acousticStudio';
import {stereoCheck} from './stereoCheck';
import {balanceKey} from './equilibre';
import {discoverInputs} from './edition';
import {reliefInputs} from './usbPiano';
import {airVolume} from './airLevel.ts';
import {Crown,Recorder} from './Console';
import {Cosmos} from './Cosmos';
import {bufferFor} from './sounds';
import {padContext,tuneAtmosphere,auxOutput} from './air';
import {listSounds,removeSound,type Sound} from './sounds';
import {isolatedCapture,pickSound,prepareFiles,endLoop,airNote,airPedal,airRelease,configureAir,unlock,silence,pianoMix,usesAir} from './air';
import {Studio} from './StudioPanel';
import {archive} from './studio';
import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Sunset,ATELIER,calm,orizonColor,type Pulse} from './sunset';
import {Take,emptyWork,cleanWork,workDuration,sequence,LIMIT_MS,type Work,type Clip,type Event} from './score';
import {playEvents,delay} from './transport';
import {captureEdition,wav24,download,type PCM} from './edition';
import {renderFilm} from './film';
import {previewPCM,renderMaster,type MasterSettings} from './mastering';
import {renderStudioTexture} from './studioTexture';
import {WorkPanel} from './WorkPanel';
import {presetFragment,readPreset,normalizeStudy,type Study} from './collection';
import {ALL as LEGACY_MORPHS,loadTone,normalizeMorph,type Morph} from './morph';
import {PianoMidi} from './midi';
import {choosePianoPorts,decodePianoMessage,pressPedal,releasePedal,stepPedal,PEDAL_LEG_SECONDS,type PedalGesture,type UsbPorts} from './usbPiano';
import {PianoEngine} from './pianoEngine';
import {inspectAudio} from './quality';
import './style.css';
import './orizon.css';
import './console.css';
const MORPHS=ACOUSTIC_PRESETS;
const STORAGE='pianorizon-transnumeriste-v1';
const initialInstrument=readLocal('transnumeriste-instrument')??readLocal('instrument');
function load(){
 let raw:Record<string,unknown>={},legacy=false;
 try{const saved=localStorage.getItem(STORAGE);legacy=!saved;raw=JSON.parse(saved??localStorage.getItem('pianorizon-acoustic-v2')??'{}')||{};}catch{}
 return Object.fromEntries(MORPHS.map(m=>{
  if(!legacy||!raw[m.id]||!m.acoustic)return [m.id,loadTone(m,raw[m.id])];
  const old=normalizeMorph(m,raw[m.id]);
  return [m.id,{...m,brightness:old.brightness,presence:old.presence,pan:old.pan,micDistance:old.micDistance,reverb:old.reverb}];
 }));
}
const initialPreset=readPreset(location.hash);
function loadStudies():Study[]{try{const a=JSON.parse(localStorage.getItem('morphopiano-studies-v1')||'[]');return Array.isArray(a)?a.map(normalizeStudy).filter((x):x is Study=>x!==null).slice(0,40):[];}catch{return [];}}
function loadWork():Work{try{return cleanWork(JSON.parse(localStorage.getItem('morphopiano-work-v1')||'null'))??emptyWork();}catch{return emptyWork();}}
type View='play'|'lab'|'edition'|'library'|'usb'|'pedal';
const titles={play:'Mon Piano',lab:'Mon Atelier •°',library:'Mes O•°',edition:'Mon Studio',usb:'Matériel et connexion',pedal:'Pédale centrale'};
function readLocal(key:string){try{return JSON.parse(localStorage.getItem('po-'+key)??'null')}catch{return null}}
const last=initialInstrument;
function App(){
 const started=useRef(0),bars=useRef<number[]>([]),sleepTimer=useRef(0);
 const [awakePanel,wakePanel]=useState(true);
 function wake(){wakePanel(true);clearTimeout(sleepTimer.current);sleepTimer.current=window.setTimeout(()=>wakePanel(false),4500)}
 useEffect(()=>{wake();return()=>clearTimeout(sleepTimer.current)},[]);
 const [awake,setAwake]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const [index,setIndex]=useState(()=>Math.max(0,ACOUSTIC_PRESETS.findIndex(m=>m.id===(initialPreset?.morph.id??last?.id)))),[profiles,setProfiles]=useState(()=>({...load(),...(initialPreset?{[initialPreset.morph.id]:initialPreset.morph}:{})})),[mix,setMix]=useState(initialPreset?.mix??(Number.isFinite(last?.mix)?Math.min(1,Math.max(0,last.mix)):.65)),[ready,setReady]=useState(false),[loading,setLoading]=useState(false),[message,setMessage]=useState(''),[ports,setPorts]=useState<UsbPorts>({inputs:[],outputs:[]}),[input,setInput]=useState(''),[output,setOutput]=useState(''),[connectedName,setConnectedName]=useState(''),[midiSeen,setMidiSeen]=useState(false),[manualPorts,setManualPorts]=useState(false),[period,setPeriod]=useState(last?.period>=2&&last.period<=20?Number(last.period):PEDAL_LEG_SECONDS);
 const [custom,setCustom]=useState<Morph|null>(()=>initialPreset?{...acousticRecipe(initialPreset.morph,index),id:MORPHS[index].id}:last?.custom?normalizeMorph(MORPHS[index],last.custom):null);
 const [immersive,setImmersive]=useState(false),[studies,setStudies]=useState(loadStudies),[studyName,setStudyName]=useState(''),[notice,setNotice]=useState('');
 const [view,setView]=useState<View>('play'),[work,setWork]=useState(loadWork),[history,setHistory]=useState<Work[]>([]),[recording,setRecording]=useState(false),[busy,setBusy]=useState(false),[position,setPosition]=useState(0),[workMessage,setWorkMessage]=useState(''),[masterReady,setMasterReady]=useState(false),[playArt,setPlayArt]=useState<{morph:Morph;mix:number;index:number}|null>(null);
 const [restoring,restore]=useState(false),[selected,select]=useState(''),[processedReady,setProcessedReady]=useState(false),[masterInfo,setMasterInfo]=useState<{title:string;rawPeak:number;peak?:number;rate:number;channels:number;seconds:number}|null>(null);
 const [undoTone,setUndoTone]=useState<Morph|null>(null);
 const stageIds=ACOUSTIC_PRESETS.map((_,i)=>i);
 const savedPosition=custom?studies.findIndex(s=>s.name===custom.name&&s.morph.id===custom.id):-1;
 const stagePosition=savedPosition>=0?stageIds.length+savedPosition:Math.max(0,stageIds.indexOf(index));
 const count=stageIds.length+studies.length;
 const selectHorizon=(n:number)=>{if(n<0||n>=count)return;if(n<stageIds.length)chooseBase(stageIds[n]);else recallStudy(studies[n-stageIds.length]);};
 const stepOrizon=(dir:number)=>selectHorizon((stagePosition+dir+count)%count);
 const [intro,setIntro]=useState(!initialPreset);
 const [first,firstVisit]=useState(!readLocal('welcomed'));
 const resonanceLayer=useRef<AcousticLayer|null>(null),loadingBank=useRef(false),captureGuard=useRef(false);
 const [audioRoute,setAudioRoute]=useState('Sortie audio du système');
 const [bankStatus,setBankStatus]=useState<'idle'|'loading'|'ready'|'error'>('idle');
 const bankTask=useRef<Promise<void>|null>(null);
 function armTouch():Promise<void>{
  if(bankTask.current)return bankTask.current;
  const task=unlock().then(async()=>{
   setAwake(true);const c=padContext();if(!c||resonanceLayer.current?.c===c||loadingBank.current)return;
   loadingBank.current=true;setBankStatus('loading');
   try{
    const [bank,mechanics]=await Promise.all([preloadResonances(c),preloadMechanics(c)]);
    resonanceLayer.current=new AcousticLayer(c,bank,auxOutput()??c.destination,mechanics);
    resonanceLayer.current.configure(state.current.profile,state.current.mix);
    resonanceLayer.current.tune(tuning);
    setBankStatus('ready');
    const sink=c as AudioContext&{setSinkId?:(id:string)=>Promise<void>};
    try{
     const ports=(await navigator.mediaDevices?.enumerateDevices?.()??[]).filter(d=>d.kind==='audiooutput'&&d.deviceId&&/yamaha|clavinova|clp[ -]?825/i.test(d.label));
     if(sink.setSinkId&&ports.length===1){await sink.setSinkId(ports[0].deviceId);setAudioRoute('Sortie USB sélectionnée · '+ports[0].label);}
     else setAudioRoute('Sortie système · vérifie USB Audio dans Android');
    }catch{setAudioRoute('Sortie système · USB Audio à vérifier');}
   }catch{resonanceLayer.current?.dispose();resonanceLayer.current=null;setBankStatus('error');}
   finally{loadingBank.current=false;}
  }).catch(()=>setBankStatus('error')).finally(()=>{bankTask.current=null});
  bankTask.current=task;return task;
 }
 function material(n:number,v:number,off=false){
  if(captureGuard.current||!resonanceLayer.current||padContext()?.state!=='running')return;
  if(off)resonanceLayer.current.off(n);
  else if(!dryRef.current)resonanceLayer.current.note(n,v);
 }
 function connectPiano(){
  setIntro(false);setView(native.current?'play':'usb');armTouch();
  if(!native.current)void scan();
 }
 function closeIntro(usePiano=true){if(usePiano)armTouch();setIntro(false);firstVisit(false);try{localStorage.setItem('po-welcomed','true')}catch{}}
 const variant=React.useMemo(()=>acousticRecipe(custom??profiles[MORPHS[index].id],index),[custom,profiles,index]);
 const initialAir=initialPreset?.morph.air??last?.air??ACOUSTIC_PRESETS[index]?.air??0;
 const [air,setAir]=useState<number>(ENVIRONMENTS.some(x=>x.id===initialAir)?initialAir:0),[airLevel,setAirLevel]=useState<number>(Math.min(1,airVolume(initialPreset?.morph.airLevel??last?.airLevel??.32)));
 const [sounds,setSounds]=useState<Sound[]>([]),[soundId,setSoundId]=useState<string>(last?.soundId??'');
 const [readingSound,setReadingSound]=useState(false),[audioError,setAudioError]=useState(''),[decodedSound,setDecodedSound]=useState('');
 const filePicker=useRef<HTMLInputElement>(null);
 useEffect(()=>{listSounds().then(setSounds).catch(()=>setAudioError('Stockage local indisponible.'))},[]);
 async function selectSound(id:string,file?:File){
   if(busy||readingSound)return false;
   setReadingSound(true);setAudioError('');
   try{
     const item=await pickSound(id,file);
     setSounds(old=>[item,...old.filter(x=>x.id!==item.id)]);
     setSoundId(item.id);setDecodedSound(item.id);setAir(4);setAwake(true);return true;
   }catch(e){setAudioError((e as Error).message);return false;}
   finally{setReadingSound(false);}
 }
 const profile=React.useMemo(()=>({...variant,acoustic:true as const,resonance:undefined,midiOff:false,audioFX:true,air,autoAir:false,airLevel,soundId:air===4?soundId:undefined}),[variant,air,airLevel,soundId]);
 const visibleProfile=playArt?.morph??profile,displayName=visibleProfile.name,themeColor=orizonColor(visibleProfile,playArt?.index??index);
 const native=useRef<PianoEngine|null>(null),midi=useRef<PianoMidi|null>(null),stage=useRef<HTMLDivElement>(null),dance=useRef<Sunset|null>(null),pulse=useRef<Pulse>(calm()),take=useRef<Take|null>(null),takeTimer=useRef<number>(0),workRef=useRef(work),transport=useRef<AbortController|null>(null),playArtRef=useRef<{morph:Morph;mix:number;index:number}|null>(null),master=useRef<{piano?:PCM;raw:PCM;pcm:PCM|null;resonances?:PCM;mechanics?:PCM;work:Work}|null>(null),sustainDown=useRef(false),pedalDown=useRef(false),generation=useRef(0),state=useRef({profile,mix,index,period}),pedalGesture=useRef<PedalGesture|null>(null),gestureTick=useRef(0),held=useRef(new Set<number>());
 const armed=useRef(false);const connecting=useRef(false),autoConnect=useRef(true),midiSeenRef=useRef(false),disconnecting=useRef<Promise<void>>(Promise.resolve());
 const [demo,setDemo]=useState(false),[song,setSong]=useState('satie'),[playing,setPlaying]=useState(false),[waiting,waitDemo]=useState(false),[failure,failDemo]=useState(''),[original,dry]=useState(false);
 const demoContext=useRef<AudioContext|null>(null),player=useRef<Awaited<ReturnType<typeof import('./explorer').makePlayer>>|null>(null),ticket=useRef(0),imported=useRef<File|null>(null);
 const [audioMeter,setAudioMeter]=useState<{rmsDb:number;peakDb:number;makeupDb:number;lateTicks:number}|null>(null);
 useEffect(()=>{if(!demo||!playing){setAudioMeter(null);return;}const timer=window.setInterval(()=>{if(player.current)setAudioMeter(player.current.diagnostics());},500);return()=>clearInterval(timer);},[demo,playing]);
 const midiPicker=useRef<HTMLInputElement>(null);
 function exitDemo(){
  ticket.current++;player.current?.dispose();player.current=null;const c=demoContext.current;demoContext.current=null;if(c&&c.state!=='closed')void c.close().catch(()=>{});
  imported.current=null;setPlaying(false);setDemo(false);dry(false);waitDemo(false);
 }
 async function listen(source:string|File){
  const id=++ticket.current;
  waitDemo(true);failDemo('');setPlaying(false);dry(false);setMix(1);
  try{
   const c=demoContext.current??=new AudioContext({latencyHint:'playback'});await c.resume();
   if(id!==ticket.current)return;setAwake(true);
   if(!player.current){
    const module=await import('./explorer');
    if(id!==ticket.current)return;
    const instance=await module.makePlayer(c,(n,v,reply=false)=>reply?dance.current?.response(n,v):signal(n,v));
    if(id!==ticket.current){instance.dispose();return}
    player.current=instance;
   }
   player.current.configure(state.current.profile,1);
   await player.current.load(source);
   if(id!==ticket.current)return;
   if(typeof source!=='string')imported.current=source;
   setSong(typeof source==='string'?source:'local');setPlaying(true);
  }catch(e){if(id===ticket.current)failDemo(e instanceof Error?e.message:'Lecture impossible.')}
  finally{if(id===ticket.current)waitDemo(false)}
 }
 function explore(){
  stop();setMessage('');setSong('satie');setView('play');setImmersive(false);closeIntro(false);setDemo(true);void listen('satie');
 }
 function pauseDemo(){player.current?.pause();setPlaying(false)}
 useEffect(()=>{if(demo)player.current?.configure(original?{...profile,air:0}:profile,original?0:mix)},[profile,mix,original,demo,decodedSound]);
 const dryRef=useRef(false);dryRef.current=original;
 state.current={profile,mix,index,period};workRef.current=work;
 function applyTone(next:Morph){
   setUndoTone(null);
   if(custom)setCustom(next);
   else setProfiles(prev=>({...prev,[next.id]:next}));
 }
 useEffect(()=>{try{localStorage.setItem(STORAGE,JSON.stringify(profiles));}catch{}},[profiles]);
 function signal(n:number,v:number){const p=pulse.current;p.energy+=(1-p.energy)*(.12+.37*Math.pow(v/127,.8));p.pitch=p.pitch*.76+(n-21)/87*.24;p.density+=(1-p.density)*.14;dance.current?.note(n,v);}
 function noteOn(n:number,v:number){const now=performance.now();if(armed.current&&!transport.current&&!take.current){armed.current=false;beginTake(now);}if(take.current)bars.current=[...bars.current.slice(-23),v];take.current?.on(n,v,now);held.current.add(n);
 signal(n,v);try{native.current?.on(n,v);material(n,v);airNote(n,v);}catch{setMessage('Effet sonore indisponible · MIDI conservé.');}}
 function noteOff(n:number){airRelease(n);material(n,0,true);take.current?.off(n,performance.now());held.current.delete(n);native.current?.off(n);}
 function sustain(on:boolean){if(!captureGuard.current)resonanceLayer.current?.sustain(on);airPedal(on);sustainDown.current=on;take.current?.pedal(on,performance.now());native.current?.sustain(on);dance.current?.sustain(on);}
 function resetNative(){resonanceLayer.current?.reset();silence();armed.current=false;setRecording(false);pedalGesture.current=null;if(take.current)finishTake();transport.current?.abort();pedalDown.current=false;sustainDown.current=false;held.current.clear();pulse.current=calm();dance.current?.resetNotes();native.current?.panic();native.current=null;midiSeenRef.current=false;setMidiSeen(false);setConnectedName('');setReady(false);}
 function stop(){exitDemo();autoConnect.current=false;generation.current++;resetNative();const m=midi.current;midi.current=null;if(m)disconnecting.current=m.dispose();setLoading(false);setPorts({inputs:[],outputs:[]});setInput('');setOutput('');setManualPorts(false);setMessage('Piano déconnecté.');}
 // Both the screen's continuous mode and the physical pedal use the same oscillator.
 function advancePedal(now:number){const g=pedalGesture.current;if(!g?.down)return g?.value??state.current.mix;const at=Math.max(now,gestureTick.current),elapsed=(at-gestureTick.current)/1000;gestureTick.current=at;const r=stepPedal(g,elapsed,state.current.period);g.phase=r.phase;g.value=r.value;return g.value;}
 function startPedal(){const now=performance.now();if(pedalGesture.current?.down)advancePedal(now);pedalGesture.current=pressPedal(state.current.mix,pedalGesture.current);gestureTick.current=now;}
 function freezePedal(){const g=pedalGesture.current;if(!g?.down)return;const value=advancePedal(performance.now());pedalGesture.current=releasePedal(g);state.current.mix=value;setMix(value);native.current?.configure(state.current.profile,value);resonanceLayer.current?.configure(state.current.profile,value);take.current?.configure(state.current.profile,value,performance.now());}
 function changePedalSpeed(v:number){if(pedalGesture.current?.down)advancePedal(performance.now());setPeriod(v);state.current.period=v;}
 function manual(v:number){pedalGesture.current=null;setMix(v);}
 useEffect(()=>{const el=stage.current;if(!el)return;let d:Sunset|null=null;try{d=new Sunset(el);d.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{setMessage('Animation indisponible : le piano reste jouable.');}dance.current=d;const resize=()=>d?.resize(el.clientWidth||1,el.clientHeight||1),ro=new ResizeObserver(resize);ro.observe(el);resize();let raf=0,last=performance.now(),lastDraw=0;
 const frame=(now:number)=>{const dt=Math.min(.1,(now-last)/1000);last=now;const s=state.current;const playback=playArtRef.current;let x=dryRef.current?0:playback?.mix??s.mix;if(pedalGesture.current?.down&&!transport.current){x=advancePedal(now);if(Math.abs(x-s.mix)>.001)setMix(x);}

 const p=pulse.current;p.energy*=Math.exp(-dt*1.25);p.density*=Math.exp(-dt*.75);
 const level=p.energy;
 if(!demoContext.current||now-lastDraw>=32){lastDraw=now;d?.draw(now/1000,p,x,playback?.index??s.index,level,held.current.size,playback?.morph??s.profile);}raf=requestAnimationFrame(frame);};raf=requestAnimationFrame(frame);
 return()=>{cancelAnimationFrame(raf);ro.disconnect();d?.dispose();dance.current=null;};},[]);
 useEffect(()=>{try{localStorage.setItem('morphopiano-studies-v1',JSON.stringify(studies));}catch{}},[studies]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setImmersive(false);};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
 // Restore a stored landscape once output is unlocked. Never open an input.
 useEffect(()=>{
  if(!awake||air!==4||!soundId||readingSound||busy||bufferFor(soundId))return;
  let active=true;setAudioError('');
  void pickSound(soundId).then(item=>{if(active)setDecodedSound(item.id)}).catch(e=>{if(active)setAudioError(String(e));});
  return()=>{active=false};
 },[awake,air,soundId,readingSound,busy]);
 useEffect(()=>{
  if(busy||transport.current||demo)return;
  if(ready&&(!profile.air||profile.air!==4||bufferFor(soundId)))configureAir(original?{...profile,air:0}:profile);
  else if(!ready||profile.air===4&&!bufferFor(soundId))silence();
 },[profile,busy,ready,awake,original,demo,decodedSound,soundId]);
 useEffect(()=>{if(transport.current)return;native.current?.configure(profile,mix);resonanceLayer.current?.configure(profile,mix);take.current?.configure(profile,mix,performance.now());},[profile,mix,ready,busy]);
 useEffect(()=>{const hide=()=>{if(document.hidden){if(player.current)pauseDemo();else stop();}};document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',stop);return()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',stop);stop();};},[]);
 const [tuning,setTuning]=useState(()=>{try{const n=Number(localStorage.getItem('po-tuning'));return n>=415&&n<=466?n:440}catch{return 440}});
 useEffect(()=>{resonanceLayer.current?.tune(tuning);tuneAtmosphere(tuning);try{localStorage.setItem('po-tuning',String(tuning))}catch{}},[tuning]);
 function detectLa(pcm:PCM){
  const x=pcm.channels[0],rate=pcm.rate;
  const length=Math.floor(rate*.22);
  if(!x||x.length<length)return null;
  let start=0,best=0;
  for(let i=0;i+length<x.length;i+=Math.floor(length/2)){let energy=0;for(let j=i;j<i+length;j+=8)energy+=x[j]*x[j];if(energy>best){best=energy;start=i}}
  if(best<.0001)return null;
  let peak=0,hz=440;
  for(let f=415;f<=466;f+=.2){let re=0,im=0;for(let j=0;j<length;j+=2){const w=.5-.5*Math.cos(2*Math.PI*j/length),p=2*Math.PI*f*j/rate;re+=x[start+j]*w*Math.cos(p);im+=x[start+j]*w*Math.sin(p)}const power=re*re+im*im;if(power>peak){peak=power;hz=f}}
  return peak>best*10&&hz>415.3&&hz<465.7?Math.round(hz*10)/10:null;
 }
 const [balanceStatus,reportBalance]=useState('');
 const captureGrains=useRef<{start:number;items:{time:number;n:number}[]}|null>(null);
 const calibrating=useRef(false);
 function trimKey(m:Morph,name:string){return 'po-balance-v1:'+name+':'+balanceKey(m)}
 function savedTrim(m:Morph,name:string){
  try{const x=Number(localStorage.getItem(trimKey(m,name)));if(x>=.7&&x<=1.22)return x}catch{}
  return 1;
 }
 useEffect(()=>reportBalance(''),[index,connectedName]);
 async function testStereo(){
  const engine=native.current,m=state.current.profile;
  if(!engine||busy||transport.current||recording||held.current.size||sustainDown.current){reportBalance('Relâche les touches et les pédales avant la mesure.');return;}
  const ctrl=new AbortController(),signal=ctrl.signal;calibrating.current=true;transport.current=ctrl;setBusy(true);
  reportBalance('Deux notes vont sonner, à gauche puis à droite.');
  try{
   let preferred='';try{preferred=localStorage.getItem('po-usb-input')||''}catch{}
   const {selected}=reliefInputs(await discoverInputs(true),preferred);
   if(!selected)throw Error('Entrée du piano introuvable. Vérifie le câble USB.');
   const port=midi.current!;await isolatedCapture(async()=>{
    engine.panic();engine.setCaptureLevel(.6);engine.configure(m,0);
    const probe=(pan:number)=>captureEdition(selected.deviceId,async()=>{
     signal.throwIfAborted();port.send([177,10,pan]);await delay(80,signal);engine.on(64,68);await delay(520,signal);engine.off(64);
    },signal,480,true,true);
    try{const a=await probe(0);await delay(360,signal);const b=await probe(127);reportBalance(stereoCheck(a.channels,b.channels));}
    finally{port.send([177,10,64])}
   });
  }catch(e){reportBalance(signal.aborted?'Mesure annulée.':String(e))}
  finally{engine.panic();engine.setCaptureLevel(1);if(engine===native.current)engine.configure(state.current.profile,state.current.mix);if(transport.current===ctrl)transport.current=null;calibrating.current=false;setBusy(false);}
 }
 async function connectionJingle(engine:PianoEngine,name:string){
  if(transport.current||engine!==native.current||held.current.size||sustainDown.current||recording){reportBalance('Relâche les touches et les pédales avant la calibration.');return;}
  const ctrl=new AbortController(),signal=ctrl.signal;
  transport.current=ctrl;setBusy(true);calibrating.current=true;
  const tone=state.current.profile;
  const phrase=async()=>{engine.panic();engine.setCaptureLevel(.62);engine.configure({...tone,midiOff:false},0);
   for(const note of [60,67,72,76,69]){signal.throwIfAborted();engine.on(note,58);await delay(note===69?1100:210,signal);engine.off(note);await delay(70,signal)}
  };
  try{
   reportBalance('Signature PianoRizon · vérification…');
   let selected;
   try{let preferred='';try{preferred=localStorage.getItem('po-usb-input')||''}catch{};selected=reliefInputs(await discoverInputs(false),preferred).selected}catch{}
   signal.throwIfAborted();
   if(selected){
    const pcm=await isolatedCapture(()=>captureEdition(selected.deviceId,phrase,signal,650,true));
    const tail={...pcm,channels:pcm.channels.map(ch=>ch.subarray(Math.max(0,ch.length-Math.floor(pcm.rate*1.65))))};const hz=detectLa(tail);if(hz!==null)setTuning(hz);
    if(pcm.peak>.001){const measured=Math.max(.35,Math.min(.72,.62*.65/pcm.peak));try{const old=Number(localStorage.getItem('po-capture-level:'+name));const level=old>=.35&&old<=.72?Math.min(measured,old*.8+measured*.2):measured;localStorage.setItem('po-capture-level:'+name,String(level))}catch{};reportBalance('Signature jouée · Studio calibré'+(hz===null?' · La non mesurable.':' · La '+hz+' Hz.'));setMessage('MIDI connecté · retour audio mesuré.')}
    else{reportBalance('Signature jouée · retour audio silencieux.');setMessage('MIDI connecté · audio à vérifier.')}
   }else{await phrase();reportBalance('Signature jouée · USB Audio non détecté.');setMessage('MIDI connecté · audio non vérifié.')}
  }catch(e){if(!signal.aborted){reportBalance('Vérification audio indisponible.');setMessage('MIDI connecté · calibration à relancer.')}}finally{
   engine.panic();engine.setCaptureLevel(1);if(engine===native.current)engine.configure(state.current.profile,state.current.mix);
   if(transport.current===ctrl)transport.current=null;calibrating.current=false;setBusy(false);
  }
 }
 function handleMidi(d:Uint8Array){if(transport.current)return;const e=decodePianoMessage(d);if(!e)return;
  if(e.kind==='on'){if(!midiSeenRef.current){midiSeenRef.current=true;setMidiSeen(true);}noteOn(e.note,e.velocity);}
  else if(e.kind==='off'){noteOff(e.note);}
  else if(e.kind==='sustain'){sustain(e.down);}
  else if(e.kind==='middle'){if(e.down&&!pedalDown.current){pedalDown.current=true;startPedal();}else if(!e.down&&pedalDown.current){pedalDown.current=false;freezePedal();}}

 }
 async function bind(m:PianoMidi,inId:string,outId:string){if(connecting.current||transport.current||m!==midi.current)return;connecting.current=true;setLoading(true);const g=generation.current;try{
  await m.bind(inId,outId,2);if(g!==generation.current||m!==midi.current)return;

  const n=new PianoEngine(m,(n,v)=>{
    dance.current?.response(n,v);
    if(!captureGuard.current&&resonanceLayer.current&&padContext()?.state==='running'){const layer=resonanceLayer.current;layer.note(n,v);layer.off(n,layer.c.currentTime+.18);}
    const log=captureGrains.current;
    if(log&&playArtRef.current?.morph.id.startsWith('cosmos')&&log.items.length<20000)log.items.push({time:(performance.now()-log.start)/1000+.2,n});
  });native.current=n;n.configure(state.current.profile,state.current.mix);setConnectedName(m.output?.name??'Yamaha');armTouch();setReady(true);setIntro(false);setView('play');setManualPorts(false);setMessage('');midiSeenRef.current=false;setMidiSeen(false);
 }catch(e){if(g===generation.current){resetNative();await m.disconnect();setMessage(String(e));setManualPorts(true);}}finally{connecting.current=false;if(g===generation.current)setLoading(false);}
 }
 function refreshPorts(m:PianoMidi,p:UsbPorts){if(m!==midi.current)return;setPorts(p);if(native.current||connecting.current)return;
  const selected=choosePianoPorts(p);setInput(old=>p.inputs.some(x=>x.id===old)?old:selected?.input??'');setOutput(old=>p.outputs.some(x=>x.id===old)?old:selected?.output??'');
  if(selected&&autoConnect.current&&!transport.current){setInput(selected.input);setOutput(selected.output);void bind(m,selected.input,selected.output);}
  else if(p.inputs.length&&p.outputs.length){setManualPorts(true);setMessage('Choisis les deux ports de ton Yamaha.');}
  else setMessage('En attente du piano. Branche le câble USB TO HOST.');
 }
 async function scan(){if(connecting.current||transport.current||native.current)return;autoConnect.current=true;const g=generation.current;setLoading(true);setMessage('Recherche du piano MIDI…');try{
  await disconnecting.current;if(g!==generation.current)return;
  if(!midi.current){const m=new PianoMidi({message:handleMidi,status:s=>setMessage(s),lost:()=>{resetNative();setMessage('Piano débranché. Rebranche-le pour reprendre.');},portsChanged:p=>refreshPorts(m,p)});midi.current=m;}
  const m=midi.current;const ports=await m.scan();if(g!==generation.current||m!==midi.current)return;refreshPorts(m,ports);
 }catch(e){if(g===generation.current)setMessage(String(e));}finally{if(g===generation.current&&!connecting.current)setLoading(false);}
 }

 function invalidateMaster(){master.current=null;setMasterReady(false);setProcessedReady(false);setMasterInfo(null);}
 const currentClip=work.clips.find(c=>c.id===selected)??work.clips.at(-1);
 async function install(raw:PCM,clip:Clip,valid=()=>true){
  let source=raw;
  if(raw.pianoOnly&&usesAir(sequence([clip]))){
   try{source=await pianoMix(raw,sequence([clip]),true);}
   catch(e){if(valid())setWorkMessage('Paysage indisponible : '+String(e));}
  }
  if(!valid())return;
  master.current={piano:raw.pianoOnly?raw:undefined,raw:source,pcm:null,work:{...workRef.current,title:clip.name,clips:[clip]}};
  setMasterReady(true);setProcessedReady(false);setMasterInfo({title:clip.name,rawPeak:raw.peak,rate:raw.rate,channels:source.channels.length,seconds:raw.frames/raw.rate});
 }
 useEffect(()=>{let valid=true;
  if(view!=='edition'||!currentClip||master.current?.work.clips[0].id===currentClip.id){restore(false);return;}
  restore(true);archive(currentClip.id).then(async raw=>{if(valid&&raw)await install(raw,currentClip,()=>valid);}).catch(()=>{if(valid)setWorkMessage('Stockage audio local indisponible.');}).finally(()=>{if(valid)restore(false);});
  return()=>{valid=false;};
 },[view,currentClip,work]);
 function changeWork(next:Work){const old=workRef.current;const normalized=cleanWork(next);if(!normalized)return;setHistory(h=>[...h,old].slice(-30));workRef.current=normalized;setWork(normalized);invalidateMaster();}
 function undo(){if(!history.length)return;const previous=history[history.length-1];setHistory(h=>h.slice(0,-1));workRef.current=previous;setWork(previous);invalidateMaster();}
 useEffect(()=>{try{localStorage.setItem('morphopiano-work-v1',JSON.stringify(work));}catch{setWorkMessage('Stockage local saturé : sauvegarde le fichier .morpho.json.');}},[work]);
 function finishTake(){armed.current=false;setRecording(false);const t=take.current;if(!t)return;take.current=null;window.clearTimeout(takeTimer.current);setRecording(false);const current=workRef.current;const c=t.finish(performance.now(),'Impro '+new Date().toLocaleString('fr-FR'));if(!c){setWorkMessage('Aucune note enregistrée.');return;}changeWork({...current,clips:[...current.clips,c]});select(c.id);setWorkMessage('Prise MIDI enregistrée.');}
 function beginTake(now:number){if(take.current||transport.current)return;const w=workRef.current,room=Math.min(180000,LIMIT_MS-workDuration(w));if(room<1000||w.clips.length>=60){armed.current=false;setRecording(false);setWorkMessage('Mémoire pleine. Libère une prise dans Studio.');return;}started.current=now;bars.current=[];take.current=new Take(state.current.profile,state.current.mix,now,room);if(sustainDown.current)take.current.pedal(true,now);setRecording(true);setWorkMessage('Enregistrement en cours…');takeTimer.current=window.setTimeout(finishTake,room);}
 function record(){if(recording){const saved=!!take.current;finishTake();if(saved){setImmersive(false);setView('edition')}else setWorkMessage('');}else{started.current=0;bars.current=[];armed.current=true;setRecording(true);setWorkMessage('En attente de la première note…');}}
 function navigate(next:View){if(busy||readingSound)return;if(demo&&next==="usb")stop();else if(demo&&next==="edition")pauseDemo();if(next==='edition'&&recording){if(held.current.size||sustainDown.current){setWorkMessage('Relâche les touches et la pédale pour quitter le jeu.');return;}finishTake();}setView(next);setImmersive(false);}
 function panicSound(){resonanceLayer.current?.reset();silence();native.current?.panic();held.current.clear();sustainDown.current=false;dance.current?.resetNotes();pulse.current=calm();}
 function applyEvent(e:Event){if(e.kind==='setting'){const i=Math.max(0,LEGACY_MORPHS.findIndex(m=>m.id===e.morph.id));const v={morph:e.morph,mix:e.mix,index:i};playArtRef.current=v;setPlayArt(v);native.current?.configure(e.morph,e.mix);if(!captureGuard.current)resonanceLayer.current?.configure(e.morph,e.mix);}else if(e.kind==='on')noteOn(e.n,e.v);else if(e.kind==='off')noteOff(e.n);else if(e.kind==='pedal')sustain(e.on);else if(e.kind==='boundary'){sustain(false);for(const n of held.current)noteOff(n);}}
 async function run(clips:Clip[],device?:string,allowMono=false,signature=false){if(!clips.length||transport.current||take.current||!native.current)return;if(held.current.size||sustainDown.current||pedalDown.current){setWorkMessage('Relâche les touches et les pédales avant le rejeu.');return;}const controller=new AbortController();transport.current=controller;setBusy(true);setPosition(0);pedalDown.current=false;pedalGesture.current=null;panicSound();setWorkMessage(device?'Capture USB en préparation…':'Lecture MIDI…');try{
 let lastProgress=-150;const progress=(ms:number)=>{if(ms-lastProgress>=150){lastProgress=ms;setPosition(ms);}};const originalEvents=sequence(clips),events=compileAcousticScore(originalEvents);const engine=native.current!;await engine.prepare(events);for(const e of events)if(e.kind==='setting'&&!e.morph.acoustic)engine.setBalance(e.morph,savedTrim(e.morph,connectedName));if(!device&&usesAir(events))await prepareFiles(events,soundId);controller.signal.throwIfAborted();

 const replay=()=>playEvents(events,e=>{
   if(!device&&e.kind==='boundary')endLoop();
   if(!device&&e.kind==='setting')configureAir(e.morph);

   applyEvent(e);
 },controller.signal,progress);
 if(device){captureGuard.current=true;const snapshot={...workRef.current,title:clips.length===1?clips[0].name:workRef.current.title,clips:structuredClone(clips)};const raw=await isolatedCapture(async()=>{
   const engine=native.current!;
   try{
    let initial=.50;try{const saved=Number(localStorage.getItem('po-capture-level:'+connectedName));if(saved>=.35&&saved<=.72)initial=Math.min(.50,saved)}catch{}
    for(const level of [initial,Math.min(.32,initial*.65),.22]){
     controller.signal.throwIfAborted();panicSound();engine.setCaptureLevel(level);
     lastProgress=-150;setPosition(0);
     setWorkMessage(level===initial?'Capture du piano · sortie audio suspendue':'Nouvelle capture à niveau réduit');
     await delay(600,controller.signal);
     const items:{time:number;n:number}[]=[];
     const pcm=setReplayOffset(await captureEdition(device,async()=>{
      captureGrains.current={start:performance.now(),items};
      await replay();
     },controller.signal,3500,allowMono),events);
     captureGrains.current=null;
     if(items.length)pcm.particles=items;
     if(pcm.peak<.85){
      if(pcm.peak>.78){const next=Math.max(.35,Math.min(level,level*.68/pcm.peak));try{localStorage.setItem('po-capture-level:'+connectedName,String(next))}catch{}}
      if(signature){
       const stereo={...pcm,channels:[pcm.channels[0].slice(),(pcm.channels[1]??pcm.channels[0]).slice()]};
       const groups=[{name:'Graves',test:(n:number)=>n<55,pan:-.22},{name:'Médiums',test:(n:number)=>n>=55&&n<72,pan:.025},{name:'Aigus',test:(n:number)=>n>=72,pan:.22}];
       const registers:string[]=[];let count=0;
       // Store independent aligned passes under this capture's unique ID. They are
       // never replayed into the primary capture, only used for bounded side energy.
       const prefix=snapshot.clips[0].id+':'+crypto.randomUUID()+':';
       try{
        await archive(prefix+'Piano direct',pcm);registers.push(prefix+'Piano direct');
        for(const group of groups){
         if(!events.some(e=>e.kind==='on'&&group.test(e.n)))continue;
         controller.signal.throwIfAborted();panicSound();engine.setCaptureLevel(level);
         setWorkMessage('Studio HD · '+group.name);lastProgress=-150;setPosition(0);
         await delay(600,controller.signal);
         const subset=events.filter(e=>(e.kind!=='on'&&e.kind!=='off')||group.test(e.n));
         let stem:PCM;
         try{stem=setReplayOffset(await captureEdition(device,()=>playEvents(subset,e=>applyEvent(e),controller.signal,progress),controller.signal,3500,true),subset);}
         catch(e){if(controller.signal.aborted)throw e;continue;}
         if(stem.rate!==pcm.rate||stem.peak>=.85||stem.peak<.0001)continue;
         const {lag,score}=alignRegister(pcm,stem);
         if(score<.15)continue;
         const aligned=alignedStem(pcm,stem,lag);
         if(addRegisterSide(pcm,stereo,aligned,group.pan,score))count++;
         try{await archive(prefix+group.name,aligned);registers.push(prefix+group.name);}catch{}
        }
       }catch(e){if(controller.signal.aborted){for(const key of registers)await archive(key,null).catch(()=>{});throw e;}}
       return {...(count?phaseGuard(stereo):pcm),registers};
      }
      return pcm;
     }
     try{localStorage.setItem('po-capture-level:'+connectedName,String(Math.max(.35,level*.65)))}catch{}
    }
    throw Error('Niveau USB toujours trop élevé. Réduis le gain de l’entrée audio avant de réessayer.');
   }finally{captureGrains.current=null;engine.setCaptureLevel(1);panicSound();}
 });
 controller.signal.throwIfAborted();
 setWorkMessage('Entrée fermée · sauvegarde du piano…');
 // Preserve the original capture headroom for mastering.
 controller.signal.throwIfAborted();invalidateMaster();await install(raw,snapshot.clips[0],()=>!controller.signal.aborted);controller.signal.throwIfAborted();
 {try{const previous=await archive(snapshot.clips[0].id);await archive(snapshot.clips[0].id,raw);for(const key of previous?.registers??[])if(!raw.registers?.includes(key))await archive(key,null).catch(()=>{});setWorkMessage(raw.input?.image==='Mono'||raw.input?.image==='Double mono'?'Source USB mono · scène reconstruite dans le Studio.':'Capture USB prête · production HD automatique.');}catch{setWorkMessage('Stockage indisponible. Exporte ton original avant de quitter cette prise.');}}}
 else{await armTouch();controller.signal.throwIfAborted();await replay();await delay(3200,controller.signal);setWorkMessage('Lecture terminée.');}
 }catch(e){setWorkMessage((e as Error).name==='AbortError'?'Lecture interrompue.':String(e));}finally{captureGuard.current=false;panicSound();transport.current=null;playArtRef.current=null;setPlayArt(null);setBusy(false);setPosition(0);native.current?.configure(state.current.profile,state.current.mix);}}
 async function selectMix(withAir:boolean){
  const m=master.current;
  if(!m?.piano||transport.current||busy||take.current)return;
  const controller=new AbortController();transport.current=controller;setBusy(true);
  setWorkMessage(withAir?'Ajout de l’ambiance hors ligne…':'Piano seul…');
  try{
   const next=await pianoMix(m.piano,sequence(m.work.clips),withAir);
   controller.signal.throwIfAborted();
   if(m!==master.current)return;
   m.raw=next;m.pcm=null;m.resonances=undefined;m.mechanics=undefined;setProcessedReady(false);
   setMasterInfo(i=>i?{...i,rawPeak:next.peak,peak:undefined}:null);
   setWorkMessage(withAir?'Piano et ambiance prêts.':'Sans paysage · O•° conservés.');
  }catch(e){setWorkMessage(controller.signal.aborted?'Mix annulé.':'Mix inchangé. '+String(e))}
  finally{transport.current=null;setBusy(false)}
 }
 function cancelTransport(){transport.current?.abort();panicSound();}
 async function prepareMaster(masterSettings:MasterSettings){const m=master.current;if(!m||transport.current||take.current)return;const controller=new AbortController();transport.current=controller;setBusy(true);setProcessedReady(false);m.pcm=null;setMasterInfo(i=>i?{...i,peak:undefined}:null);setWorkMessage('Production HD · matière, résonances et équilibre…');try{const events=sequence(m.work.clips);
 const acoustic=events.some(e=>e.kind==='setting'&&e.morph.acoustic);
 let source=m.raw;m.resonances=undefined;m.mechanics=undefined;
 if(acoustic){
  const textured=await renderStudioTexture(m.piano??m.raw,events,controller.signal);
  if(textured!==(m.piano??m.raw)){
   // Apply the studio rack to the piano, not to an independently imported
   // ambience. Rebuild that mix from the untouched recording when present.
   source=m.piano&&m.raw!==m.piano?await pianoMix(textured,events,true):textured;
  }
  controller.signal.throwIfAborted();
  const room=await renderPianoRoom(m.piano??m.raw,events,controller.signal);
  const resonance=await renderResonances(m.piano??m.raw,events,controller.signal);
  const mechanical=await renderMechanics(m.piano??m.raw,events,controller.signal);
  controller.signal.throwIfAborted();
  const stems=[{key:'room',pcm:room,cap:.12},{key:'resonances',pcm:resonance,cap:.20},{key:'mechanics',pcm:mechanical,cap:.0794}].flatMap(s=>s.pcm?[{...s,pcm:s.pcm}]:[]);
  if(stems.length){const result=mixAcousticStems(source,m.piano??m.raw,stems);source=result.mix;m.resonances=result.layers.resonances;m.mechanics=result.layers.mechanics;}
  else if(source.channels.length===2&&inspectAudio(source.channels).image==='Phase à vérifier')source=phaseGuard({...source,channels:source.channels.map(ch=>ch.slice())});
 }
 const pcm=await renderMaster(source,acoustic?{...masterSettings,spatial:source.channels.length===1,width:masterChoice(source),professional:true}:masterSettings,controller.signal,events);if(controller.signal.aborted)throw new DOMException('Interrompu','AbortError');m.pcm=pcm;setProcessedReady(true);setMasterInfo(i=>i?{...i,peak:pcm.peak,channels:pcm.channels.length}:null);setWorkMessage('Audio HD prêt. Écoute et exporte.');}catch(e){setWorkMessage((e as Error).name==='AbortError'?'Mastering interrompu.':String(e));}finally{transport.current=null;setBusy(false);}}
 async function listenMaster(raw:boolean){const m=master.current,pcm=raw?(m?.piano??m?.raw):m?.pcm;if(!pcm||transport.current||take.current)return;const controller=new AbortController();transport.current=controller;setBusy(true);setPosition(0);panicSound();setWorkMessage(raw?'Écoute de la capture brute…':'Préécoute du master final…');try{await previewPCM(pcm,controller.signal,setPosition,()=>{});setWorkMessage('Écoute terminée.');}catch(e){setWorkMessage((e as Error).name==='AbortError'?'Écoute arrêtée.':String(e));}finally{transport.current=null;setBusy(false);setPosition(0);}}
 const fileTitle=(title:string)=>title.replace(/[^\p{L}\p{N}_ -]/gu,'').trim().slice(0,60)||'pianOrizon';
 async function exportMaster(original=false){const source=master.current;const m=source&&{pcm:original?source.raw:source.pcm,work:{...source.work,title:source.work.title+(source.piano?(source.raw===source.piano?' - piano seul':' - avec ambiance'):'')+(original?' original':' sublimé')}};if(!m?.pcm||transport.current)return;download(wav24(m.pcm),fileTitle(m.work.title)+'.wav');}
 async function exportStem(key:string){
  const m=master.current;if(!m||busy)return;
  try{const pcm=key==='mechanics'?m.mechanics:key==='resonances'?m.resonances:key==='source'?m.piano??m.raw:await archive(key);
   if(!pcm)throw Error('Piste indisponible : relance la production.');
   const name=key==='mechanics'?'Mécanique':key==='resonances'?'Résonances':key==='source'?'Capture USB':key.split(':').at(-1);
   download(wav24(pcm),fileTitle(m.work.title+' - '+name)+'.wav');
  }catch(e){setWorkMessage(String(e));}
 }
 async function exportMP3(original=false){const source=master.current;const m=source&&{pcm:original?source.raw:source.pcm,work:{...source.work,title:source.work.title+(source.piano?(source.raw===source.piano?' - piano seul':' - avec ambiance'):'')+(original?' original':' sublimé')}};if(!m?.pcm||transport.current)return;const controller=new AbortController();transport.current=controller;setBusy(true);setWorkMessage('Encodage MP3…');let worker:Worker|null=null;try{const blob=await new Promise<Blob>((resolve,reject)=>{if(controller.signal.aborted){reject(new DOMException('Interrompu','AbortError'));return;}worker=new Worker(import.meta.env.BASE_URL+'mp3.worker.js',{type:'module'});worker.onmessage=e=>{if(e.data.error)reject(Error(e.data.error));else if(e.data.blob)resolve(e.data.blob);else if(e.data.progress!==undefined)setWorkMessage('MP3 · '+Math.round(e.data.progress*100)+' %');};worker.onerror=()=>reject(Error('Encodeur MP3 indisponible.'));controller.signal.addEventListener('abort',()=>reject(new DOMException('Interrompu','AbortError')),{once:true});const channels=m.pcm!.channels.map(c=>c.slice());worker.postMessage({rate:m.pcm.rate,channels},channels.map(c=>c.buffer));});download(blob,fileTitle(m.work.title)+'.mp3');setWorkMessage('MP3 exporté.');}catch(e){setWorkMessage(String(e));}finally{(worker as Worker|null)?.terminate();transport.current=null;setBusy(false);}}
 async function exportVideo(original=false){const source=master.current;const m=source&&{pcm:original?source.raw:source.pcm,work:{...source.work,title:source.work.title+(source.piano?(source.raw===source.piano?' - piano seul':' - avec ambiance'):'')+(original?' original':' sublimé')}};if(!m?.pcm||transport.current)return;const controller=new AbortController();transport.current=controller;setBusy(true);setWorkMessage('Rendu vidéo…');try{const result=await renderFilm(m.pcm,m.work.clips,m.work.title,controller.signal,setPosition);download(result.blob,fileTitle(m.work.title)+'.'+result.ext);setWorkMessage(result.ext==='mp4'?'MP4 exporté.':'WebM exporté : MP4 non proposé par cet encodeur.');}catch(e){setWorkMessage(String(e));}finally{transport.current=null;setBusy(false);setPosition(0);}}
 function saveStudy(){if(studies.length>=40){setNotice('Collection pleine : libère un emplacement avant de conserver.');return;}const name=studyName.trim()||(custom?'Orizon '+String(studies.length+1).padStart(2,'0'):variant.name+' · '+String(studies.length+1).padStart(2,'0'));setStudies(prev=>[{id:crypto.randomUUID(),name:name.slice(0,40),morph:{...profile,name},mix},...prev].slice(0,40));setStudyName('');setNotice('O•° enregistré.');}
 function selectEnvironment(id:number,level=airLevel){
  if(!ENVIRONMENTS.some(x=>x.id===id))id=0;
  if(id===air&&Math.min(1,airVolume(level))===airLevel&&!original&&awake)return;
  silence();dry(false);setAir(id);setAirLevel(Math.min(1,airVolume(level)));
  if(id)void (demoContext.current?demoContext.current.resume():unlock()).then(()=>setAwake(true)).catch(()=>{setAwake(false);setAudioError('Sortie audio indisponible.');});
 }
 function chooseBase(i:number){if(busy||readingSound||i<0||i>=ACOUSTIC_PRESETS.length)return false;
  const m=profiles[ACOUSTIC_PRESETS[i].id]??ACOUSTIC_PRESETS[i];
  selectEnvironment(m.air??0,m.airLevel??.32);
  setUndoTone(null);setStudyName("");setCustom(null);setIndex(i);if(!state.current.mix)manual(.65);return true;}
 function recallStudy(study:Study){
  if(busy||readingSound)return;const found=ACOUSTIC_PRESETS.findIndex(m=>m.id===study.morph.id),i=Math.max(0,found);
  const x=acousticRecipe(study.morph,i);
  if(study.morph.air===4&&study.morph.soundId){setAirLevel(Math.min(1,study.morph.airLevel??.32));void selectSound(study.morph.soundId);}
  else selectEnvironment(study.morph.air??0,study.morph.airLevel??.32);
  setUndoTone(null);setStudyName("");
  setCustom({...x,id:ACOUSTIC_PRESETS[i].id,name:study.name});setIndex(i);manual(study.mix);setNotice(study.name+' · restauré');navigate('play');
 }
 async function share(){const url=new URL(location.href);url.hash=presetFragment(profile,mix);try{if(navigator.share){await navigator.share({title:'pianOrizon•° — '+variant.name,url:url.href});}else{await navigator.clipboard.writeText(url.href);setNotice('Lien de ton Orizon copié.');}}catch(e){if((e as Error).name!=='AbortError')setNotice('Partage indisponible : '+String(e));}}
 function resetTone(){
   if(busy)return;
   const next=undoTone??{...(ACOUSTIC_PRESETS[index]??ACOUSTIC_PRESETS[0])};
   setUndoTone(undoTone?null:variant);
   if(custom)setCustom(next);
   else setProfiles(prev=>({...prev,[variant.id]:next}));
 }
 useEffect(()=>{
   const el=dialog.current!;
   if(view==='play'){el.close();return;}
   if(!el.open)el.showModal();
   el.scrollTop=0;
 },[view]);
 useEffect(()=>{
   function save(){try{localStorage.setItem('po-transnumeriste-instrument',JSON.stringify({id:variant.id,custom,mix,period,air,airLevel,soundId}))}catch{}}
   const timer=setTimeout(save,250);
   window.addEventListener('pagehide',save);
   return ()=>{clearTimeout(timer);window.removeEventListener('pagehide',save)};
 },[variant,custom,mix,period,air,airLevel,soundId]);
 function modify(){navigate('lab')}
 const [updateWorker,setUpdateWorker]=useState<ServiceWorker|null>(null);
 const updating=useRef(false);
 useEffect(()=>{
  if((window as any).PianoAndroid||!import.meta.env.PROD||!('serviceWorker' in navigator))return;
  let active=true;let reg:ServiceWorkerRegistration|undefined;
  const waiting=()=>{if(active&&navigator.serviceWorker.controller&&reg?.waiting)setUpdateWorker(reg.waiting)};
  const found=()=>{const worker=reg?.installing;if(worker)worker.addEventListener('statechange',waiting);};
  const changed=()=>{if(updating.current)location.reload();};
  navigator.serviceWorker.addEventListener('controllerchange',changed);
  const register=async()=>{try{reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});if(!active)return;waiting();reg.addEventListener('updatefound',found);void reg.update().catch(()=>{});}catch{}};
  void register();
  return()=>{active=false;reg?.removeEventListener('updatefound',found);navigator.serviceWorker.removeEventListener('controllerchange',changed);};
 },[]);
 async function refreshVersion(){
  if(!updateWorker||updating.current||busy||recording||readingSound||transport.current||held.current.size||sustainDown.current||pedalDown.current)return;
  updating.current=true;stop();await disconnecting.current;
  updateWorker.postMessage('ACTIVATE_UPDATE');
 }

 const tabs=['play','lab','edition'] as const;
 const nav=<nav className="dock" aria-label="Espaces" style={{'--page':Math.max(0,tabs.findIndex(v=>v===view))} as React.CSSProperties}>{tabs.map((v,i)=><button key={v} disabled={busy} aria-current={view===v?'page':undefined} onClick={()=>navigate(v)}>
 <svg viewBox="0 0 32 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="16" cy="12" r="9"/><path d={['M1 12H31','M16 3V21M7 12H25M11 5L21 19','M1 12H10L13 7L16 17L19 5L22 12H31'][i]}/></svg>{['Piano','Atelier','Studio'][i]}</button>)}</nav>;
 return <main className={"morph-app atelier-app "+(immersive?"immersive ":"")+"instrument console prisme "+(awakePanel?"awake":"asleep")} onPointerDownCapture={()=>{wake();if(!demo&&!intro&&ready&&!busy&&(!resonanceLayer.current||padContext()?.state==='suspended')&&!loadingBank.current)armTouch()}} onFocusCapture={wake} style={{"--edition":themeColor} as React.CSSProperties}> {intro&&<Cosmos connect={connectPiano} loading={loading} explore={!ready&&!recording&&!busy?explore:undefined} resume={!first} current={displayName} recording={recording} ready={ready} name={connectedName} status={message} scan={()=>void scan()} close={closeIntro}/>}
 <header className="atelier-header"><button className="signature" disabled={busy} onClick={()=>{if(demo)stop();setIntro(true)}} aria-label="Retour à l’accueil pianOrizon"><span>pian<em>O</em>rizon<sup>•°</sup></span><small className="home-caption">Accueil</small></button><button className="link-usb" onClick={()=>navigate('usb')}><i className={ready?'on':''}/>{ready?'Piano connecté':'Connecter'}</button><button className="quiet" hidden={view!=="play"} onClick={()=>setImmersive(v=>!v)} aria-pressed={immersive}>{immersive?"Quitter":"Immersion"}</button>
 </header>
 {!demo&&!ready&&!immersive&&<button className="requirements" onClick={()=>navigate('usb')}>
 <span><strong>Matériel requis</strong> · Piano avec MIDI USB et interface audio USB intégrée</span><span>Vérifier ›</span></button>}
 {!demo&&!immersive&&!navigator.requestMIDIAccess&&<p role="alert">Web MIDI indisponible ici. Ouvre cette page dans un navigateur compatible sur un appareil prenant en charge le MIDI USB.</p>}
 {view==='play'&&nav}
 {updateWorker&&!recording&&!busy&&!immersive&&view==='play'&&<button className="requirements" onClick={()=>void refreshVersion()}>Nouvelle version disponible · Actualiser</button>}
 {demo&&<section className="demo-bar" aria-label="Explorer">
 {audioMeter&&<small style={{display:"block",fontVariantNumeric:"tabular-nums"}}>RMS {audioMeter.rmsDb.toFixed(1)} dBFS · Crête {audioMeter.peakDb.toFixed(1)} dBFS · Gain {audioMeter.makeupDb.toFixed(1)} dB · Retards {audioMeter.lateTicks}</small>}
 <div><button disabled={waiting} aria-label={playing?'Pause':'Lecture'} onClick={()=>{if(playing)pauseDemo();else if(failure||!player.current)void listen(song==='local'?imported.current!:song);else{player.current.play();setPlaying(true)}}}>{waiting?'…':<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d={playing?'M3 2h3v12H3zM10 2h3v12h-3z':'M3 1l11 7-11 7z'}/></svg>}</button>
 <select aria-label="Morceau" value={song} disabled={waiting} onChange={e=>void listen(e.target.value==='local'?imported.current!:e.target.value)}>
 <option value="satie">Gymnopédie nº 1 · Satie</option><option value="beethoven">Lettre à Élise · Beethoven</option>
 {imported.current&&<option value="local">{imported.current.name}</option>}</select>
 <button disabled={waiting} onClick={()=>midiPicker.current?.click()}>＋ MIDI</button>
 <input hidden ref={midiPicker} type="file" accept=".mid,.midi,audio/midi" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void listen(f)}}/>
 </div>
 {failure?<small role="alert">{failure}</small>:<small role="status">{waiting?'Préparation du piano…':original||mix===0?'Piano seul · référence':'Avec O•° · Audio fluide'}</small>}
 </section>}
 <div className="sun-panel">
 <div className="stage sculpture-stage" ref={stage}>
 <Crown index={stagePosition} count={count} step={stepOrizon} mix={mix} select={selectHorizon} change={manual} edit={modify} immerse={()=>setImmersive(v=>!v)} disabled={busy||intro||view!=='play'} wake={wake}/>

 <output className="mix-value">{Math.round((original?0:playArt?.mix??mix)*100)} %</output>
 </div>
 <div className="sun-title">
 <button aria-label="Orizon précédent" disabled={busy} onClick={()=>stepOrizon(-1)}>‹</button>
 <button className="sound-name" disabled={busy} onClick={()=>navigate('library')}><small>{custom?'Mon O•°':'O•°'}</small><strong>{displayName}<sup>•°</sup></strong></button>
 <button aria-label="Orizon suivant" disabled={busy} onClick={()=>stepOrizon(1)}>›</button>
 </div>
 {!demo&&<div style={{width:'min(84%,360px)',margin:'5px auto',textAlign:'center'}}>
 <input aria-label="Sensibilité" style={{width:'100%',accentColor:'var(--edition,#ffcda6)'}} type="range" min="0" max="1" step=".01" disabled={busy} value={mix} onChange={e=>manual(+e.target.value)}/>
 <small>Sensibilité · {Math.round(mix*100)} %</small></div>}
 {!demo&&ready&&<div className="acoustic-status" role="status">{bankStatus==='ready'?'Mécanique & résonances stéréo prêtes':bankStatus==='loading'?'Préparation acoustique…':bankStatus==='error'?<button onClick={armTouch}>Réactiver l’acoustique</button>:'Piano natif · acoustique en attente'}</div>}
 <p className="sound-story">{visibleProfile.description}</p>
 {demo?<div className="demo-controls">
 <input aria-label="Sensibilité" type="range" min="0" max="1" step=".01" value={original?0:mix} onChange={e=>{dry(false);manual(Number(e.target.value))}}/>
 <div><button aria-pressed={original||mix===0} onClick={()=>dry(true)}>Piano seul</button><button aria-pressed={!original&&mix>0} onClick={()=>{if(!mix)manual(1);dry(false)}}>Avec O•°</button><button onClick={()=>{stop();setIntro(true)}}>Quitter</button></div>
 </div>:<div className="sun-tools">
 <button disabled={busy} onClick={modify}>Façonner mon O•°</button>
 <Recorder active={recording} disabled={busy} start={started} notes={bars} press={()=>ready?record():navigate('usb')}/>
 <button disabled={busy} onClick={()=>navigate('pedal')}>Pédale</button>
 </div>}
 </div>
 {workMessage&&!recording&&<p className="console-status" role="status">{workMessage}</p>}
 <dialog ref={dialog} className="sheet" aria-label={titles[view]} onCancel={e=>{e.preventDefault();navigate('play')}} onClick={e=>{if(e.target===e.currentTarget&&!busy){const b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)navigate('play')}}}>
 <div className="sheet-title"><button disabled={busy} className="go-home" aria-label="Accueil" onClick={()=>{if(!readingSound){navigate('play');if(demo)stop();setIntro(true)}}}>⌂</button><h2>{titles[view]}</h2><button aria-label="Fermer" disabled={busy} onClick={()=>navigate('play')}>×</button></div>
 <div className="sheet-body">
 {view==='edition'&&!busy&&<div className="pins"><button onClick={()=>{if(!ready){navigate('usb');return;}navigate('play');record()}}>{ready?'● Nouvelle impro':'Connecter le piano'}</button></div>}
 {view==='usb'&&<>
 <section className="compat">
 <p className="eyebrow">AVANT DE JOUER</p>
 <h3>Votre piano est-il compatible ?</h3>
 <p>Le profil actuel est conçu pour le <strong>Yamaha Clavinova CLP-825</strong>. Les autres modèles restent à vérifier.</p>
 <ul>
 <li><strong>Piano numérique avec sons intégrés</strong> et liaison MIDI USB en émission et réception.</li>
 <li><strong>Interface audio USB intégrée (facultative)</strong> pour enregistrer le son dans le Studio. Cherchez « USB Audio Interface » dans la notice. La mention « USB TO HOST » seule ne garantit pas la capture audio.</li>
 <li><strong>Câble USB de données</strong> et ordinateur ou téléphone compatible USB hôte, avec un navigateur prenant en charge Web MIDI. Un adaptateur peut être nécessaire.</li>
 </ul>
 <p className="compat-note">Un port MIDI seul suffit pour jouer les Horizons. La capture du son nécessite une entrée audio. Un clavier maître seul ne convient pas.</p>
 {ready&&<><p role="status">Piano prêt à jouer en MIDI. Aucun réglage du Loopback.</p><small>{audioRoute}{padContext()?.baseLatency?` · tampon estimé : ${Math.round(padContext()!.baseLatency*1000)} ms`:''}</small></>}
 </section> <section className={'usb-session'+(ready?' is-ready':'')} aria-label="Connexion au piano Yamaha">
 {ready?<div className="usb-connected"><div className="usb-signal"><i/><span><strong>{connectedName}</strong><small>{midiSeen?'Prêt à jouer':'Connecté · joue une note'}</small></span></div><button className="quiet" disabled={busy} onClick={stop}>Déconnecter</button></div>:<><div className="usb-top"><div><small className="usb-kicker">USB · MIDI</small><h2>Connecter le piano</h2><p>Branche ton piano en USB, autorise le MIDI et joue. Aucun réglage du retour audio nécessaire.</p></div><button className="primary" disabled={loading||busy} onClick={()=>void scan()}>{loading?'Connexion…':'Connecter'}</button></div>
 {manualPorts&&ports.inputs.length>0&&ports.outputs.length>0&&<div className="usb-ports"><label>Entrée MIDI<select value={input} disabled={loading} onChange={e=>{autoConnect.current=false;setInput(e.target.value);}}><option value="">Choisir</option>{ports.inputs.map(p=><option key={p.id} value={p.id}>{p.name||p.manufacturer||p.id}</option>)}</select></label><label>Sortie MIDI<select value={output} disabled={loading} onChange={e=>{autoConnect.current=false;setOutput(e.target.value);}}><option value="">Choisir</option>{ports.outputs.map(p=><option key={p.id} value={p.id}>{p.name||p.manufacturer||p.id}</option>)}</select></label><button disabled={loading||!input||!output} onClick={()=>{if(midi.current){autoConnect.current=true;void bind(midi.current,input,output);}}}>Connecter ces ports</button></div>}
 {message&&<p role="status" className="usb-status">{message}</p>}
 <details className="usb-help"><summary>Si le piano ne répond pas</summary><p>Utilise un câble USB de données et Chrome ou Edge compatible MIDI. Sur le CLP-825 : transmission canal 1, réception ALL, Control Change et Program Change actifs. Le routage MIDI gère automatiquement le Local Control sur les modèles compatibles. Ne modifie pas le Loopback pour jouer. Si le piano reste muet après un débranchement brutal, réactive Local Control : DEMO/SONG + PIANO/VOICE, puis B3.</p><a href="https://jp.yamaha.com/files/download/other_assets/6/2308726/CLP-825_midi_reference_En_A0.pdf" target="_blank" rel="noreferrer">Référence MIDI Yamaha</a></details></>}
  {ready&&<details className="usb-help"><summary>Paramètres avancés · équilibre sonore</summary>
 <p>Le Studio contrôle automatiquement le niveau à chaque capture. Ces tests matériels sont facultatifs. Baisse le volume avant de les lancer.</p>
 {calibrating.current?<button onClick={()=>transport.current?.abort()}>Annuler la mesure</button>:<>
 <button className="primary" disabled={busy||recording} onClick={()=>{if(native.current)void connectionJingle(native.current,connectedName)}}>Calibrer la capture Studio</button>
 <button disabled={busy||recording} onClick={()=>void testStereo()}>Tester la stéréo · deux notes</button>
</>}
 <small role="status">{balanceStatus}</small></details>}
</section></>}
 {view==='pedal'&&<div className="pedal-options"><p>Garde la pédale enfoncée pour passer du piano à l’Orizon et revenir. Relâche pour garder le son. Au prochain appui, le mouvement s’inverse. Le geste dose la sensibilité acoustique, sans modifier les notes jouées.</p><label className="native-slider">Durée du trajet · {period} s<input aria-label="Durée aller de la morphose" type="range" min="2" max="20" value={period} onChange={e=>changePedalSpeed(Number(e.target.value))}/></label></div>}
 {view==='library'&&<><div className="collection-intro"><span>LA COLLECTION</span><h3>Mes O•°</h3><p>Un seul piano. Huit perspectives acoustiques.</p></div><div className="morph-presets atelier-editions">{MORPHS.map((m,i)=>stageIds.includes(i)&&<button key={m.id} aria-pressed={!custom&&i===index} className={!custom&&i===index?"selected":""} disabled={busy} onClick={e=>{if(chooseBase(i)){navigate('play');}}} style={{"--swatch":ATELIER[i].color} as React.CSSProperties}><span className="living-orb" style={{"--orb":ATELIER[i].color} as React.CSSProperties}/><span className="edition-number">O•° {stageIds.indexOf(i)+1}</span><strong>{m.name}</strong><small>{m.description}</small></button>)}</div>
 {studies.length>0&&<div className="morph-presets atelier-editions">{studies.map((s,i)=><div key={s.id}><button disabled={busy} aria-pressed={savedPosition===i} onClick={()=>recallStudy(s)}><span className="living-orb" style={{'--orb':ATELIER[Math.max(0,MORPHS.findIndex(m=>m.id===s.morph.id))].color} as React.CSSProperties}/><span className="edition-number">O•° {stageIds.length+i+1} · Personnel</span><strong>{s.name}</strong></button><button disabled={busy} aria-label={'Supprimer '+s.name} onClick={()=>confirm('Supprimer '+s.name+' ?')&&setStudies(prev=>prev.filter(x=>x.id!==s.id))}>×</button></div>)}</div>}
</>}
 {view==='lab'&&<section className="atelier-details tone acoustic-lab transnumeriste">
 <header className="acoustic-lab-head"><h3>Façonner l’âme de mon piano</h3><p>Un seul instrument. Cinq dimensions sensibles.</p></header>
 <label className="acoustic-perspective">Signature O•°<select aria-label="Signature acoustique" disabled={busy} value={index<8?index:0} onChange={e=>chooseBase(Number(e.target.value))}>{ACOUSTIC_PRESETS.map((m,i)=><option key={m.id} value={i}>{m.name}</option>)}</select></label>
 {[
  {title:'Matière',controls:[{name:'Feutre',value:1-profile.brightness/127,change:(v:number)=>({brightness:Math.round(127*(1-v))})},{name:'Corps & résonances',value:profile.presence??.5,change:(v:number)=>({presence:v})}]},
  {title:'Geste',controls:[{name:'Intimité mécanique',value:profile.mechanics??.5,change:(v:number)=>({mechanics:v})}]},
  {title:'Présence',controls:[{name:'Largeur micros',value:Math.abs(profile.pan??.65),change:(v:number)=>({pan:v})},{name:'Distance micros',value:profile.micDistance??.3,change:(v:number)=>({micDistance:v})}]},
  {title:'Espace',controls:[{name:'Réverbération naturelle',value:profile.reverb/127,change:(v:number)=>({reverb:Math.round(v*127)})}]}
 ].map(group=><section className="acoustic-family" key={group.title}><h3>{group.title}</h3>
 {group.title==='Espace'&&<div className="sky-choice room-choices">{ROOM_KINDS.map(kind=><button key={kind} aria-pressed={roomKind(profile)===kind} disabled={busy} onClick={()=>applyTone({...variant,roomKind:kind})}>{ROOMS[kind].label}</button>)}</div>}
 <div className="tone-grid">{group.controls.map(d=><label className="tone-dial" key={d.name}><span>{d.name}</span><output>{Math.round(d.value*100)} %</output><input type="range" min={0} max={1} step={.01} aria-label={d.name} value={d.value} disabled={busy} onChange={e=>applyTone({...variant,...d.change(Number(e.target.value))})}/></label>)}</div></section>)}
 <section className="acoustic-family"><h3>Milieu</h3><div className="sky-choice">{ENVIRONMENTS.filter(e=>e.id!==4).map(e=><button key={e.id} disabled={busy||readingSound} aria-pressed={air===e.id} onClick={()=>selectEnvironment(e.id)}>{e.label}</button>)}</div>
 {air>0&&<label className="tone-dial"><span>Niveau du paysage</span><output>{Math.round(airLevel*100)} %</output><input aria-label="Niveau du paysage" type="range" min={0} max={1} step=".01" value={airLevel} disabled={busy} onChange={e=>setAirLevel(+e.target.value)}/></label>}
 <details open={air===4}><summary>Paysages personnels{air===4?' · actif':''}</summary>
 <input hidden ref={filePicker} type="file" accept=".wav,.mp3,audio/wav,audio/mpeg" onChange={e=>{
   const f=e.target.files?.[0];e.target.value='';if(f)void selectSound('',f);
 }}/>
 <button disabled={busy||readingSound} onClick={()=>filePicker.current?.click()}>＋ Importer un paysage WAV ou MP3</button>
 {sounds.map(x=><div key={x.id} className="study-row">
  <button style={{overflowWrap:'anywhere'}} disabled={readingSound||busy} aria-pressed={air===4&&x.id===soundId} onClick={()=>void selectSound(x.id)}>{x.name}</button>
  <button disabled={readingSound||recording||busy} aria-label={'Supprimer '+x.name} onClick={async()=>{if(!confirm('Retirer ce son du navigateur ?'))return;try{await removeSound(x);setSounds(old=>old.filter(y=>y.id!==x.id));if(soundId===x.id){setAir(0);setSoundId('');silence();}}catch{setAudioError('Suppression impossible.')}}}>×</button>
 </div>)}
 {readingSound&&<p role="status">Préparation du paysage…</p>}{audioError&&<p role="alert">{audioError}</p>}
 </details></section>
 <div className="atelier-details"><h3>Conserver mon O•°</h3><div className="study-save"><input aria-label="Nom de ma version" maxLength={40} placeholder="Nom de mon O•°" value={studyName} onChange={e=>setStudyName(e.target.value)}/><button className="primary" disabled={busy} onClick={saveStudy}>Enregistrer</button></div>
 <div className="pins"><button disabled={busy} onClick={()=>void share()}>Partager</button><button disabled={busy} onClick={resetTone}>{undoTone?'Annuler la réinitialisation':'Réinitialiser la matière'}</button></div>
 <button disabled={busy} onClick={()=>navigate('library')}>Mes O•° · {studies.length} personnels</button></div>
 <details className="atelier-details"><summary>Sources acoustiques</summary><p>Mécanique : Salamander Grand Piano v3, Alexander Holm (Yamaha C5), SFZ kinwie, accordage Markus Fiedler. Filtrage, conversion mono PCM et découpage. Transitoires des appuis dérivés des bruits de relâchement. Résonances : FreePats Kawai upright, CC0. Pièces et paysages intégrés : synthèse locale.</p><a href="https://github.com/sfzinstruments/SalamanderGrandPiano" target="_blank" rel="noreferrer">Source Salamander · CC BY 3.0</a></details>
 <div className="lab-actions"><button className="primary" disabled={busy} onClick={()=>navigate('play')}>Jouer mon piano</button></div>
 {notice&&<p role="status">{notice}</p>}</section>}
 {(view==="edition")&&<WorkPanel key="work" goPlay={()=>navigate("play")} selected={selected} choose={id=>{select(id);invalidateMaster();setWorkMessage("");}} work={work} change={changeWork} undo={undo} canUndo={history.length>0} ready={ready} busy={busy} recording={recording} play={run} stop={cancelTransport} position={position} message={workMessage} hasMaster={masterReady} masterInfo={masterInfo} restoring={restoring} studio={masterReady&&master.current&&<Studio analysis={master.current.pcm?.analysis} mix={selectMix} hasAir={master.current.work.clips[0].settings.some(x=>!!x.morph.air)} separate={!!master.current.piano} key={master.current.work.clips[0].id+String(master.current.raw.pianoOnly)} raw={master.current.raw} busy={busy} ready={processedReady} render={prepareMaster} hear={()=>void listenMaster(false)} hearRaw={()=>void listenMaster(true)} stems={master.current.raw.registers??[]} hasResonances={!!master.current.resonances} hasMechanics={!!master.current.mechanics} exportStem={key=>void exportStem(key)} save={(f,original)=>void (f==='MP3'?exportMP3(original):f==='Vidéo'?exportVideo(original):exportMaster(original))}/>}/>}
 </div>{tabs.some(v=>v===view)&&nav}</dialog>
 </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);

