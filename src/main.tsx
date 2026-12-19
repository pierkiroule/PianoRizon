import {Vivarium} from './Vivarium'
import {VIVARIUM,selection,prepareBank} from './bank'
import {Touch} from './scene';
import * as Synth from './synth';
import {localControlMessage} from './usbPiano';
import {stereoCheck} from './stereoCheck';
import {balanceKey,measuredTrim,rms} from './equilibre';
import {discoverInputs} from './edition';
import {reliefInputs} from './usbPiano';
import {MAX_AIR,airVolume} from './airLevel.ts';
import {Relief} from './Relief';
import {Playlist} from './Playlist';
import {captureLoop} from './loopCapture';
import {nextTurn,startFileLoop} from './air';
import {Looper,Session,type LoopHandle} from './Looper';
import {readAccount} from './account';
import {Crown,Recorder,Trace} from './Console';
import {Cosmos} from './Cosmos';
import {grains} from './grain';
import {ResoBar,type Listener} from './ResoBar';
import {balanceCapture} from './quality';
import {Chopper} from './Chopper';
import {bufferFor} from './sounds';
import {padContext,tuneAtmosphere} from './air';
import {listSounds,removeSound,type Sound} from './sounds';
import {panel,layouts,toggle,tools,type Tool} from './panel';
import {isolatedCapture,pickSound,prepareFiles,endLoop,airNote,airPedal,airRelease,configureAir,unlock,silence,pianoMix,usesAir,skies,hints} from './air';
import {gestures,controls,adjust} from './lutherie';
import {Studio} from './StudioPanel';
import {archive,audition,type Listen} from './studio';
import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Sunset,ATELIER,calm,orizonColor,type Pulse} from './sunset';
import {Take,emptyWork,cleanWork,workDuration,sequence,LIMIT_MS,type Work,type Clip,type Event} from './score';
import {playEvents,delay} from './transport';
import {captureEdition,wav24,download,type PCM} from './edition';
import {renderFilm} from './film';
import {previewPCM,renderMaster,MASTER_PRESETS,type MasterSettings} from './mastering';
import {WorkPanel} from './WorkPanel';
import {presetFragment,readPreset,normalizeStudy,type Study} from './collection';
import {ALL as MORPHS,stageOrder,variants,loadTone,normalizeMorph,type Morph} from './morph';
import {PianoMidi} from './midi';
import {choosePianoPorts,decodePianoMessage,pressPedal,releasePedal,stepPedal,PEDAL_LEG_SECONDS,type PedalGesture,type UsbPorts} from './usbPiano';
import {NativeMorph} from './nativeMorph';
import './style.css';
import './orizon.css';
import './console.css';
const STORAGE='pianorizon-morph-v2';
function load(){let raw:Record<string,unknown>={};try{raw=JSON.parse(localStorage.getItem(STORAGE)||'{}')||{};}catch{}return Object.fromEntries(MORPHS.map(m=>[m.id,loadTone(m,raw[m.id])]));}
const initialPreset=readPreset(location.hash);
function loadStudies():Study[]{try{const a=JSON.parse(localStorage.getItem('morphopiano-studies-v1')||'[]');return Array.isArray(a)?a.map(normalizeStudy).filter((x):x is Study=>x!==null).slice(0,40):[];}catch{return [];}}
function loadWork():Work{try{return cleanWork(JSON.parse(localStorage.getItem('morphopiano-work-v1')||'null'))??emptyWork();}catch{return emptyWork();}}
type View='play'|'lab'|'edition'|'library'|'usb'|'layout'|'sky'|'pedal'|'loop';
const titles={loop:'Looper•°',play:'Piano',lab:'Labo',library:'Horizons',edition:'Studio',usb:'Matériel et connexion',layout:'Personnaliser',sky:'Ambiance',pedal:'Pédale centrale'};
function readLocal(key:string){try{return JSON.parse(localStorage.getItem('po-'+key)??'null')}catch{return null}}
const last=readLocal('instrument');
function App(){
 const started=useRef(0),bars=useRef<number[]>([]),sleepTimer=useRef(0);
 const [awakePanel,wakePanel]=useState(true),[expanded,expand]=useState(false);
 function wake(){wakePanel(true);clearTimeout(sleepTimer.current);sleepTimer.current=window.setTimeout(()=>wakePanel(false),4500)}
 useEffect(()=>{wake();return()=>clearTimeout(sleepTimer.current)},[]);
 const [layout,setLayout]=useState(()=>panel(readLocal('layout')));
 const [saved,setSaved]=useState<{name:string;layout:ReturnType<typeof panel>}[]>(()=>{const r=readLocal('panels');return Array.isArray(r)?r.filter(x=>typeof x?.name==='string'):[]});
 const [panelName,setPanelName]=useState('');
 useEffect(()=>{try{localStorage.setItem('po-panels',JSON.stringify(saved))}catch{setNotice('Espace de stockage insuffisant.')}},[saved]);
 const [awake,setAwake]=useState(false);
 const [chem,setChem]=useState(false);
 const [labStep,setLabStep]=useState(0);
 const dialog=useRef<HTMLDialogElement>(null);
 const [index,setIndex]=useState(()=>Math.max(0,MORPHS.findIndex(m=>m.id===(initialPreset?.morph.id??last?.id)))),[profiles,setProfiles]=useState(()=>({...load(),...(initialPreset?{[initialPreset.morph.id]:initialPreset.morph}:{})})),[mix,setMix]=useState(initialPreset?.mix??(Number.isFinite(last?.mix)?Math.min(1,Math.max(0,last.mix)):.65)),[ready,setReady]=useState(false),[loading,setLoading]=useState(false),[message,setMessage]=useState(''),[ports,setPorts]=useState<UsbPorts>({inputs:[],outputs:[]}),[input,setInput]=useState(''),[output,setOutput]=useState(''),[connectedName,setConnectedName]=useState(''),[midiSeen,setMidiSeen]=useState(false),[manualPorts,setManualPorts]=useState(false),[oscillate,setOscillate]=useState(false),[period,setPeriod]=useState(last?.period>=2&&last.period<=20?Number(last.period):PEDAL_LEG_SECONDS);
 const [custom,setCustom]=useState<Morph|null>(()=>!initialPreset&&last?.custom?normalizeMorph(MORPHS[index],last.custom):null);
 const [immersive,setImmersive]=useState(false),[studies,setStudies]=useState(loadStudies),[studyName,setStudyName]=useState(''),[notice,setNotice]=useState('');
 const [view,setView]=useState<View>('play'),[work,setWork]=useState(loadWork),[history,setHistory]=useState<Work[]>([]),[recording,setRecording]=useState(false),[busy,setBusy]=useState(false),[position,setPosition]=useState(0),[workMessage,setWorkMessage]=useState(''),[masterReady,setMasterReady]=useState(false),[encoding,setEncoding]=useState(false),[playArt,setPlayArt]=useState<{morph:Morph;mix:number;index:number}|null>(null),[replaceLabel,setReplaceLabel]=useState('');
 const [live,setLive]=useState(false),[restoring,restore]=useState(false);const [selected,select]=useState('');const [masterSettings,setMasterSettings]=useState<MasterSettings>({...MASTER_PRESETS.Naturel}),[processedReady,setProcessedReady]=useState(false),[auditioned,setAuditioned]=useState(false),[masterInfo,setMasterInfo]=useState<{title:string;rawPeak:number;peak?:number;rate:number;channels:number;seconds:number}|null>(null);
 const [responseId,setResponseId]=useState('');
 const answered=useRef('');
 function restartGuide(){answered.current='';setResponseId('');}
 const [reference,setReference]=useState<Morph|null>(null);
 const [undoTone,setUndoTone]=useState<Morph|null>(null);
 const world=Math.floor(index/12)*12;
 const worldName='Horizons';
 const stageIds=MORPHS.map((_,i)=>i);
 const savedPosition=custom?studies.findIndex(s=>s.name===custom.name&&s.morph.id===custom.id):-1;
 const stagePosition=savedPosition>=0?stageIds.length+savedPosition:stageIds.indexOf(index);
 const count=stageIds.length+studies.length;
 const selectHorizon=(n:number)=>{if(n<0||n>=count)return;if(n<stageIds.length)chooseBase(stageIds[n]);else recallStudy(studies[n-stageIds.length]);};
 const stepOrizon=(dir:number)=>selectHorizon((stagePosition+dir+count)%count);
 const [account,setAccount]=useState(readAccount);
 const [intro,setIntro]=useState(!initialPreset&&!account.direct);
 const [first,firstVisit]=useState(!readLocal('welcomed'));
 const [audioSlot,setAudioSlot]=useState<HTMLDivElement|null>(null);
 const [connectAll,requestAudio]=useState(false);
 const [audioLive,setAudioLive]=useState(false);
 const [audioPending,setAudioPending]=useState(false);
 const [midiFX,setMidiFX]=useState(()=>{try{return localStorage.getItem('po-midi-fx')!=='off'}catch{return true}});
 const [audioFX,setAudioFX]=useState(false);
 const [synth,setSynth]=useState(false),[patch,setPatch]=useState(-1),[synthError,setSynthError]=useState(''),[startingSynth,startSynth]=useState(false);
 const direct=useRef(false);
 async function toggleSynth(){
  const m=midi.current;
  if(!m||!ready||startingSynth||busy)return;
  startSynth(true);setSynthError('');
  try{
   if(!direct.current){await unlock();await Synth.prepare(padContext()!)}
   if(m!==midi.current||!native.current)return;
   if(held.current.size||sustainDown.current||pedalDown.current||transport.current)throw Error('Relâche les touches et les pédales avant de changer de mode.');
   const next=!direct.current;
   // Synth is additive: leave the current piano routing unchanged.
   native.current.panic();Synth.send('reset');direct.current=next;setSynth(next);
   if(next&&!state.current.mix)manual(.65)
  }catch(e){setSynthError(String(e))}
  finally{startSynth(false)}
 }
 function toggleMidi(){
  try{localStorage.setItem('po-midi-fx',midiFX?'off':'on')}catch{}
  if(!midiFX&&!state.current.mix)manual(.65);setMidiFX(v=>!v);
 }

 const touchLayer=useRef<Touch|null>(null),[presenceOn,setPresenceOn]=useState(true)
 const presenceRef=useRef(true);presenceRef.current=presenceOn
 function armTouch(){
  void unlock().then(()=>{
   const c=padContext()
   if(c&&touchLayer.current?.c!==c)touchLayer.current=new Touch(c,c.destination,{seat:'Confident',phones:false,touch:true})
  }).catch(()=>{})
 }
 function material(n:number,v:number,off=false){
  const c=padContext()
  if(c?.state==='running'&&presenceRef.current&&!dryRef.current&&!transport.current)touchLayer.current?.hit(n,v,c.currentTime,state.current.mix,off)
 }
 function connectPiano(){
  setView('play');armTouch();
  if(!native.current)void scan();
 }
 function closeIntro(){armTouch();setIntro(false);firstVisit(false);try{localStorage.setItem('po-welcomed','true')}catch{}}
 const [mode,modeSet]=useState(()=>[0,1,2].includes(readLocal('mode'))?readLocal('mode'):1);
 const [wear,setWear]=useState(last?.wear??.38),[reactivity,setReact]=useState(last?.reactivity??.55),[second,setSecond]=useState(last?.second??0);
 const [seed,setSeed]=useState(()=>last?.seed??Math.floor(Math.random()*4294967296));
 const variant=custom??profiles[MORPHS[index].id],comparing=reference===variant;
 const [air,setAir]=useState<number>(skies[last?.air]?Number(last.air):0),[airLevel,setAirLevel]=useState<number>(airVolume(last?.airLevel));
 const [habitat,setHabitat]=useState(()=>selection(last?.habitat))
 const [bankError,setBankError]=useState('')
 function wakeBank(){
  setBankError('')
  void unlock().then(()=>prepareBank(padContext()!)).then(()=>setAwake(true)).catch(()=>{setAwake(false);setBankError('Matières indisponibles · réessayer')})
 }
 useEffect(()=>{
  if(air!==VIVARIUM)return
  let active=true
  void prepareBank(new OfflineAudioContext(1,1,48000)).catch(()=>{if(active)setBankError('Matières indisponibles · réessayer')})
  return ()=>{active=false}
 },[air])
 const [sounds,setSounds]=useState<Sound[]>([]),[soundId,setSoundId]=useState<string>(last?.soundId??'');
 const [chopping,setChopping]=useState(false);
 const [autoAir,setAutoAir]=useState(()=>readLocal('autoAir')!==false);
 const [queued,setQueued]=useState('');
 const switchTimer=useRef(0),switchVersion=useRef(0);
 function cancelQueue(){switchVersion.current++;clearTimeout(switchTimer.current);setQueued('')}
 useEffect(()=>{if(busy||air!==4||chopping||view==='loop')cancelQueue()},[busy,air,chopping,view]);
 useEffect(()=>()=>clearTimeout(switchTimer.current),[]);
 async function queueSound(id:string){
  cancelQueue();const version=switchVersion.current;
  if(!id||busy||readingSound)return;
  setQueued(id);setAudioError('');
  try{
   const item=await pickSound(id,undefined,soundId);
   if(version!==switchVersion.current)return;
   setAwake(true);
   const wait=nextTurn();
   const commit=()=>{if(version!==switchVersion.current||transport.current)return;
    setSoundId(item.id);setAir(4);setQueued('')};
   if(wait>.12)switchTimer.current=window.setTimeout(commit,(wait-.07)*1000);
   else commit();
  }catch(e){if(version===switchVersion.current){cancelQueue();setAudioError(String(e));setWorkMessage('Boucle indisponible. Ouvre Ambiance.');}}
 }
 const [readingSound,setReadingSound]=useState(false),[audioError,setAudioError]=useState('');
 const loop=useRef<LoopHandle>(null);
 const [session]=useState(()=>new Session());
 const clipBuffer=bufferFor(soundId),padAudio=padContext();
 const filePicker=useRef<HTMLInputElement>(null);
 useEffect(()=>{listSounds().then(setSounds).catch(()=>setAudioError('Stockage local indisponible.'))},[]);
 async function captureLandscape(){
   if(busy||readingSound||recording)return;
   let stream:MediaStream|undefined,context:AudioContext|undefined;
   setReadingSound(true);setAudioError('');
   try{
     stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
     const recorder=new MediaRecorder(stream),parts:Blob[]=[];
     const blob=await new Promise<Blob>((resolve,reject)=>{
       recorder.ondataavailable=e=>parts.push(e.data);
       recorder.onerror=()=>reject(Error('Capture interrompue.'));
       recorder.onstop=()=>resolve(new Blob(parts,{type:recorder.mimeType}));
       recorder.start();setAudioError('Capture du paysage · 10 secondes…');
       window.setTimeout(()=>{if(recorder.state!=='inactive')recorder.stop()},10000);
     });
     stream.getTracks().forEach(t=>t.stop());
     context=new AudioContext();
     const b=await context.decodeAudioData(await blob.arrayBuffer());
     const frames=b.length,channels=Math.min(2,b.numberOfChannels),bytes=new ArrayBuffer(44+frames*channels*2),d=new DataView(bytes);
     const tag=(at:number,v:string)=>{for(let i=0;i<v.length;i++)d.setUint8(at+i,v.charCodeAt(i))};
     tag(0,'RIFF');d.setUint32(4,bytes.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,channels,true);d.setUint32(24,b.sampleRate,true);d.setUint32(28,b.sampleRate*channels*2,true);d.setUint16(32,channels*2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,bytes.byteLength-44,true);
     const data=Array.from({length:channels},(_,i)=>b.getChannelData(i));
     for(let i=0;i<frames;i++)for(let j=0;j<channels;j++)d.setInt16(44+(i*channels+j)*2,Math.max(-1,Math.min(1,data[j][i]))*32767,true);
     setAutoAir(true);await selectSound('',new File([bytes],'Paysage '+Date.now()+'.wav',{type:'audio/wav'}));
   }catch(e){setAudioError((e as Error).message);}
   finally{stream?.getTracks().forEach(t=>t.stop());if(context)void context.close();setReadingSound(false);}
 }
 async function selectSound(id:string,file?:File){
   if(busy||readingSound)return false;
   cancelQueue();setReadingSound(true);setAudioError('');
   try{
     const item=await pickSound(id,file);
     setSounds(old=>[item,...old.filter(x=>x.id!==item.id)]);
     setSoundId(item.id);setAir(4);setAwake(true);return true;
   }catch(e){setAudioError((e as Error).message);return false;}
   finally{setReadingSound(false);}
 }
 const listener=useRef<Listener>(null);
 const [before,compare]=useState<Morph|null>(null);
 const memoryKey='po-reso-v1:'+JSON.stringify([variant.id,custom?.name,variant.voice,variant.voice2,variant.color]);
 
 const autoPatch=[0,1,2,3,4,9,6,7,8,9,10,11,0,2,4,3,5,6,1,11,9,8,7,10,5,7,11,3,9,1,2,4,10,8,6,0][index]??0;
 const profile=React.useMemo(()=>({...(comparing?MORPHS[index]:(before?.id===variant.id?before:variant)),resonance:synth?(patch<0?autoPatch:patch):undefined,midiOff:!midiFX,audioFX:audioLive&&audioFX,air,habitat:air===VIVARIUM?habitat:undefined,autoAir,wear,reactivity,second,seed,airLevel:air>=5&&mode&&before?.id===variant.id?Math.min(airLevel>1?MAX_AIR:1,airLevel*(1+((before.presence??.7)-(variant.presence??.7))*1.6)):airLevel,soundId:air===4?soundId:undefined}),[synth,patch,midiFX,audioLive,audioFX,mode,comparing,index,before,variant,air,habitat,autoAir,wear,reactivity,second,seed,airLevel,soundId]);
 const art=ATELIER[playArt?.index??index],visibleProfile=playArt?.morph??profile,displayName=playArt?playArt.morph.name:(variant.name),themeColor=orizonColor(visibleProfile,playArt?.index??index);
 const native=useRef<NativeMorph|null>(null),midi=useRef<PianoMidi|null>(null),stage=useRef<HTMLDivElement>(null),dance=useRef<Sunset|null>(null),pulse=useRef<Pulse>(calm()),take=useRef<Take|null>(null),takeTimer=useRef<number>(0),replaceId=useRef<string|null>(null),workRef=useRef(work),transport=useRef<AbortController|null>(null),playArtRef=useRef<{morph:Morph;mix:number;index:number}|null>(null),master=useRef<{piano?:PCM;raw:PCM;pcm:PCM|null;work:Work}|null>(null),sustainDown=useRef(false),pedalDown=useRef(false),generation=useRef(0),state=useRef({profile,mix,index,oscillate,period}),pedalGesture=useRef<PedalGesture|null>(null),gestureTick=useRef(0),held=useRef(new Set<number>());
 const armed=useRef(false);const connecting=useRef(false),autoConnect=useRef(true),midiSeenRef=useRef(false),disconnecting=useRef<Promise<void>>(Promise.resolve());
 const [demo,setDemo]=useState(false),[song,setSong]=useState('satie'),[playing,setPlaying]=useState(false),[waiting,waitDemo]=useState(false),[failure,failDemo]=useState(''),[original,dry]=useState(false);
 const player=useRef<Awaited<ReturnType<typeof import('./explorer').makePlayer>>|null>(null),ticket=useRef(0),imported=useRef<File|null>(null);
 const midiPicker=useRef<HTMLInputElement>(null);
 function exitDemo(){
  ticket.current++;player.current?.dispose();player.current=null;
  imported.current=null;setPlaying(false);setDemo(false);dry(false);waitDemo(false);
 }
 async function listen(source:string|File){
  const id=++ticket.current;
  waitDemo(true);failDemo('');setPlaying(false);dry(false);
  try{
   await unlock();
   if(id!==ticket.current)return;
   if(!player.current){
    const module=await import('./explorer');
    if(id!==ticket.current)return;
    const instance=await module.makePlayer(padContext()!,(n,v,reply=false)=>reply?dance.current?.response(n,v):signal(n,v));
    if(id!==ticket.current){instance.dispose();return}
    player.current=instance;
   }
   player.current.configure(state.current.profile,state.current.mix);
   await player.current.load(source);
   if(id!==ticket.current)return;
   if(typeof source!=='string')imported.current=source;
   setSong(typeof source==='string'?source:'local');setPlaying(true);
  }catch(e){if(id===ticket.current)failDemo(e instanceof Error?e.message:'Lecture impossible.')}
  finally{if(id===ticket.current)waitDemo(false)}
 }
 function explore(){
  stop();setMessage('');setSong('satie');setView('play');expand(false);setImmersive(false);closeIntro();setDemo(true);void listen('satie');
 }
 function pauseDemo(){player.current?.pause();setPlaying(false)}
 useEffect(()=>{if(demo)player.current?.configure(original?{...profile,air:0}:profile,original?0:mix)},[profile,mix,original,demo]);
 const dryRef=useRef(false);dryRef.current=original;
 useEffect(()=>{if(!presenceOn||original||!mix||busy||!ready)touchLayer.current?.reset()},[presenceOn,original,!!mix,busy,ready]);
 const viewRef=useRef(view);viewRef.current=view;state.current={profile,mix,index,oscillate,period};workRef.current=work;
 function applyTone(next:Morph){
   setUndoTone(null);
   if(custom)setCustom(next);
   else setProfiles(prev=>({...prev,[next.id]:next}));
 }
 useEffect(()=>{try{localStorage.setItem(STORAGE,JSON.stringify(profiles));}catch{}},[profiles]);
 function signal(n:number,v:number){const p=pulse.current;p.energy+=(1-p.energy)*(.12+.37*Math.pow(v/127,.8));p.pitch=p.pitch*.76+(n-21)/87*.24;p.density+=(1-p.density)*.14;dance.current?.note(n,v);}
 function noteOn(n:number,v:number){const now=performance.now();if(armed.current&&!transport.current&&!take.current){armed.current=false;beginTake(now);}if(take.current)bars.current=[...bars.current.slice(-23),v];take.current?.on(n,v,now);held.current.add(n);
 if(state.current.profile.id.startsWith('cosmos'))window.dispatchEvent(new CustomEvent('cosmos-key',{detail:{n,v}}));
 signal(n,v);try{native.current?.on(n,v,false);if(direct.current&&!transport.current)Synth.send('on',{n,v});material(n,v);airNote(n,v);}catch{setMessage('Effet sonore indisponible · MIDI conservé.');}}
 function noteOff(n:number){airRelease(n);material(n,0,true);take.current?.off(n,performance.now());held.current.delete(n);native.current?.off(n);if(direct.current&&!transport.current)Synth.send('off',{n});}
 function sustain(on:boolean){airPedal(on);touchLayer.current?.ear.pedal(on);sustainDown.current=on;take.current?.pedal(on,performance.now());native.current?.sustain(on);dance.current?.sustain(on);if(direct.current&&!transport.current)Synth.send('pedal',{on});}
 function resetNative(){touchLayer.current?.reset();direct.current=false;setSynth(false);Synth.send('reset');requestAudio(false);cancelQueue();loop.current?.stop();listener.current?.clear();silence();armed.current=false;setRecording(false);pedalGesture.current=null;if(take.current)finishTake();transport.current?.abort();pedalDown.current=false;sustainDown.current=false;held.current.clear();pulse.current=calm();dance.current?.resetNotes();native.current?.panic();native.current=null;midiSeenRef.current=false;setMidiSeen(false);setConnectedName('');setReady(false);setOscillate(false);}
 function stop(){exitDemo();autoConnect.current=false;generation.current++;resetNative();const m=midi.current;midi.current=null;if(m)disconnecting.current=m.dispose();setLoading(false);setPorts({inputs:[],outputs:[]});setInput('');setOutput('');setManualPorts(false);setMessage('Piano déconnecté.');}
 // Both the screen's continuous mode and the physical pedal use the same oscillator.
 function advancePedal(now:number){const g=pedalGesture.current;if(!g?.down)return g?.value??state.current.mix;const at=Math.max(now,gestureTick.current),elapsed=(at-gestureTick.current)/1000;gestureTick.current=at;const r=stepPedal(g,elapsed,state.current.period);g.phase=r.phase;g.value=r.value;return g.value;}
 function startPedal(){const now=performance.now();if(pedalGesture.current?.down)advancePedal(now);pedalGesture.current=pressPedal(state.current.mix,pedalGesture.current);gestureTick.current=now;}
 function freezePedal(){const g=pedalGesture.current;if(!g?.down)return;const value=advancePedal(performance.now());pedalGesture.current=releasePedal(g);state.current.mix=value;setMix(value);native.current?.configure(state.current.profile,value);take.current?.configure(state.current.profile,value,performance.now());}
 function toggleOsc(){if(pedalDown.current)return;if(state.current.oscillate){freezePedal();setOscillate(false);}else{startPedal();setOscillate(true);}}
 function changePedalSpeed(v:number){if(pedalGesture.current?.down)advancePedal(performance.now());setPeriod(v);state.current.period=v;}
 function manual(v:number){pedalGesture.current=null;setOscillate(false);setMix(v);}
 useEffect(()=>{const el=stage.current;if(!el)return;let d:Sunset|null=null;try{d=new Sunset(el);d.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{setMessage('Animation indisponible : le piano reste jouable.');}dance.current=d;const resize=()=>d?.resize(el.clientWidth||1,el.clientHeight||1),ro=new ResizeObserver(resize);ro.observe(el);resize();let raf=0,last=performance.now();
 const frame=(now:number)=>{const dt=Math.min(.1,(now-last)/1000);last=now;const s=state.current;const playback=playArtRef.current;let x=dryRef.current?0:playback?.mix??s.mix;if(pedalGesture.current?.down&&!transport.current){x=advancePedal(now);if(Math.abs(x-s.mix)>.001)setMix(x);}

 const p=pulse.current;p.energy*=Math.exp(-dt*1.25);p.density*=Math.exp(-dt*.75);
 const level=p.energy;
 d?.draw(now/1000,p,x,playback?.index??s.index,level,held.current.size,playback?.morph??s.profile);raf=requestAnimationFrame(frame);};raf=requestAnimationFrame(frame);
 return()=>{cancelAnimationFrame(raf);ro.disconnect();d?.dispose();dance.current=null;};},[]);
 useEffect(()=>{try{localStorage.setItem('morphopiano-studies-v1',JSON.stringify(studies));}catch{}},[studies]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setImmersive(false);};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
 useEffect(()=>{if(busy||chopping||view==='loop')return;
   if(ready||air===VIVARIUM&&awake&&view==='play')configureAir(original?{...profile,air:0}:profile);
   else if(!document.hidden&&awake&&profile.air===4&&view==='play'&&!original){
    configureAir(profile);startFileLoop();
   }else if(!ready&&!profile.air)silence();},[profile,busy,ready,awake,chopping,view,original]);
 useEffect(()=>{if(transport.current)return;Synth.configure(profile.resonance,mix);native.current?.configure(profile,mix);take.current?.configure(profile,mix,performance.now());},[profile,mix,ready,busy]);
 useEffect(()=>{const hide=()=>{if(document.hidden){if(player.current)pauseDemo();else stop();}};document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',stop);return()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',stop);stop();};},[]);
 const [tuningOpen,setTuningOpen]=useState(false);
 const [tuning,setTuning]=useState(()=>{try{const n=Number(localStorage.getItem('po-tuning'));return n>=415&&n<=466?n:440}catch{return 440}});
 const [detectedLa,setDetectedLa]=useState<number|null>(null);
 useEffect(()=>{Synth.tune(tuning);tuneAtmosphere(tuning);try{localStorage.setItem('po-tuning',String(tuning))}catch{}},[tuning]);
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
 async function calibrate(stereo=false,all=false){
  const engine=native.current,m=profile;
  if(!engine||busy||transport.current||recording||held.current.size||sustainDown.current){
   reportBalance('Relâche les touches et les pédales avant la mesure.');return;
  }
  const key=trimKey(m,connectedName),ctrl=new AbortController(),signal=ctrl.signal;
  let trim=savedTrim(m,connectedName);
  calibrating.current=true;transport.current=ctrl;setBusy(true);
  reportBalance('Préparation… Laisse le clavier libre.');
  try{
   let preferred='';try{preferred=localStorage.getItem('po-usb-input')||''}catch{}
   const {selected}=reliefInputs(await discoverInputs(true),preferred);
   if(!selected)throw Error('Entrée du piano introuvable. Vérifie le câble USB.');
   signal.throwIfAborted();
   if(stereo){
    reportBalance('Deux notes vont sonner, à gauche puis à droite.');
    const port=midi.current!;
    await isolatedCapture(async()=>{
     engine.panic();engine.setCaptureLevel(.6);engine.configure({...m,midiOff:false},0);
     const probe=(pan:number)=>captureEdition(selected.deviceId,async()=>{
      signal.throwIfAborted();
      port.send([177,10,pan]);await delay(80,signal);
      engine.on(64,68);await delay(520,signal);engine.off(64);
     },480,true,true);
     try{
      const a=await probe(0);await delay(360,signal);const b=await probe(127);
      reportBalance(stereoCheck(a.channels,b.channels));
     }finally{port.send([177,10,64])}
    });
    return;
   }
   const measure=async(x:number,tone:Morph)=>{
    reportBalance((all?'Calibration · ':'')+tone.name+(x?' · mesure':' · référence'));
    engine.panic();engine.setBalance(tone,1);engine.setCaptureLevel(.62);engine.configure({...tone,midiOff:false},x);
    await delay(350,signal);
    return captureEdition(selected.deviceId,async()=>{
     for(const [note,velocity] of [[48,48],[60,68],[67,85],[72,56]]){
      signal.throwIfAborted();engine.on(note,velocity);await delay(400,signal);engine.off(note);await delay(150,signal);
     }
    },signal,650,true);
   };
   const result=await isolatedCapture(async()=>{
    const tones=all?MORPHS:[m];
    const a=await measure(0,m);
    let count=0;
    for(const tone of tones){
     const previous=savedTrim(tone,connectedName);
     let compensation=previous;
     try{
      const b=await measure(1,tone);
      signal.throwIfAborted();
      compensation=measuredTrim(rms(a.channels),rms(b.channels),Math.max(a.peak,b.peak));
      localStorage.setItem(trimKey(tone,connectedName),String(compensation));
      count++;
      if(trimKey(tone,connectedName)===key)trim=compensation;
     }finally{engine.setBalance(tone,compensation)}
    }
    return count;
   });
   reportBalance(result+' Horizon(s) calibré(s) pour '+connectedName+'.');
  }catch(e){reportBalance(signal.aborted?'Mesure annulée.':(e as Error).message)}
  finally{
   engine.setCaptureLevel(1);engine.setBalance(m,trim);
   if(engine===native.current){engine.panic();engine.configure(state.current.profile,state.current.mix)}
   if(transport.current===ctrl)transport.current=null;
   calibrating.current=false;setBusy(false);
  }
 }
 async function connectionJingle(engine:NativeMorph,name:string,laOnly=false){
  if(transport.current||engine!==native.current)return;
  const ctrl=new AbortController(),signal=ctrl.signal;
  transport.current=ctrl;setBusy(true);calibrating.current=true;
  const tone=state.current.profile;
  const phrase=async()=>{engine.panic();engine.setCaptureLevel(.62);engine.configure({...tone,midiOff:false},0);
   for(const note of (laOnly?[69]:[60,67,72,76,69])){signal.throwIfAborted();engine.on(note,58);await delay(note===69?1100:210,signal);engine.off(note);await delay(70,signal)}
  };
  try{
   reportBalance('Signature PianoRizon · vérification…');
   let selected;
   try{let preferred='';try{preferred=localStorage.getItem('po-usb-input')||''}catch{};selected=reliefInputs(await discoverInputs(false),preferred).selected}catch{}
   signal.throwIfAborted();
   if(selected){
    const pcm=await isolatedCapture(()=>captureEdition(selected.deviceId,phrase,signal,650,true));
    const tail={...pcm,channels:pcm.channels.map(ch=>ch.subarray(Math.max(0,ch.length-Math.floor(pcm.rate*1.65))))};const hz=detectLa(tail);setDetectedLa(hz);if(hz!==null)setTuning(hz);if(laOnly){reportBalance(hz===null?'La non mesurable.':('La détecté : '+hz+' Hz'));return}
    if(pcm.peak>.001){const measured=Math.max(.35,Math.min(.72,.62*.65/pcm.peak));try{const old=Number(localStorage.getItem('po-capture-level:'+name));const level=old>=.35&&old<=.72?Math.min(measured,old*.8+measured*.2):measured;localStorage.setItem('po-capture-level:'+name,String(level))}catch{};reportBalance('Signature jouée · Studio calibré'+(hz===null?' · La non mesurable.':' · La '+hz+' Hz.'));setMessage('MIDI connecté · retour audio mesuré.')}
    else{reportBalance('Signature jouée · retour audio silencieux.');setMessage('MIDI connecté · audio à vérifier.')}
   }else{await phrase();reportBalance('Signature jouée · USB Audio non détecté.');setMessage('MIDI connecté · audio non vérifié.')}
  }catch(e){if(!signal.aborted){reportBalance('Vérification audio indisponible.');setMessage('MIDI connecté · calibration à relancer.')}}finally{
   engine.panic();engine.setCaptureLevel(1);if(engine===native.current)engine.configure(state.current.profile,state.current.mix);
   if(transport.current===ctrl)transport.current=null;calibrating.current=false;setBusy(false);
  }
 }
 function handleMidi(d:Uint8Array){if(transport.current)return;const e=decodePianoMessage(d);if(!e)return;
  if(viewRef.current==='loop'&&loop.current?.midi(e))return;
  if(viewRef.current==='lab')window.dispatchEvent(new CustomEvent('po-lab-midi',{detail:e}));
  if(e.kind==='on'){if(!midiSeenRef.current){midiSeenRef.current=true;setMidiSeen(true);}noteOn(e.note,e.velocity);listener.current?.on(e.note,e.velocity);}
  else if(e.kind==='off'){noteOff(e.note);listener.current?.off(e.note);}
  else if(e.kind==='sustain'){sustain(e.down);listener.current?.pedal(e.down);}
  else if(e.kind==='middle'){if(e.down&&!pedalDown.current){pedalDown.current=true;startPedal();setOscillate(false);}else if(!e.down&&pedalDown.current){pedalDown.current=false;freezePedal();}}

 }
 async function bind(m:PianoMidi,inId:string,outId:string){if(connecting.current||transport.current||m!==midi.current)return;connecting.current=true;setLoading(true);const g=generation.current;try{
  await m.bind(inId,outId,3);if(g!==generation.current||m!==midi.current)return;
  
  restartGuide();
  const n=new NativeMorph(m,(n,v)=>{
    dance.current?.response(n,v);
    const log=captureGrains.current;
    if(log&&playArtRef.current?.morph.id.startsWith('cosmos')&&log.items.length<20000)log.items.push({time:(performance.now()-log.start)/1000+.2,n});
    if(state.current.profile.id.startsWith('cosmos'))window.dispatchEvent(new CustomEvent('cosmos-grain',{detail:{n,v}}));
    const id=state.current.profile.id;
    if(!transport.current&&viewRef.current==='play'&&answered.current!==id){
      answered.current=id;
      setResponseId(id);
    }
  });for(const tone of MORPHS)n.setBalance(tone,savedTrim(tone,m.output?.name??"Yamaha"));native.current=n;n.configure(state.current.profile,state.current.mix);setConnectedName(m.output?.name??'Yamaha');setReady(true);setManualPorts(false);setMessage('');midiSeenRef.current=false;setMidiSeen(false);void connectionJingle(n,m.output?.name??'Yamaha');
 }catch(e){if(g===generation.current){resetNative();setMessage(String(e));setManualPorts(true);}}finally{connecting.current=false;if(g===generation.current)setLoading(false);}
 }
 function refreshPorts(m:PianoMidi,p:UsbPorts){if(m!==midi.current)return;setPorts(p);if(native.current||connecting.current)return;
  const selected=choosePianoPorts(p);setInput(old=>p.inputs.some(x=>x.id===old)?old:selected?.input??'');setOutput(old=>p.outputs.some(x=>x.id===old)?old:selected?.output??'');
  if(selected&&autoConnect.current&&!transport.current){setInput(selected.input);setOutput(selected.output);void bind(m,selected.input,selected.output);}
  else if(p.inputs.length&&p.outputs.length){setManualPorts(true);setMessage('Choisis les deux ports de ton Yamaha.');}
  else setMessage('En attente du piano. Branche le câble USB TO HOST.');
 }
 async function scan(){if(connecting.current||transport.current||native.current)return;autoConnect.current=true;const g=generation.current;setLoading(true);setMessage('Recherche du Yamaha…');try{
  await disconnecting.current;if(g!==generation.current)return;
  if(!midi.current){const m=new PianoMidi({message:handleMidi,status:s=>setMessage(s),lost:()=>{resetNative();setMessage('Piano débranché. Rebranche-le pour reprendre.');},portsChanged:p=>refreshPorts(m,p)});midi.current=m;}
  const m=midi.current;const ports=await m.scan();if(g!==generation.current||m!==midi.current)return;refreshPorts(m,ports);
 }catch(e){if(g===generation.current)setMessage(String(e));}finally{if(g===generation.current&&!connecting.current)setLoading(false);}
 }

 function invalidateMaster(){master.current=null;setMasterReady(false);setProcessedReady(false);setAuditioned(false);setMasterInfo(null);}
 const currentClip=work.clips.find(c=>c.id===selected)??work.clips.at(-1);
 function install(raw:PCM,clip:Clip){
  master.current={piano:raw.pianoOnly?raw:undefined,raw,pcm:null,work:{...workRef.current,title:clip.name,clips:[clip]}};
  setMasterReady(true);setProcessedReady(false);setMasterInfo({title:clip.name,rawPeak:raw.peak,rate:raw.rate,channels:raw.channels.length,seconds:raw.frames/raw.rate});
 }
 useEffect(()=>{let valid=true;
  if(view!=='edition'||!currentClip||master.current?.work.clips[0].id===currentClip.id){restore(false);return;}
  restore(true);archive(currentClip.id).then(raw=>{if(valid&&raw)install(raw,currentClip);}).catch(()=>{if(valid)setWorkMessage('Stockage audio local indisponible.');}).finally(()=>{if(valid)restore(false);});
  return()=>{valid=false;};
 },[view,currentClip,work]);
 async function liveListen(params:{current:Listen}){
  if(transport.current||!master.current)return;
  const controller=new AbortController();transport.current=controller;panicSound();setLive(true);setBusy(true);setPosition(0);
  try{await audition(master.current.raw,params,controller.signal,setPosition);}
  catch(e){if(!controller.signal.aborted)setWorkMessage(String(e));}
  finally{setLive(false);setBusy(false);transport.current=null;setPosition(0);}
 }
 function changeWork(next:Work){const old=workRef.current;const normalized=cleanWork(next);if(!normalized)return;setHistory(h=>[...h,old].slice(-30));workRef.current=normalized;setWork(normalized);invalidateMaster();}
 function undo(){if(!history.length)return;const previous=history[history.length-1];setHistory(h=>h.slice(0,-1));workRef.current=previous;setWork(previous);invalidateMaster();}
 useEffect(()=>{try{localStorage.setItem('morphopiano-work-v1',JSON.stringify(work));}catch{setWorkMessage('Stockage local saturé : sauvegarde le fichier .morpho.json.');}},[work]);
 function finishTake(){armed.current=false;setRecording(false);const t=take.current;if(!t)return;take.current=null;window.clearTimeout(takeTimer.current);setRecording(false);const current=workRef.current,id=replaceId.current,old=current.clips.find(c=>c.id===id);replaceId.current=null;setReplaceLabel('');const c=t.finish(performance.now(),'Impro '+new Date().toLocaleString('fr-FR'));if(!c){setWorkMessage('Aucune note enregistrée.');return;}const clips=old?current.clips.map(x=>x.id===old.id?{...c,id:old.id}:x):[...current.clips,c];changeWork({...current,clips});select(old?.id??c.id);setWorkMessage('Prise MIDI enregistrée.');}
 function beginTake(now:number){if(take.current||transport.current)return;const w=workRef.current,old=w.clips.find(c=>c.id===replaceId.current),room=Math.min(180000,LIMIT_MS-workDuration(w)+(old?.duration??0));if(room<1000||(!old&&w.clips.length>=60)){armed.current=false;setRecording(false);setWorkMessage('Mémoire pleine. Libère une prise dans Studio.');return;}started.current=now;bars.current=[];take.current=new Take(state.current.profile,state.current.mix,now,room);if(sustainDown.current)take.current.pedal(true,now);setRecording(true);setWorkMessage('Enregistrement en cours…');takeTimer.current=window.setTimeout(finishTake,room);}
 function discardTake(){armed.current=false;take.current=null;window.clearTimeout(takeTimer.current);setRecording(false);replaceId.current=null;setReplaceLabel('');setWorkMessage('Trace effacée. Tu peux reprendre le jeu.');}
 function record(){if(recording){const saved=!!take.current;finishTake();if(saved){setImmersive(false);setView('edition')}else setWorkMessage('');}else{started.current=0;bars.current=[];armed.current=true;setRecording(true);setWorkMessage('En attente de la première note…');}}
 async function openLoop(){
  if(busy||recording||readingSound)return;
  setAudioError('');
  if(held.current.size||sustainDown.current||pedalDown.current){setAudioError('Relâche les touches et les pédales avant d’ouvrir le looper.');return}
  try{
   await unlock();
   if(viewRef.current!=='sky')return;
   if(held.current.size||sustainDown.current||pedalDown.current){setAudioError('Relâche le clavier et réessaie.');return}
   if(demo){pauseDemo();dry(false)}
   session.drums=!ready;
   silence();freezePedal();setOscillate(false);pedalGesture.current=null;setAwake(true);navigate('loop');
  }catch{setAudioError('Sortie audio indisponible.')}
 }
 function navigate(next:View){if(demo&&next==="usb")stop();if(busy||readingSound)return;setChopping(false);if(next==='edition'&&recording){if(held.current.size||sustainDown.current){setWorkMessage('Relâche les touches et la pédale pour quitter le jeu.');return;}finishTake();}setReference(null);setView(next);setImmersive(false);}
 function replace(id:string){replaceId.current=id;setReplaceLabel(workRef.current.clips.find(c=>c.id===id)?.name??'Clip');setView('play');setWorkMessage('Joue pour réenregistrer cette trace, puis conserve-la. L’ancienne version reste dans Annuler.');}
 function panicSound(){touchLayer.current?.reset();Synth.send('reset');silence();native.current?.panic();held.current.clear();sustainDown.current=false;dance.current?.resetNotes();pulse.current=calm();}
 function applyEvent(e:Event){if(e.kind==='setting'){const i=Math.max(0,MORPHS.findIndex(m=>m.id===e.morph.id));const v={morph:e.morph,mix:e.mix,index:i};playArtRef.current=v;setPlayArt(v);native.current?.configure(e.morph,e.mix);}else if(e.kind==='on')noteOn(e.n,e.v);else if(e.kind==='off')noteOff(e.n);else if(e.kind==='pedal')sustain(e.on);else if(e.kind==='boundary'){sustain(false);for(const n of held.current)noteOff(n);}}
 async function run(clips:Clip[],device?:string,allowMono=false){if(!clips.length||transport.current||take.current||!native.current)return;const controller=new AbortController();transport.current=controller;setBusy(true);setPosition(0);setOscillate(false);pedalDown.current=false;pedalGesture.current=null;panicSound();setWorkMessage(device?'Capture USB en préparation…':'Lecture MIDI…');try{
 let lastProgress=-150;const progress=(ms:number)=>{if(ms-lastProgress>=150){lastProgress=ms;setPosition(ms);}};const events=sequence(clips);if(!device&&events.some(e=>e.kind==="setting"&&(e.morph.air===4||e.morph.air===VIVARIUM)))await prepareFiles(events,soundId);
 if(!device&&Synth.used(events)){await unlock();await Synth.prepare(padContext()!)}
 const replay=()=>playEvents(events,e=>{
   if(!device&&e.kind==='boundary')endLoop();
   if(!device&&e.kind==='setting')configureAir(e.morph);
   if(!device)Synth.event(e);
   applyEvent(e);
 },controller.signal,progress);
 if(device){const snapshot={...workRef.current,title:clips.length===1?clips[0].name:workRef.current.title,clips:structuredClone(clips)};const raw=await isolatedCapture(async()=>{
   const engine=native.current!;
   try{
    let initial=.72;try{const saved=Number(localStorage.getItem('po-capture-level:'+connectedName));if(saved>=.35&&saved<=.72)initial=saved}catch{}
    for(const level of [initial,Math.min(.42,initial*.65)]){
     controller.signal.throwIfAborted();panicSound();engine.setCaptureLevel(level);
     lastProgress=-150;setPosition(0);
     setWorkMessage(level>.5?'Capture du piano · sortie audio suspendue':'Crête trop forte · deuxième lecture à niveau réduit');
     await delay(600,controller.signal);
     const items:{time:number;n:number}[]=[];
     const pcm=await captureEdition(device,async()=>{
      captureGrains.current={start:performance.now(),items};
      await replay();
     },controller.signal,3500,allowMono);
     captureGrains.current=null;
     if(items.length)pcm.particles=items;
     if(pcm.peak<.995){
      // Only reduce gain from real performances: quiet playing must never trigger gain inflation.
      if(pcm.peak>.78){const next=Math.max(.35,Math.min(level,level*.68/pcm.peak));try{localStorage.setItem('po-capture-level:'+connectedName,String(next))}catch{}}
      return pcm;
     }
     try{localStorage.setItem('po-capture-level:'+connectedName,String(Math.max(.35,level*.65)))}catch{}
    }
    throw Error('Niveau USB toujours trop élevé. Réduis le gain de l’entrée audio avant de réessayer.');
   }finally{captureGrains.current=null;engine.setCaptureLevel(1);panicSound();}
 });
 controller.signal.throwIfAborted();
 setWorkMessage('Entrée fermée · sauvegarde du piano…');
 balanceCapture(raw);
 controller.signal.throwIfAborted();invalidateMaster();install(raw,snapshot.clips[0]);
 {try{await archive(snapshot.clips[0].id,raw);setWorkMessage(raw.channels.length===1?'Piano mono · entrée USB fermée.':'Piano stéréo prêt · entrée USB fermée.');}catch{setWorkMessage('Stockage indisponible. Exporte ton original avant de quitter cette prise.');}}}
 else{if(usesAir(events))await unlock();await replay();await delay(3200,controller.signal);setWorkMessage('Lecture terminée.');}
 }catch(e){setWorkMessage((e as Error).name==='AbortError'?'Lecture interrompue.':String(e));}finally{panicSound();transport.current=null;playArtRef.current=null;setPlayArt(null);setBusy(false);setPosition(0);Synth.configure(state.current.profile.resonance,state.current.mix);native.current?.configure(state.current.profile,state.current.mix);}}
 async function selectMix(withAir:boolean){
  const m=master.current;
  if(!m?.piano||transport.current||busy||take.current)return;
  const controller=new AbortController();transport.current=controller;setBusy(true);
  setWorkMessage(withAir?'Ajout de l’ambiance hors ligne…':'Piano seul…');
  try{
   const next=await pianoMix(m.piano,sequence(m.work.clips),withAir);
   controller.signal.throwIfAborted();
   if(m!==master.current)return;
   m.raw=next;m.pcm=null;setProcessedReady(false);setAuditioned(false);
   setMasterInfo(i=>i?{...i,rawPeak:next.peak,peak:undefined}:null);
   setWorkMessage(withAir?'Piano et ambiance prêts.':'Piano seul · O•° conservés.');
  }catch(e){setWorkMessage(controller.signal.aborted?'Mix annulé.':'Mix inchangé. '+String(e))}
  finally{transport.current=null;setBusy(false)}
 }
 function cancelTransport(){transport.current?.abort();panicSound();}
 async function prepareMaster(masterSettings:MasterSettings){const m=master.current;if(!m||transport.current||take.current)return;const controller=new AbortController();transport.current=controller;setBusy(true);setProcessedReady(false);setAuditioned(false);m.pcm=null;setMasterInfo(i=>i?{...i,peak:undefined}:null);setWorkMessage('Mastering hors ligne…');try{const events=sequence(m.work.clips);
 const withFX=events.some(e=>e.kind==='setting'&&e.morph.audioFX);
 let source=m.raw;
 if(withFX){
  setWorkMessage('Rendu des effets audio…');
  const {renderFX}=await import('./renderFX');
  source=await renderFX(m.piano??m.raw,events,controller.signal);
  if(m.piano&&m.raw!==m.piano)source=await pianoMix(source,events,true);
 }
 if(Synth.used(events)){setWorkMessage('Rendu des résonances stéréo…');source=await Synth.render(source,events,controller.signal)}
 const pcm=await renderMaster(source,masterSettings,controller.signal,events);if(controller.signal.aborted)throw new DOMException('Interrompu','AbortError');m.pcm=pcm;setProcessedReady(true);setMasterInfo(i=>i?{...i,peak:pcm.peak,channels:pcm.channels.length}:null);setWorkMessage('Master prêt. Préécoute-le avant d’exporter.');}catch(e){setWorkMessage((e as Error).name==='AbortError'?'Mastering interrompu.':String(e));}finally{transport.current=null;setBusy(false);}}
 async function listenMaster(raw:boolean){const m=master.current,pcm=raw?m?.raw:m?.pcm;if(!pcm||transport.current||take.current)return;const controller=new AbortController();transport.current=controller;setBusy(true);setPosition(0);panicSound();setWorkMessage(raw?'Écoute de la capture brute…':'Préécoute du master final…');try{await previewPCM(pcm,controller.signal,setPosition,()=>{if(!raw)setAuditioned(true);});setWorkMessage('Écoute terminée.');}catch(e){setWorkMessage((e as Error).name==='AbortError'?'Écoute arrêtée.':String(e));}finally{transport.current=null;setBusy(false);setPosition(0);}}
 const fileTitle=(title:string)=>title.replace(/[^\p{L}\p{N}_ -]/gu,'').trim().slice(0,60)||'pianOrizon';
 async function exportMaster(original=false){const source=master.current;const m=source&&{pcm:original?source.raw:source.pcm,work:{...source.work,title:source.work.title+(source.piano?(source.raw===source.piano?' - piano seul':' - avec ambiance'):'')+(original?' original':' sublimé')}};if(!m?.pcm||transport.current)return;download(wav24(m.pcm),fileTitle(m.work.title)+'.wav');}
 async function exportMP3(original=false){const source=master.current;const m=source&&{pcm:original?source.raw:source.pcm,work:{...source.work,title:source.work.title+(source.piano?(source.raw===source.piano?' - piano seul':' - avec ambiance'):'')+(original?' original':' sublimé')}};if(!m?.pcm||transport.current)return;const controller=new AbortController();transport.current=controller;setBusy(true);setEncoding(true);setWorkMessage('Encodage MP3…');let worker:Worker|null=null;try{const blob=await new Promise<Blob>((resolve,reject)=>{if(controller.signal.aborted){reject(new DOMException('Interrompu','AbortError'));return;}worker=new Worker(import.meta.env.BASE_URL+'mp3.worker.js',{type:'module'});worker.onmessage=e=>{if(e.data.error)reject(Error(e.data.error));else if(e.data.blob)resolve(e.data.blob);else if(e.data.progress!==undefined)setWorkMessage('MP3 · '+Math.round(e.data.progress*100)+' %');};worker.onerror=()=>reject(Error('Encodeur MP3 indisponible.'));controller.signal.addEventListener('abort',()=>reject(new DOMException('Interrompu','AbortError')),{once:true});const channels=m.pcm!.channels.map(c=>c.slice());worker.postMessage({rate:m.pcm.rate,channels},channels.map(c=>c.buffer));});download(blob,fileTitle(m.work.title)+'.mp3');setWorkMessage('MP3 exporté.');}catch(e){setWorkMessage(String(e));}finally{(worker as Worker|null)?.terminate();transport.current=null;setBusy(false);setEncoding(false);}}
 async function exportVideo(original=false){const source=master.current;const m=source&&{pcm:original?source.raw:source.pcm,work:{...source.work,title:source.work.title+(source.piano?(source.raw===source.piano?' - piano seul':' - avec ambiance'):'')+(original?' original':' sublimé')}};if(!m?.pcm||transport.current)return;const controller=new AbortController();transport.current=controller;setBusy(true);setEncoding(true);setWorkMessage('Rendu vidéo…');try{const result=await renderFilm(m.pcm,m.work.clips,m.work.title,controller.signal,setPosition);download(result.blob,fileTitle(m.work.title)+'.'+result.ext);setWorkMessage(result.ext==='mp4'?'MP4 exporté.':'WebM exporté : MP4 non proposé par cet encodeur.');}catch(e){setWorkMessage(String(e));}finally{transport.current=null;setBusy(false);setEncoding(false);setPosition(0);}}
 function saveStudy(){if(studies.length>=40){setNotice('Collection pleine : libère un emplacement avant de conserver.');return;}const name=studyName.trim()||(custom?'Orizon '+String(studies.length+1).padStart(2,'0'):variant.name+' · '+String(studies.length+1).padStart(2,'0'));setStudies(prev=>[{id:crypto.randomUUID(),name:name.slice(0,40),morph:{...profile,name},mix},...prev].slice(0,40));setStudyName('');setNotice('Orizon ajouté à ta constellation.');}
 function chooseBase(i:number){if(busy)return;dry(false);
 if(i<12&&air>=5&&air!==VIVARIUM){silence();setAir(0)}
 if(i>=12&&air>0&&air<4){silence();setAir(0)}
 restartGuide();setReference(null);setUndoTone(null);setStudyName("");setCustom(null);setIndex(i);if(!state.current.mix)manual(.65);return true;}
 function recallStudy(study:Study){const i=MORPHS.findIndex(m=>m.id===study.morph.id);if(i<0||busy)return;
 const x=study.morph;
 if(x.air===4&&x.soundId){
  setAutoAir(x.autoAir??true);setAirLevel(x.airLevel??.48);void selectSound(x.soundId);
 }else if(x.air===VIVARIUM){
  cancelQueue();setAir(VIVARIUM);setHabitat(selection(x.habitat));setAirLevel(x.airLevel??.48);dry(false);wakeBank()
 }else if((x.air??0)>=5&&i>=12){
  setAir(x.air!);setAirLevel(x.airLevel??.24);setWear(x.wear??.38);setReact(x.reactivity??.55);setSecond(x.second??0);setSeed(x.seed??2147);
  void unlock().then(()=>setAwake(true)).catch(()=>setAwake(false));
 }else if(!x.air||air>=5||i>=12&&air<4){silence();setAir(0)}
 restartGuide();setReference(null);setUndoTone(null);setStudyName("");setCustom({...study.morph,name:study.name});setIndex(i);manual(study.mix);setNotice(study.name+' · restauré');navigate('play');}
 function preview(m:Morph){if(busy)return;restartGuide();setReference(null);setUndoTone(null);setStudyName("");setCustom(m);setIndex(Math.max(0,MORPHS.findIndex(x=>x.id===m.id)));manual(.75);setChem(true);setNotice('Nouvel O° prêt à jouer.');dialog.current?.scrollTo(0,0);}
 async function share(){const url=new URL(location.href);url.hash=presetFragment(profile,mix);try{if(navigator.share){await navigator.share({title:'pianOrizon•° — '+variant.name,url:url.href});}else{await navigator.clipboard.writeText(url.href);setNotice('Lien de ton Orizon copié.');}}catch(e){if((e as Error).name!=='AbortError')setNotice('Partage indisponible : '+String(e));}}
 type Dial=[keyof Morph,string,number,number,number];
 const gesture=variant.color&&gestures[variant.id];
 const detailDials:Dial[]=[
   ...(gesture?[[ 'shapeA',gesture[0],.5,1.5,.01],['shapeB',gesture[1],.5,1.5,.01]] as Dial[]:[]),
   ['brightness','Brillance',0,127,1],['reverb','Réverbération',0,127,1]
 ];
 const extra:Dial[]=[['velocity','Dynamique',.4,1.15,.01],['chorus','Chorus',0,127,1],['echo','Échos',0,.45,.01],['delay','Espacement des échos',0,.8,.01],['octave','Octave grave ou aiguë',-.32,.32,.01],['strings','Nappe de cordes',0,.4,.01]];

 function dial([k,label,min,max,step]:Dial){
   const value=Number(profile[k]??1);
   const reading=k==='shapeA'||k==='shapeB'?Math.round(value*100)+' %':k==='delay'?Math.round(value*1000)+' ms':value.toFixed(step===1?0:2);
   return <label className="tone-dial" key={k}><span>{label}</span><output>{reading}</output>{(k==="velocity"||k==="echo")&&<Trace kind={k} value={(value-min)/(max-min)}/>}
    <input type="range" min={min} max={max} step={step} value={value} aria-label={label} aria-valuetext={reading} disabled={comparing||busy} onChange={e=>{applyTone({...variant,[k]:Number(e.target.value)})}}/>
   </label>
 }
 function resetTone(){
   if(busy)return;
   const next=undoTone??{...MORPHS[index]};
   setUndoTone(undoTone?null:variant);
   if(custom)setCustom(next);
   else setProfiles(prev=>({...prev,[variant.id]:next}));
 }
 useEffect(()=>{
   const el=dialog.current!;
   if(view==='play'){el.close();return;}
   if(!el.open)el.showModal();
   el.scrollTop=0;
 },[view,chem]);
 useEffect(()=>{try{localStorage.setItem('po-layout',JSON.stringify(layout))}catch{setNotice('Disposition non enregistrée.')}},[layout]);
 useEffect(()=>{
   function save(){try{localStorage.setItem('po-instrument',JSON.stringify({id:variant.id,custom,mix,period,air,habitat,airLevel,soundId,wear,reactivity,second,seed}))}catch{}}
   const timer=setTimeout(save,250);
   window.addEventListener('pagehide',save);
   return ()=>{clearTimeout(timer);window.removeEventListener('pagehide',save)};
 },[variant,custom,mix,period,air,habitat,airLevel,soundId,wear,reactivity,second,seed]);
 const pinList=[...MORPHS.map((m,i)=>({id:m.id,name:m.name,run:()=>chooseBase(i)})),...studies.map(s=>({id:s.id,name:s.name,run:()=>recallStudy(s)}))];
 const pinned=pinList.filter(x=>layout.pins.includes(x.id));
 function modify(){setChem(true);navigate('lab')}
 const soundName=(id:string)=>sounds.find(x=>x.id===id)?.name.replace(/\.(wav|mp3)$/i,'')??'Mes sons';
 const tabs=['play','lab','edition'] as const;
 const nav=<nav className="dock" aria-label="Espaces" style={{'--page':Math.max(0,tabs.findIndex(v=>v===view))} as React.CSSProperties}>{tabs.map((v,i)=><button key={v} disabled={busy} aria-current={view===v?'page':undefined} onClick={()=>{if(v==='lab')setChem(false);navigate(v)}}>
 <svg viewBox="0 0 32 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="16" cy="12" r="9"/><path d={['M1 12H31','M16 3V21M7 12H25M11 5L21 19','M1 12H10L13 7L16 17L19 5L22 12H31'][i]}/></svg>{['Piano','Labo','Studio'][i]}</button>)}</nav>;
 const widgets:Record<Tool,React.ReactNode>={
 mix: <div className="morph-mix"><div className="mix-label"><span>Piano</span><b>{Math.round(mix*100)} %</b><span>Orizon</span></div><input aria-label="Intensité de l’Orizon" type="range" min="0" max="1" step=".01" value={mix} onChange={e=>manual(Number(e.target.value))}/><div className="mix-actions"><button onClick={()=>manual(0)}>Piano seul</button><button onClick={toggleOsc} aria-pressed={oscillate} className={oscillate?'selected':''}>{oscillate?'Figer':'Va-et-vient'}</button><button onClick={()=>manual(1)}>Orizon seul</button></div></div>,
 record: <div className="record-panel"><strong>{recording?'Prise MIDI · 3 min max':'Mon impro'}</strong><button className="primary" disabled={busy} onClick={()=>ready?record():navigate("usb")}>{recording?(take.current?'■ Terminer':'Annuler'):'● Enregistrer'}</button></div>,
 guide:<div className="edition-description">{mix||playArt?visibleProfile.name:"Piano seul"}</div>,
 air:<button onClick={()=>navigate('sky')}>{world?'Grain•°':'Atmosphère'} · {skies[air]}</button>,
 pedal:<button onClick={()=>navigate('pedal')}>Pédale · {period} s</button>,
 edit:<button onClick={modify}>Modifier cet O°</button>,
 studio:<button onClick={()=>navigate('edition')}>Mes prises · {work.clips.length}</button>,
 pins:pinned.length?<div className="pins">{pinned.map(x=><button key={x.id} onClick={x.run}>{x.name}</button>)}</div>:null
 };
 return <main className={"morph-app atelier-app "+(immersive?"immersive ":"")+"instrument console "+(world?"patine ":"prisme ")+(awakePanel?"awake":"asleep")} onPointerDownCapture={()=>{wake();if(!busy&&(!touchLayer.current||padContext()?.state==='suspended'))armTouch()}} onFocusCapture={wake} style={{"--edition":themeColor} as React.CSSProperties}> {intro&&<Cosmos slot={setAudioSlot} connect={connectPiano} loading={loading} explore={!ready&&!recording&&!busy?explore:undefined} account={account} update={setAccount} resume={!first} current={displayName} world={world} recording={recording} ready={ready} name={connectedName} status={message} scan={()=>void scan()} choose={start=>{chooseBase(start);closeIntro()}} close={closeIntro}/>}
 {tuningOpen&&<div style={{position:'fixed',inset:0,zIndex:9999,background:'rgba(0,0,0,.7)',display:'grid',placeItems:'center',padding:16}} onClick={()=>setTuningOpen(false)}><section role="dialog" aria-modal="true" aria-label="Accordage" onClick={e=>e.stopPropagation()} style={{width:'min(100%,360px)',background:'#211c28',color:'#ffe5d2',border:'1px solid #ffc99b55',borderRadius:22,padding:20,display:'grid',gap:12}}><button className="quiet" onClick={()=>setTuningOpen(false)}>Fermer ×</button><h2>Accordage•°</h2><strong style={{fontSize:36,textAlign:'center'}}>{tuning.toFixed(1)} Hz</strong><input aria-label="Fréquence du La" type="range" min={415} max={466} step={.1} value={tuning} onChange={e=>setTuning(Number(e.target.value))}/><button disabled={busy} onClick={()=>setTuning(440)}>La 440 Hz</button><button disabled={!ready||busy||recording} onClick={()=>{if(native.current)void connectionJingle(native.current,connectedName,true)}}>Mesurer le La du piano</button><small>{detectedLa===null?'USB Audio requis pour la mesure.':'La mesuré : '+detectedLa+' Hz'}</small><small role="status">{balanceStatus}</small><small>Accorde le Synth et les textures tonales en direct et dans le Studio, sans modifier le piano physique.</small></section></div>}<header className="atelier-header"><button className="signature" disabled={busy} onClick={()=>{if(demo)stop();setIntro(true)}} aria-label="Retour à l’accueil pianOrizon"><span>pian<em>O</em>rizon<sup>•°</sup></span><small className="home-caption">Accueil</small></button><button className="link-usb" onClick={()=>navigate('usb')}><i className={ready?'on':''}/>{audioLive&&audioFX?'Piano + son':ready?'Piano connecté':'Connecter'}</button><button className="quiet" hidden={view!=="play"} aria-label="Accordage" onClick={()=>setTuningOpen(true)}>La · {tuning.toFixed(1)} Hz</button><button className="quiet" hidden={view!=="play"} onClick={()=>setImmersive(v=>!v)} aria-pressed={immersive}>{immersive?"Quitter":"Immersion"}</button>
 </header>
 {!demo&&!ready&&!immersive&&<button className="requirements" onClick={()=>navigate('usb')}>
 <span><strong>Matériel requis</strong> · Piano avec MIDI USB et interface audio USB intégrée</span><span>Vérifier ›</span></button>}
 {!demo&&!immersive&&!navigator.requestMIDIAccess&&<p role="alert">Web MIDI indisponible ici. Ouvre cette page dans un navigateur compatible sur un appareil prenant en charge le MIDI USB.</p>}
 {air===VIVARIUM&&bankError?<button className="audio-wake" onClick={wakeBank}>{bankError}</button>:air>0&&<button className="audio-wake" hidden={awake} onClick={e=>{if(air===VIVARIUM){wakeBank();return;}if(air===4){navigate("sky");void selectSound(soundId);return;}void unlock().then(()=>{configureAir(profile);setAwake(true)}).catch(()=>navigate('sky'))}}>Activer {skies[air]}</button>}
 {view==='play'&&!demo&&nav}
 {demo&&<section className="demo-bar" aria-label="Explorer">
 <div><button disabled={waiting} aria-label={playing?'Pause':'Lecture'} onClick={()=>{if(playing)pauseDemo();else if(failure||!player.current)void listen(song==='local'?imported.current!:song);else{player.current.play();setPlaying(true)}}}>{waiting?'…':<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d={playing?'M3 2h3v12H3zM10 2h3v12h-3z':'M3 1l11 7-11 7z'}/></svg>}</button>
 <select aria-label="Morceau" value={song} disabled={waiting} onChange={e=>void listen(e.target.value==='local'?imported.current!:e.target.value)}>
 <option value="satie">Gymnopédie nº 1 · Satie</option><option value="beethoven">Lettre à Élise · Beethoven</option>
 {imported.current&&<option value="local">{imported.current.name}</option>}</select>
 <button disabled={waiting} onClick={()=>midiPicker.current?.click()}>＋ MIDI</button>
 <input hidden ref={midiPicker} type="file" accept=".mid,.midi,audio/midi" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void listen(f)}}/>
 </div>
 {failure?<small role="alert">{failure}</small>:<small role="status">{waiting?'Préparation du piano…':'Explorer•° · Piano simulé · MIDI traité sur cet appareil'}</small>}
 </section>}
 <div className="sun-panel">
 <div className="stage sculpture-stage" ref={stage}>
 <Crown index={stagePosition} count={count} step={stepOrizon} mix={mix} select={selectHorizon} change={manual} edit={modify} immerse={()=>setImmersive(v=>!v)} disabled={busy||intro||view!=='play'} wake={wake}/>
 <button className="world" disabled={busy} onClick={()=>{navigate('library')}}>Horizons ⌄{mode>0&&<i aria-label="Réso actif" className="reso-light"/>}</button>
 <output className="mix-value">{Math.round((original?0:playArt?.mix??mix)*100)} %</output>
 </div>
 <div className="sun-title">
 <button aria-label="Orizon précédent" disabled={busy} onClick={()=>stepOrizon(-1)}>‹</button>
 <button className="sound-name" disabled={busy} onClick={()=>navigate('library')}><small>{custom?'MA CRÉATION':stagePosition<0?'ARCHIVE':(stagePosition+1)+' / '+count}</small><strong>{displayName}<sup>•°</sup></strong></button>
 <button aria-label="Orizon suivant" disabled={busy} onClick={()=>stepOrizon(1)}>›</button>
 </div>
 {!demo&&<div style={{width:'min(84%,360px)',margin:'5px auto',textAlign:'center'}}>
 <input aria-label="Sensibilité" style={{width:'100%',accentColor:'var(--edition,#ffcda6)'}} type="range" min="0" max="1" step=".01" disabled={busy} value={mix} onChange={e=>manual(+e.target.value)}/>
 <small>Sensibilité · {Math.round(mix*100)} %</small></div>}
 {!demo&&<details style={{textAlign:'center',position:'relative',zIndex:4,fontSize:13}}><summary style={{cursor:'pointer',padding:7}}>Expert · {displayName}•°</summary>
 <button disabled={busy} onClick={modify}>Personnaliser cet O•°</button>
 <label><input type="checkbox" checked={presenceOn} onChange={e=>{armTouch();setPresenceOn(e.target.checked)}}/> Présence · bois et froissements</label>
 <div style={{display:"flex",flexWrap:"wrap",justifyContent:"center"}} className="fx-switches">
 <button disabled={busy} aria-pressed={midiFX} onClick={toggleMidi}>MIDI</button>
 <button type="button" disabled={busy||!ready} aria-pressed={audioFX&&audioLive} onClick={()=>{setImmersive(false);requestAudio(true)}}>{audioPending?'Connexion…':'Audio'}</button>
 <button disabled={busy||!ready||startingSynth} aria-pressed={synth} onClick={toggleSynth}>{startingSynth?'…':'Synth'}</button>
 </div>
 {synthError&&<p role="alert">{synthError}</p>}
 {synth&&!demo&&<div style={{textAlign:'center',margin:'8px auto',fontSize:13}}>
 <label>Résonance · <select aria-label="Résonance synthétique" style={{background:'#271d2b',color:'#ffdfc5',border:'1px solid #ffc99b55',borderRadius:18,padding:'8px 14px'}} value={patch} disabled={busy} onChange={e=>setPatch(Number(e.target.value))}>
 <option value={-1}>Auto · {Synth.names[autoPatch]}</option>
 {Synth.names.map((name:string,i:number)=><option key={i} value={i}>{name}</option>)}</select></label>
 <div style={{marginTop:6,opacity:.8}}>Halo harmonique · le piano reste la source principale</div></div>}
 </details>}
 <p className="sound-story">{visibleProfile.description}</p>
 {air===4&&awake&&<div className="now-loop">
 <button aria-label="Arrêter la boucle" onClick={()=>{cancelQueue();silence();setAir(0)}}>■</button>
 <select aria-label="Changer de boucle à la fin du tour" disabled={busy||readingSound} value={queued||soundId} onChange={e=>void queueSound(e.target.value)}>
 {sounds.map(x=><option key={x.id} value={x.id}>{queued===x.id?'Ensuite · ':''}{soundName(x.id)}</option>)}</select>
 {queued?<button onClick={cancelQueue}>Annuler</button>:sounds.length>1&&<button disabled={busy||readingSound} aria-label="Boucle suivante" onClick={()=>void queueSound(sounds[(sounds.findIndex(x=>x.id===soundId)+1)%sounds.length].id)}>›</button>}
 </div>}
 {demo?<div className="demo-controls">
 <input aria-label="Morphose" type="range" min="0" max="1" step=".01" value={original?0:mix} onChange={e=>{dry(false);manual(Number(e.target.value))}}/>
 <div><button onClick={()=>navigate('sky')}>Ambiance</button>
 <button aria-pressed={original} onClick={()=>dry(!original)}>{original?'Retour au O•°':'Piano seul'}</button>
 <button onClick={()=>navigate('library')}>Choisir un O•°</button></div>
 <small>Glisse sur le soleil pour changer d’O•°</small>
 </div>:<div className="sun-tools">
 <button disabled={busy} onClick={()=>navigate('sky')}>{air&&air!==4?skies[air]:'Ambiance'}</button>
 <Recorder active={recording} disabled={busy} start={started} notes={bars} press={()=>ready?record():navigate('usb')}/>
 <button aria-expanded={expanded} onClick={()=>{if(immersive)setImmersive(false);expand(!expanded);if(!expanded)requestAnimationFrame(()=>document.querySelector('.deck')?.scrollIntoView({block:'center'}))}}>{expanded?'Réduire':'Commandes'}</button>
 </div>}
 {!demo&&pinned.length>0&&<div className="side-pins">{[0,1].map(side=><div key={side}>{pinned.filter((_,i)=>i%2===side).map(x=><button key={x.id} disabled={busy} onClick={x.run}>{x.name}</button>)}</div>)}</div>}
 </div>
 <ResoBar key={memoryKey} storage={memoryKey} ref={listener} m={variant} ready={ready} locked={busy||comparing||view==='loop'} mode={mode} compare={compare}/>
 {ready&&!busy&&!demo&&(view==="play"||view==="library"||view==="sky"||view==="lab"||intro)&&<Relief pending={setAudioPending} enable={v=>{setAudioFX(v);if(v&&!state.current.mix)manual(.65)}} slot={null} requested={connectAll} consume={()=>requestAudio(false)} live={setAudioLive} engine={native.current} index={index} mix={audioFX?mix:0}/>}
 {!demo&&expanded&&<><details><summary>Gestes du soleil</summary><p className="gesture-guide">Glisse sur le soleil pour changer d’O•° ↔ ou doser la morphose ↕. Touche un repère pour choisir un son. Tourne la couronne pour affiner. Double touche pour l’immersion, appui long pour le Labo.</p></details>
 <section className="deck">
 {layout.order.map(k=>k!=='record'&&k!=='mix'&&layout.show.includes(k)&&widgets[k]&&<div key={k} className={'tile '+(layout.wide.includes(k)?'wide':'')}>{widgets[k]}</div>)}
 </section>

 <div className="customize"><button onClick={()=>navigate('layout')}>☷ Personnaliser</button>
 </div>
 </>}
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
 <li><strong>Interface audio USB intégrée</strong> en lecture et enregistrement. Cherchez « USB Audio Interface » dans la notice. La mention « USB TO HOST » seule ne suffit pas.</li>
 <li><strong>Câble USB de données</strong> et ordinateur ou téléphone compatible USB hôte, avec un navigateur prenant en charge Web MIDI. Un adaptateur peut être nécessaire.</li>
 </ul>
 <p className="compat-note">Un port uniquement MIDI ne transmet pas le son du piano. Un clavier maître seul ne convient pas.</p>
 {ready&&<p role="status">Piano connecté. Pour activer les effets audio, reviens à l’accueil.</p>}
 </section> <section className={'usb-session'+(ready?' is-ready':'')} aria-label="Connexion au piano Yamaha">
 {ready?<div className="usb-connected"><div className="usb-signal"><i/><span><strong>{connectedName}</strong><small>{midiSeen?'Prêt à jouer':'Connecté · joue une note'}</small></span></div><button className="quiet" disabled={busy} onClick={stop}>Déconnecter</button></div>:<><div className="usb-top"><div><small className="usb-kicker">USB · MIDI + AUDIO</small><h2>Connecter le piano</h2><p>Branchez le piano en USB puis autorisez le MIDI si demandé.</p></div><button className="primary" disabled={loading||busy} onClick={()=>void scan()}>{loading?'Connexion…':'Connecter'}</button></div>
 {ready&&<details className="usb-help"><summary>Paramètres avancés · équilibre sonore</summary>
 <p>Le niveau de capture est ajusté automatiquement à la connexion et affiné lors des captures Studio. Les mesures approfondies restent facultatives. Baisse le volume avant de les lancer.</p>
 {calibrating.current?<button onClick={()=>transport.current?.abort()}>Annuler la mesure</button>:<>
 <button className="primary" disabled={busy||recording} onClick={()=>{if(native.current)void connectionJingle(native.current,connectedName)}}>Signature · calibrer la connexion et le Studio</button><button disabled={busy||recording} onClick={()=>void calibrate(false,true)}>Calibrage approfondi des Horizons</button><p>Plusieurs minutes · USB Audio requis · résultats conservés sur cet appareil.</p><button disabled={busy||recording} onClick={()=>void calibrate()}>Calibrer cet Horizon uniquement</button>
 <button disabled={busy||recording} onClick={()=>void calibrate(true)}>Tester la stéréo · deux notes</button>
 <button disabled={busy||recording} onClick={()=>{
  try{localStorage.removeItem(trimKey(profile,connectedName))}catch{return reportBalance('Stockage indisponible.')}
  native.current?.setBalance(profile,1);native.current?.configure(profile,mix);reportBalance('Compensation standard rétablie.');
 }}>Réinitialiser</button></>}
 <small role="status">{balanceStatus}</small></details>}
 {manualPorts&&ports.inputs.length>0&&ports.outputs.length>0&&<div className="usb-ports"><label>Entrée MIDI<select value={input} disabled={loading} onChange={e=>{autoConnect.current=false;setInput(e.target.value);}}><option value="">Choisir</option>{ports.inputs.map(p=><option key={p.id} value={p.id}>{p.name||p.manufacturer||p.id}</option>)}</select></label><label>Sortie MIDI<select value={output} disabled={loading} onChange={e=>{autoConnect.current=false;setOutput(e.target.value);}}><option value="">Choisir</option>{ports.outputs.map(p=><option key={p.id} value={p.id}>{p.name||p.manufacturer||p.id}</option>)}</select></label><button disabled={loading||!input||!output} onClick={()=>{if(midi.current){autoConnect.current=true;void bind(midi.current,input,output);}}}>Connecter ces ports</button></div>}
 {message&&<p role="status" className="usb-status">{message}</p>}
 <details className="usb-help"><summary>Si le piano ne répond pas</summary><p>Utilise un câble USB de données et Chrome ou Edge compatible MIDI. Sur le CLP-825 : transmission canal 1, réception ALL, Control Change et Program Change actifs. Local Control est piloté automatiquement par MIDI. Si le piano reste muet après un débranchement brutal, réactive Local Control : DEMO/SONG + PIANO/VOICE, puis B3.</p><a href="https://jp.yamaha.com/files/download/other_assets/6/2308726/CLP-825_midi_reference_En_A0.pdf" target="_blank" rel="noreferrer">Référence MIDI Yamaha</a></details></>}
 </section></>}
 {view==='sky'&&chopping&&clipBuffer&&padAudio&&<>
 <Chopper key={soundId} id={soundId} c={padAudio} b={clipBuffer} name={sounds.find(x=>x.id===soundId)?.name??'Boucle'} leave={()=>setChopping(false)}
 useLoop={async file=>{const ok=await selectSound('',file);if(ok){setChopping(false);navigate('play');}return ok;}}/>
 {audioError&&<p role="alert">{audioError}</p>}</>}
 {view==='loop'&&busy&&<button onClick={cancelTransport}>Annuler le transfert USB</button>}
 {view==='loop'&&padAudio&&<Looper bounce={async()=>{
  if(!native.current||transport.current)throw Error('Connecte le piano USB.');
  if(held.current.size||sustainDown.current)throw Error('Relâche les touches et la pédale.');
  const ctrl=new AbortController();transport.current=ctrl;setBusy(true);panicSound();
  try{return await captureLoop(session,d=>midi.current?.send(d),ctrl.signal)}
  finally{transport.current=null;setBusy(false);native.current?.configure(state.current.profile,state.current.mix)}
 }} send={d=>midi.current?.send(d)} ref={loop} c={padAudio} s={session} ready={ready} transfer={async file=>{
  const ok=await selectSound('',file);
  if(ok){setAirLevel(.72);setWorkMessage('');navigate('play')}
  return ok;
 }}/>}
 {view==='sky'&&!chopping&&<div className="sky">
 <div className="work-actions"><button className="primary" disabled={busy||recording||readingSound||waiting} onClick={()=>void openLoop()}>◎ Looper•°</button>
 <button disabled={readingSound} onClick={()=>filePicker.current?.click()}>＋ WAV ou MP3</button><button disabled={busy||recording||readingSound} onClick={()=>void captureLandscape()}>● Capturer un paysage · 10 s</button></div>
 {sounds.length>0&&<Playlist sounds={sounds} disabled={readingSound||recording} save={async file=>{const ok=await selectSound('',file);if(ok)navigate('play');return ok}}/>}
 {recording&&<small>Termine ta prise MIDI pour accéder au looper.</small>}
   <details open={air!==4&&!sounds.length}><summary>{world?'Grain•°':'Textures'}{air!==4&&' · '+skies[air]}</summary><div className="sky-choice">{skies.map((name,i)=>i!==VIVARIUM&&(world?i===0||i>=5:i<4)&&<button key={name} disabled={busy||readingSound} aria-pressed={i===air} onClick={()=>{
    setAudioError('');
    if(i>=5&&air<5)setAirLevel(.24);
    if(i)void unlock().then(()=>{setAwake(true)}).catch(()=>{setAir(0);setNotice('Audio indisponible. Le piano reste actif.');});
    setAir(i);
  }}>{name}</button>)}</div></details>
  <input hidden ref={filePicker} type="file" accept=".wav,.mp3,audio/wav,audio/mpeg" onChange={e=>{
    const f=e.target.files?.[0];e.target.value='';if(f){setAutoAir(true);void selectSound('',f);}
  }}/>
  {air===4&&<div className="pins"><button className="primary" disabled={busy||readingSound} onClick={()=>{setAutoAir(true);navigate('play')}}>Jouer ce milieu</button><button disabled={busy||readingSound} onClick={saveStudy}>Conserver cet O•°</button></div>}
  {readingSound&&<p role="status">Préparation du son…</p>}
  {audioError&&<p role="alert">{audioError}</p>}
  {sounds.length>0&&<>
   {air===4&&<label className="local-check"><input type="checkbox" checked={autoAir} onChange={e=>{setAutoAir(e.target.checked);try{localStorage.setItem('po-autoAir',JSON.stringify(e.target.checked))}catch{}}}/> Milieu vivant · extraire les grains et les faire résonner avec mon jeu</label>}
   {air===4&&sounds.some(x=>x.id===soundId)&&<details className="chop-entry"><summary>Découper le son actif</summary>
    <button disabled={readingSound||recording} onClick={async()=>{
     if(await selectSound(soundId)){silence();setChopping(true);dialog.current?.scrollTo(0,0);}
    }}>Découper et séquencer</button>
    {recording&&<small>Termine ta prise pour ouvrir le découpage.</small>}
   </details>}
   {sounds.map(x=><div key={x.id} className="study-row">
    <button style={{overflowWrap:'anywhere'}} disabled={readingSound} aria-pressed={air===4&&x.id===soundId} onClick={()=>void queueSound(x.id)}>{queued===x.id?"Ensuite · ":air===4&&x.id===soundId?'✓ ':''}{x.name}</button>
    <button disabled={readingSound||!!queued||recording} aria-label={'Supprimer '+x.name} onClick={async()=>{
      if(!confirm('Retirer ce son du navigateur ? Les prises qui l’utilisent demanderont de le réimporter. Le fichier du téléphone reste intact.'))return;
      try{await removeSound(x);setSounds(old=>old.filter(y=>y.id!==x.id));if(soundId===x.id){setAir(0);setSoundId('');silence();}}
      catch{setAudioError('Suppression impossible.')}
    }}>×</button></div>)}

   <small>3 min · 40 Mo maximum. Fichier conservé sur cet appareil.</small>
  </>}
  {air===VIVARIUM&&<button onClick={()=>navigate("lab")}>Modifier les matières</button>}
  {air>=5&&air!==VIVARIUM&&<div className="grain-settings">
 <strong>Grain•° · {skies[air]}</strong><small>La première note fait naître la texture. Elle disparaît dans le silence.</small>
 <label>Usure<Trace kind="grain" value={wear}/><input type="range" min="0" max="1" step=".01" value={wear} onChange={e=>setWear(+e.target.value)}/></label>
 <label>Réactivité<input type="range" min="0" max="1" step=".01" value={reactivity} onChange={e=>setReact(+e.target.value)}/></label>
 <label>Alchimie · seconde texture <select value={second} onChange={e=>setSecond(+e.target.value)}><option value={0}>Aucune</option>{grains.map((g,i)=><option key={g} value={i+1}>{g}</option>)}</select></label></div>}
  {air>0?<><p>{hints[air]}</p><label>Volume de l’ambiance · {Math.round(airLevel*100)} %<input type="range" min="0" max={MAX_AIR} step=".01" value={airLevel} aria-valuetext={Math.round(airLevel*100)+" %"} disabled={busy} onChange={e=>setAirLevel(+e.target.value)}/></label>
  <small>Son envoyé à la sortie audio de ton appareil. Choisis le Yamaha comme sortie USB pour l’entendre sur le piano.</small></>:<p>Ajoute un fond sonore qui suit tes notes, sans utiliser le micro.</p>}</div>}
 {view==='pedal'&&<div className="pedal-options"><p>Garde la pédale enfoncée pour passer du piano à l’Orizon et revenir. Relâche pour garder le son. Au prochain appui, le mouvement s’inverse. Pour mieux entendre les notes ajoutées, augmente la présence dans les réglages experts.</p><label className="native-slider">Durée du trajet · {period} s<input aria-label="Durée aller de la morphose" type="range" min="2" max="20" value={period} onChange={e=>changePedalSpeed(Number(e.target.value))}/></label></div>}
 {view==='layout'&&<>
 <p>Choisis un point de départ, puis ajuste tes commandes. Ce navigateur garde ta disposition.</p>
 <div className="pins">{Object.entries(layouts).map(([name,show])=><button key={name} onClick={()=>setLayout(panel({show,order:show,pins:layout.pins}))}>{name}</button>)}</div>
 {layout.order.map((k,i)=>k!=='record'&&<div className="order-row" key={k}>
 <label><input type="checkbox" checked={layout.show.includes(k)} onChange={()=>setLayout({...layout,show:toggle(layout.show,k)})}/>{tools[k]}</label>
 <button aria-pressed={layout.wide.includes(k)} onClick={()=>setLayout({...layout,wide:toggle(layout.wide,k)})}>{layout.wide.includes(k)?'Large':'Compact'}</button>
 {[-1,1].map(d=><button key={d} disabled={!layout.order[i+d]} aria-label={(d<0?'Monter ':'Descendre ')+tools[k]} onClick={()=>{const order=[...layout.order];order.splice(i,1);order.splice(i+d,0,k);setLayout({...layout,order})}}>{d<0?'↑':'↓'}</button>)}</div>)}
 <div className="study-save"><input value={panelName} maxLength={28} placeholder="Nom de cette disposition" aria-label="Nom de la disposition" onChange={e=>setPanelName(e.target.value)}/><button disabled={!panelName.trim()} onClick={()=>{setSaved([{name:panelName.trim(),layout},...saved.filter(x=>x.name!==panelName.trim())]);setPanelName('')}}>Conserver</button></div>
 {saved.map((x,i)=><div className="study-row" key={x.name}><button onClick={()=>setLayout(panel(x.layout))}>{x.name}</button><button aria-label={'Supprimer '+x.name} onClick={()=>{if(confirm('Supprimer cette disposition ?'))setSaved(saved.filter((_,j)=>i!==j))}}>×</button></div>)}
 <div className="pins">{widgets.air}{widgets.pedal}</div>
 <button className="primary" onClick={()=>navigate('play')}>Retour au piano</button></>}
 {view==='library'&&<><div className="collection-intro"><span>LA COLLECTION</span><h3>{worldName}</h3><p>Choisissez une couleur sonore à explorer au piano.</p></div><div className="morph-presets atelier-editions">{MORPHS.map((m,i)=>stageIds.includes(i)&&<button key={m.id} aria-pressed={!custom&&i===index} className={!custom&&i===index?"selected":""} disabled={busy} onClick={e=>{if(chooseBase(i)){navigate('play');}}} style={{"--swatch":ATELIER[i].color} as React.CSSProperties}><span className="living-orb" style={{"--orb":ATELIER[i].color} as React.CSSProperties}/><span className="edition-number">O•° {stageIds.indexOf(i)+1}</span><strong>{m.name}</strong><small>{m.description}</small></button>)}</div>
 {studies.length>0&&<div className="morph-presets atelier-editions">{studies.map((s,i)=><div key={s.id}><button disabled={busy} aria-pressed={savedPosition===i} onClick={()=>recallStudy(s)}><span className="living-orb" style={{'--orb':ATELIER[Math.max(0,MORPHS.findIndex(m=>m.id===s.morph.id))].color} as React.CSSProperties}/><span className="edition-number">O•° {stageIds.length+i+1} · Personnel</span><strong>{s.name}</strong></button><button disabled={busy} aria-label={'Supprimer '+s.name} onClick={()=>confirm('Supprimer '+s.name+' ?')&&setStudies(prev=>prev.filter(x=>x.id!==s.id))}>×</button></div>)}</div>}
 <details className="atelier-details"><summary>Favoris</summary><div className="pins">{pinList.map(x=><button key={x.id} aria-pressed={layout.pins.includes(x.id)} onClick={()=>setLayout({...layout,pins:toggle(layout.pins,x.id),show:[...new Set([...layout.show,'pins' as Tool])]})}>{x.name}</button>)}</div></details></>}
 {view==='lab'&&<section className="atelier-details tone">
 <header className="collection-intro"><span>CONSTRUIRE UN HORIZON · {labStep+1}/5</span><h3>{['Timbre','Résonance','Atmosphère','Sensibilité','Signature'][labStep]}</h3><p>{['Choisis la base et sa couleur sonore.','Façonne la profondeur et les échos.','Ajoute un milieu sonore si tu le souhaites.','Ajuste la réponse à ton jeu.','Nomme et conserve ton Horizon.'][labStep]}</p></header>
 <div className="pins">{['Timbre','Résonance','Atmosphère','Sensibilité','Signature'].map((name,i)=><button key={name} disabled={busy} aria-pressed={labStep===i} onClick={()=>setLabStep(i)}>{i+1} · {name}</button>)}</div>
 <div hidden={labStep!==0}><label>Base sonore<select disabled={busy} value={index} onChange={e=>{const i=Number(e.target.value);if(chooseBase(i))setCustom({...MORPHS[i]})}}>{MORPHS.map((m,i)=><option key={m.id} value={i}>{m.name}</option>)}</select></label>
 <div className="tone-grid">{[...detailDials,...extra].filter(d=>['brightness','octave','strings'].includes(d[0])).map(dial)}</div></div>
 <div hidden={labStep!==1}><div className="fx-switches" style={{display:'flex',flexWrap:'wrap',justifyContent:'center'}}><button disabled={busy||!ready} aria-pressed={midiFX} onClick={toggleMidi}>MIDI</button><button disabled={busy||!ready||audioPending} aria-pressed={audioFX&&audioLive} onClick={()=>requestAudio(true)}>Audio</button><button disabled={busy||!ready||startingSynth} aria-pressed={synth} onClick={toggleSynth}>Synth</button></div><p role="status">{!ready?'Connecte ton piano pour activer les moteurs.':audioLive?'Audio USB actif ou disponible.':'Audio non connecté · MIDI et Synth restent accessibles.'}</p>{synthError&&<p role="alert">{synthError}</p>}<div className="tone-grid">{[...detailDials,...extra].filter(d=>['reverb','chorus','echo','delay'].includes(d[0])).map(dial)}</div></div>
 <div hidden={labStep!==2}><div className="pins">{widgets.air}<button disabled={busy} onClick={()=>navigate('sky')}>Paysage sonore</button></div> <details className="atelier-details"><summary>Bibliothèque de matières</summary>{view==='lab'&&<Vivarium active={air===VIVARIUM} mask={air===VIVARIUM?habitat:0} level={airLevel} busy={busy||recording||readingSound}
 change={(mask,level)=>{
  cancelQueue()
  if(!mask){silence();setAir(0);return}
  dry(false);setHabitat(mask);setAir(VIVARIUM);setAirLevel(level);wakeBank()
 }}
 play={()=>{wakeBank();navigate('play')}}
 save={label=>{
  if(studies.length>=40)return false
  const name=label||(variant.name+' · Horizon '+(studies.length+1)).slice(0,40)
  setStudies(prev=>[{id:crypto.randomUUID(),name,morph:{...profile,name},mix},...prev].slice(0,40))
  return true
 }}/>}</details>
</div>
 <div hidden={labStep!==3}> <details className="atelier-details"><summary>Adaptation · {['Figé','Vivant','Évolutif'][mode]}</summary>
 <div className="pins">{['Figé','Vivant','Évolutif'].map((name,i)=><button key={name} disabled={busy} aria-pressed={mode===i} onClick={()=>{modeSet(i);try{localStorage.setItem('po-mode',String(i))}catch{}}}>{name}</button>)}</div>
 <p>{['Réglages fixes.','Adaptation entre tes phrases, sans mémoire durable.','Apprentissage local par O•°. Seules les statistiques et les réglages sont conservés.'][mode]}</p>
 {mode===2&&<button onClick={()=>{try{localStorage.removeItem(memoryKey)}catch{}modeSet(1);try{localStorage.setItem('po-mode','1')}catch{}}}>Effacer la mémoire de cet O•° et revenir à Vivant</button>}</details>
<div className="pins">{widgets.pedal}</div>{widgets.mix}
    <div className="musical-controls">
   {profile.color&&<label className="musical-control">
     <strong>Présence de l’Orizon</strong><Trace kind="presence" value={profile.presence??.7}/>
     <input type="range" min="0" max="1" step=".01" value={profile.presence??.7}
       aria-label="Volume des notes ajoutées par l’Orizon" disabled={comparing||busy}
       onChange={e=>applyTone({...variant,presence:Number(e.target.value)})}/>
     <span>Discret</span><span>Au premier plan</span>
   </label>}
   {controls(profile).map(({key,title,left,right,value,max})=>{
     const position=value/max;
     const description=position<.15?left:position<.4?'Plutôt '+left.toLowerCase():position<.6?'Au milieu':position<.85?'Plutôt '+right.toLowerCase():right;
     return <label className="musical-control" key={key}>
       <strong>{title}</strong><Trace kind={key} value={position}/>
       <input type="range" min={0} max={max} step={1} value={value}
        aria-label={title+' · '+left+' – '+right} aria-valuetext={description}
        disabled={comparing||busy} onChange={e=>applyTone(adjust(variant,key,Number(e.target.value)))}/>
       <span>{left}</span><span>{right}</span>
     </label>
   })}</div>

 <details className="fine"><summary>Réglages avancés</summary><div className="tone-grid">{[...detailDials,...extra].map(dial)}</div></details>
 <div className="compare">{[true,false].map(original=><button key={String(original)} aria-pressed={comparing===original} disabled={busy} onClick={()=>setReference(original?variant:null)}>{original?'Son d’origine':'Version actuelle'}</button>)}</div>
 <button disabled={comparing||busy} onClick={resetTone}>{undoTone?'Annuler la réinitialisation':'Réinitialiser'}</button></div>
 <div hidden={labStep!==4}><h3>{displayName}•°</h3>   <div className="study-save"><input aria-label="Nom de ma version" maxLength={40} placeholder="Nom de ma version" value={studyName} onChange={e=>setStudyName(e.target.value)}/><button className="primary" disabled={comparing} onClick={saveStudy}>Conserver</button></div>
<button disabled={comparing} onClick={()=>void share()}>Partager</button>
 {studies.length>0&&<details className="atelier-details"><summary>Horizons enregistrés</summary>{studies.map(s=><div key={s.id} className="study-row"><button disabled={busy} onClick={()=>recallStudy(s)}>{s.name}</button><button disabled={busy} aria-label={'Supprimer '+s.name} onClick={()=>confirm('Supprimer '+s.name+' ?')&&setStudies(prev=>prev.filter(x=>x.id!==s.id))}>×</button></div>)}</details>}</div>
 <div className="lab-actions"><button disabled={busy||labStep===0} onClick={()=>setLabStep(s=>Math.max(0,s-1))}>Précédent</button><button disabled={busy} onClick={()=>navigate('play')}>Essayer au piano</button>{labStep<4&&<button className="primary" disabled={busy} onClick={()=>setLabStep(s=>Math.min(4,s+1))}>Suivant</button>}</div>
 {notice&&<p role="status">{notice}</p>}</section>}
 {(view==="edition")&&<WorkPanel key="work" goPlay={()=>navigate("play")} selected={selected} choose={id=>{select(id);invalidateMaster();setWorkMessage("");}} work={work} studies={studies} change={changeWork} undo={undo} canUndo={history.length>0} ready={ready} busy={busy} recording={recording} play={run} stop={cancelTransport} replace={replace} position={position} message={workMessage} hasMaster={masterReady} masterInfo={masterInfo} restoring={restoring} studio={masterReady&&master.current&&<Studio initialTouch={presenceOn} analysis={master.current.pcm?.analysis} hasFX={master.current.work.clips.some(c=>c.settings.some(x=>x.morph.audioFX))} mix={selectMix} hasAir={master.current.work.clips[0].settings.some(x=>!!x.morph.air)} separate={!!master.current.piano} key={master.current.work.clips[0].id+String(master.current.raw.pianoOnly)} id={master.current.work.clips[0].id} raw={master.current.raw} busy={busy} live={live} start={liveListen} stop={cancelTransport} ready={processedReady} clear={()=>{if(master.current)master.current.pcm=null;setProcessedReady(false);setWorkMessage('');}} render={prepareMaster} hear={()=>void listenMaster(false)} save={(f,original)=>void (f==='MP3'?exportMP3(original):f==='Vidéo'?exportVideo(original):exportMaster(original))}/>} encoding={encoding}/>}
 </div>{!demo&&tabs.some(v=>v===view)&&nav}</dialog>
 </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);

if(!(window as any).PianoAndroid&&import.meta.env.PROD&&'serviceWorker' in navigator){
 window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{}));
}


