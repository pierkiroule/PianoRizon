import {Sequence} from './sequence';
import {TrackEditor} from './TrackEditor';
import React,{useEffect,useImperativeHandle,useRef,useState} from 'react';
import {PianoLayers,isNote,drum,names,banks,keys,renderTrack} from './looper';
import {hasPiano,combine} from './arrange';
import {download,wav24} from './edition';
import type {PianoEvent} from './usbPiano';
import './looper.css';
export class Session extends Sequence{
 bank=0;pad=0;
 samples=new Map<number,{name:string;audio:AudioBuffer}>();
}
export type LoopHandle={midi:(e:PianoEvent)=>boolean;stop:()=>void};
type Props={bounce:()=>Promise<import('./edition').PCM>;send:(d:number[])=>unknown;s:Session;c:AudioContext;transfer:(f:File)=>Promise<boolean>;ready:boolean};
const tones=['#efc084','#81d6cd','#cba5ed'];
export const Looper=React.forwardRef<LoopHandle,Props>(function Looper({s,c,transfer,ready,send,bounce},ref){
 const [editing,edit]=useState(false);
 const latest=useRef(-1),saving=useRef(false);
 const taps=useRef<number[]>([]),lastClick=useRef(-Infinity);
 const index=s.selected,track=s.tracks[index],filled=!!track.length;
 const drums=false;
 const clicks=useRef(new Set<OscillatorNode>());
 function metronome(){
  if(!s.running||saving.current)return;
  const now=c.currentTime,origin=s.start??s.origin,beat=s.beat;
  const count=Math.ceil((now-origin-.012)/beat),at=origin+count*beat;
  if(at>now+.085||at<=lastClick.current+.01||(!s.click&&!(s.active&&at<origin-.001)))return;
  lastClick.current=at;
  const o=c.createOscillator(),g=c.createGain(),t=Math.max(now,at);
  o.frequency.value=count%s.beats===0?1350:880;g.gain.setValueAtTime(.085,t);g.gain.exponentialRampToValueAtTime(.0001,t+.045);
  o.connect(g).connect(c.destination);o.start(t);o.stop(t+.05);
  clicks.current.add(o);o.onended=()=>{clicks.current.delete(o);g.disconnect()}
 }
 function resetClicks(){lastClick.current=-Infinity;for(const o of clicks.current)o.stop();clicks.current.clear()}
 function togglePlay(){
  if(s.running){stop();return}
  if(!s.period)return;
  void c.resume();s.origin=c.currentTime;s.running=true;[0,1,2].forEach(play);change()
 }
 function apply(f:()=>void){
  if(loading||s.active)return;
  const old=s.tracks.slice(),was=s.running;
  f();
  old.forEach((parts,k)=>{
   if(parts===s.tracks[k])return;
   layers.remove(k,parts);if(was&&s.running)play(k);else remove(k);
  });
  if(!s.period)resetClicks();latest.current=-1;
  tell('');change()
 }
 function tempo(v:number){
  if(!Number.isFinite(v)||s.active)return;
  const bpm=Math.min(160,Math.max(60,Math.round(v)));
  const elapsed=(c.currentTime-s.origin)/s.beat;
  resetClicks();apply(()=>{s.tempo(bpm);s.origin=c.currentTime-elapsed*s.beat})
 }
 function tapTempo(){
  const now=performance.now();
  if(now-(taps.current.at(-1)??0)>1600)taps.current=[];
  const t=taps.current=[...taps.current.slice(-4),now];
  if(t.length>1)tempo(60000*(t.length-1)/(now-t[0]));
 }
 function pick(i:number,toEdit=false){
  if(loading||s.active)return;
  latest.current=-1;s.selected=i;
  if(s.tracks[i].length)s.drums=false;
  if(toEdit)edit(true);tell('');change()
 }
 const [layers]=useState(()=>new PianoLayers(send));
 const [,refresh]=useState(0),[message,tell]=useState(''),[loading,lock]=useState(false);
 const playheads=useRef(new Map<number,{node:AudioBufferSourceNode;gain:GainNode}>());
 const oneShots=useRef(new Set<AudioBufferSourceNode>()),pedal=useRef(false),input=useRef<HTMLInputElement>(null);
 const dial=useRef<SVGGElement>(null),clock=useRef<HTMLOutputElement>(null);
 const pads=useRef<(HTMLButtonElement|null)[]>([]);
 const change=()=>refresh(n=>n+1);
 function sample(i:number){
  const k=s.bank*8+i;
  if(!s.samples.has(k)){
   const a=drum(s.bank,i,c.sampleRate),b=c.createBuffer(1,a.length,c.sampleRate);
   b.getChannelData(0).set(a);s.samples.set(k,{name:names[i],audio:b});
  }
  return s.samples.get(k)!;
 }
 function gain(i:number){
  const track=playheads.current.get(i);
  if(track)track.gain.gain.setTargetAtTime(s.muted[i]?0:s.volume[i],c.currentTime,.007);
 }
 function remove(i:number){
  layers.remove(i,s.tracks[i]);
  const track=playheads.current.get(i);
  if(track){track.node.stop();track.gain.disconnect();playheads.current.delete(i)}
 }
 function play(i:number){
  remove(i);if(!s.tracks[i].length||!s.period)return;
  if(s.tracks[i].some(isNote)){layers.add(s,i,c.currentTime);layers.tick(s,c.currentTime);return}
  const data=renderTrack(s.tracks[i],s.cycle(i),c.sampleRate);
  const buffer=c.createBuffer(2,data[0].length,c.sampleRate);
  data.forEach((a,k)=>buffer.getChannelData(k).set(a));
  const node=c.createBufferSource(),g=c.createGain();node.buffer=buffer;node.loop=true;
  g.gain.value=s.muted[i]?0:s.volume[i];node.connect(g).connect(c.destination);
  const now=c.currentTime;node.start(now,((now-s.origin)%s.cycle(i)+s.cycle(i))%s.cycle(i));
  playheads.current.set(i,{node,gain:g});
 }
 function stop(){
  resetClicks();layers.stop();s.stop();[0,1,2].forEach(remove);
  oneShots.current.forEach(n=>n.stop());oneShots.current.clear();
  pedal.current=false;change();
 }
 function finish(){
  const i=s.selected;
  if(s.close(c.currentTime)){latest.current=i;play(i);const next=s.tracks.findIndex(a=>!a.length);if(next>=0)s.selected=next;tell('Piste '+(i+1)+' posée.')}
  else tell(s.active?'Boucle trop courte. Appuie à nouveau.':'Aucune frappe enregistrée.');
  change();
 }
 function press(){
  if(loading)return;
  if(c.state==='suspended')void c.resume();
  if(!ready){tell('Connecte le piano USB pour enregistrer.');return;} s.drums=false;
  if(editing){togglePlay();return}
  if(s.active){const start=s.start;if(start!==null&&c.currentTime>=start+s.bar){const bars=Math.min(s.bars[s.selected],Math.ceil((c.currentTime-start)/s.bar));s.bars[s.selected]=bars;s.window=bars*s.bar;tell('Fin à la prochaine mesure.');}return}
  if(s.tracks[s.selected].length){
   if(s.running)stop();else{s.running=true;s.origin=c.currentTime;[0,1,2].forEach(play);change()}
   return;
  }
  if(!s.running&&s.period)togglePlay();
  latest.current=-1;s.schedule(c.currentTime);lastClick.current=-Infinity;metronome();tell('');change();
 }
 function strike(i:number,v:number){
  if(loading||saving.current)return;
  if(oneShots.current.size>=32){const first=oneShots.current.values().next().value!;first.stop();oneShots.current.delete(first)}
  const t=c.currentTime,b=sample(i).audio;
  s.pad=i;s.hit(t,i,v,b);
  const n=c.createBufferSource(),g=c.createGain();n.buffer=b;g.gain.value=.55*v/127*s.volume[s.selected];
  n.connect(g).connect(c.destination);oneShots.current.add(n);
  n.onended=()=>{oneShots.current.delete(n);g.disconnect()};n.start(t);
  pads.current[i]?.animate?.([{background:'#fff4db',color:'#151319'},{background:'#ffffff09'}],{duration:170});
  change();
 }
 useImperativeHandle(ref,()=>({stop,midi(e){
  if(e.kind==='middle'){if(e.down&&!pedal.current)press();pedal.current=e.down;return true}
  if(e.kind==='sustain')s.damper(c.currentTime,e.down);
  if(e.kind==='on'||e.kind==='off'){
   if(drums&&(!editing||e.kind==='off')&&s.route(e.note,e.kind==='on')){
    if(e.kind==='on')strike(keys.indexOf(e.note),e.velocity);
    return true;
   }
   s.note(c.currentTime,e.note,e.kind==='on'?e.velocity:0);
   if(s.active&&e.kind==='on')change();
  }
  return false;
 }}));
 useEffect(()=>{
  const timer=window.setInterval(()=>{
   if(s.start!==null&&c.currentTime-s.start>=s.window)finish();
   metronome();
   layers.tick(s,c.currentTime);
  },6);
  let frame=0;
  const draw=()=>{
   const t=c.currentTime;
   
   const length=s.active?s.window:s.length(s.selected);
   const wait=s.start===null?0:Math.max(0,s.start-t);
   const pos=s.running&&!wait?((t-(s.start??s.origin))%length+length)%length:0;
   dial.current?.setAttribute('transform','rotate('+(360*pos/length)+' 110 110)');
   if(clock.current)clock.current.textContent=wait?'Dans '+Math.ceil(wait/s.beat):s.running?(1+Math.floor(pos/s.bar))+' · '+(1+Math.floor(pos/s.beat)%s.beats):length.toFixed(1)+' s';
   frame=requestAnimationFrame(draw);
  };draw();return()=>{clearInterval(timer);cancelAnimationFrame(frame);stop();s.padKeys.clear();s.sustain=false};
 },[]);
 async function load(file:File){
  const k=s.bank*8+s.pad;lock(true);
  try{
   if(file.size>12*1024*1024||!file.name.toLowerCase().endsWith('.wav'))throw Error('Choisis un WAV de 12 Mo maximum.');
   const audio=await c.decodeAudioData(await file.arrayBuffer());
   if(audio.duration>10||audio.numberOfChannels>2)throw Error('Pad limité à 10 secondes, mono ou stéréo.');
   s.samples.set(k,{name:file.name.slice(0,-4),audio});tell('WAV affecté au pad. Les frappes déjà posées restent intactes.');
  }catch(e){tell(String(e))}finally{lock(false)}
 }
 const [title,rename]=useState('');
 async function save(toAir:boolean,drumsOnly=false){
  if(s.active||loading)return;
  stop();saving.current=true;lock(true);
  try{
   const piano=toAir&&!drumsOnly&&hasPiano(s);
   tell(piano?'Capture USB du piano sur deux tours. Ne joue pas pendant le transfert.':'Préparation de la boucle…');
   const pcm=combine(s,c.sampleRate,piano?await bounce():undefined);
   const name=(title.trim()||'Loop '+new Date().toLocaleTimeString('fr-FR').replaceAll(':','-'))+'.wav';
   const blob=wav24(pcm);
   tell('');
   if(toAir){if(!await transfer(new File([blob],name,{type:'audio/wav'})))tell('Transfert impossible. Vérifie le stockage local.')}
   else download(blob,name);
  }catch(e){tell(String(e))}finally{saving.current=false;lock(false)}
 }
 return <div className="loops">
 <div className="seq-line">
 <button disabled={loading||s.active} aria-pressed={!editing} onClick={()=>edit(false)}>◎ Jouer</button>
 
 <button disabled={loading||s.active||!s.period} onClick={togglePlay}>{s.running?'Arrêter':'Écouter'}</button>
 </div>
 <div className="seq-line">
 <label><input disabled={loading||s.active} type="number" aria-label="Tempo" min="60" max="160" key={s.bpm} defaultValue={s.bpm} onBlur={e=>{tempo(+e.target.value);e.target.value=String(s.bpm)}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/> BPM</label>
 <button disabled={loading||s.active} onClick={tapTempo}>Tap</button>
 <select aria-label="Durée de la piste" value={s.bars[index]} disabled={loading||s.active||filled} onChange={e=>{s.bars[index]=+e.target.value;change()}}>
 {[1,2,4,8,16].map(n=><option key={n} value={n}>{n} mes.</option>)}</select>
 <button disabled={loading} aria-pressed={s.click} onClick={()=>{s.click=!s.click;change()}}>Clic</button>
 </div>
 <details><summary>Rythme · {s.beats}/4</summary><div className="seq-line">
 <select aria-label="Mesure" disabled={loading||s.active||!!s.period} value={s.beats} onChange={e=>{s.beats=+e.target.value;s.history=[];change()}}><option value="4">4/4</option><option value="3">3/4</option></select>
 <label><input disabled={s.active} type="checkbox" checked={s.count} onChange={()=>{s.count=!s.count;change()}}/>Décompte</label>
 <label>Drums<select value={s.strength} disabled={s.active} onChange={e=>{s.strength=+e.target.value;change()}}><option value="0">Libre</option><option value="0.5">Souple</option><option value="1">Précis</option></select></label>
 </div></details>
 {editing?<><div className="seq-line">{s.tracks.map((a,i)=><button key={i} aria-pressed={i===index} disabled={loading} onClick={()=>pick(i)}>{i+1} · {a.length?isNote(a[0])?'Piano':'Drums':'Libre'} · {s.bars[i]}</button>)}</div>
 <TrackEditor key={index+String(drums)} s={s} c={c} drums={drums} sample={sample} preview={i=>strike(i,95)} apply={apply}/>
 </>:<>
 <div className="loop-top"><div className="loop-orb">
 <svg viewBox="0 0 220 220" aria-hidden="true">
 {Array.from({length:s.bars[index]*s.beats},(_,j)=><path key={'beat'+j} transform={'rotate('+360*j/(s.bars[index]*s.beats)+' 110 110)'} d={j%s.beats?'M110 3v3':'M110 1v7'} stroke="#ffffff99" strokeWidth={j%s.beats?1:2}/>)}
 {s.tracks.map((a,i)=>{
  const radius=99-19*i;
  return <g key={i} data-ring={i} onClick={()=>pick(i)} stroke={tones[i]} opacity={s.muted[i]?.24:1}>
   <circle cx="110" cy="110" r={radius} fill="none" stroke="transparent" strokeWidth="18"/>
   <circle cx="110" cy="110" r={radius} fill="none" strokeWidth={s.selected===i?4:1.5} opacity={s.selected===i?.85:.45}/>
   {(s.active&&s.selected===i?s.pending:a).map((hit,j)=>{
    const angle=hit.time/s.length(i)*Math.PI*2;
    return <circle key={j} cx={110+radius*Math.sin(angle)} cy={110-radius*Math.cos(angle)} r={1.6+hit.velocity/55} fill={tones[i]}/>
   })}</g>
 })}
 <g ref={dial}><path d="M110 5V54" stroke="#fff" strokeWidth="2"/></g></svg>
 <button className="loop-core" aria-pressed={s.active} disabled={loading} onClick={press}>
 {s.active?'● REC':s.tracks[s.selected].length?s.running?'Arrêter':'Écouter':'● Piste '+(s.selected+1)}<output ref={clock}/></button>
 </div>
 <div>{s.tracks.map((a,i)=><div className="loop-row" key={i} style={{'--track':tones[i]} as React.CSSProperties}>
 <button disabled={s.active||loading} aria-pressed={s.selected===i} onClick={()=>pick(i)}>{i+1} · {a.length?isNote(a[0])?'Piano':'Drums':'Libre'}</button>
 <button disabled={loading||!a.length} aria-label={'Muet piste '+(i+1)} aria-pressed={s.muted[i]} onClick={()=>{s.muted[i]=!s.muted[i];gain(i);change()}}>{s.muted[i]?'Muet':'Son'}</button></div>)}
 {s.active?<button onClick={()=>{s.cancel();resetClicks();if(!s.period)stop();tell('Prise annulée.');change()}}>Annuler</button>:<button disabled={loading||!s.history.length} onClick={()=>apply(()=>s.undo())}>Annuler</button>}
 </div></div>
 <p>{s.active?'Départ au premier temps · pédale pour terminer à la mesure':filled?'Choisis une piste libre pour superposer.':(ready?'Pédale centrale ou bouton central':'Bouton central')+' · '+s.bars[index]+' mes. · fin automatique'}</p>
 </>}
 {editing?null:drums?<><div className="loop-banks">{banks.map((b,i)=><button key={b} disabled={loading} aria-pressed={s.bank===i} onClick={()=>{s.bank=i;change()}}>{b}</button>)}</div>
 <div className="loop-pads">{keys.map((n,i)=><button key={n} ref={el=>{pads.current[i]=el}} disabled={loading} aria-pressed={i===s.pad} onPointerDown={e=>{if(e.button===0)strike(i,100)}} onClick={e=>{if(e.detail===0)strike(i,100)}}><small>{['Do','Ré','Mi','Fa','Sol','La','Si','Do ↑'][i]}</small><span>{sample(i).name}</span></button>)}</div>
 <small>{ready?'Les huit touches blanches à partir du do central pilotent les pads. Une fois la boucle posée, le clavier entier revient au piano.':'Touche les pads pour jouer. Le bouton central lance la prise. La fin est automatique.'}</small></>:<small>Tout le clavier est libre. Les pistes piano enregistrent les notes MIDI et les tenues. Relecture sur le piano en CFX.</small>}
 <p role="status">{message}</p>
 <div className="work-actions">
 {!editing&&drums&&<><button disabled={loading||s.active} onClick={()=>input.current?.click()}>WAV → pad {s.pad+1}</button>
 <input hidden type="file" accept=".wav,audio/wav" ref={input} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void load(f)}}/></>}
 {s.period>0&&<button className="primary" disabled={!s.period||s.active||loading} onClick={()=>void save(true)}>Utiliser en ambiance</button>}
 </div>
 {s.period>0&&hasPiano(s)&&<small>Les pistes piano sont rejouées deux fois sur le Yamaha pour conserver les résonances. Entrée USB stéréo requise.</small>}
 <details><summary>Nom, mixage et export</summary>
 <input aria-label="Nom de la boucle" placeholder="Nom de la boucle" value={title} maxLength={40} onChange={e=>rename(e.target.value)}/>
 {hasPiano(s)&&s.hasDrums&&<button disabled={s.active||loading} onClick={()=>void save(true,true)}>Transférer les drums seuls</button>}
 {s.tracks.map((a,i)=><label key={i}>Piste {i+1}<input type="range" disabled={loading} min="0" max="1" step=".01" value={s.volume[i]} onChange={e=>{s.volume[i]=+e.target.value;gain(i);change()}}/></label>)}
 <div className="work-actions">
 <button disabled={s.active||loading||!s.hasDrums} onClick={()=>void save(false)}>WAV des drums</button>
 <button disabled={s.active||loading||!s.tracks[s.selected].length} onClick={()=>{if(confirm('Effacer la piste '+(s.selected+1)+' ?')){apply(()=>{s.remember(s.selected);s.clear(s.selected)})}}}>Effacer la piste {s.selected+1}</button>
 {drums&&<button disabled={s.active||loading} onClick={()=>{s.samples.delete(s.bank*8+s.pad);change()}}>Restaurer le pad</button>}</div>
 <small>Les pistes et pads restent en mémoire jusqu’au rechargement. Le transfert conserve le mix dans Mes sons.</small></details>
 </div>
});
