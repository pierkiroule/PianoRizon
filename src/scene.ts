import {Justesse,Shelter} from './justesse.ts'
import type {PCM} from './edition'
import type {Event} from './score'
export type Seat='Pianiste'|'Confident'|'Auditeur'
export type Scene={seat:Seat;phones:boolean;touch:boolean}
const seats={
 Pianiste:{near:.86,depth:.55,room:.09,reach:1,tail:1.05},
 Confident:{near:.71,depth:1.2,room:.145,reach:.83,tail:1.48},
 Auditeur:{near:.52,depth:2.6,room:.21,reach:.61,tail:2.05}
}
function position(c:BaseAudioContext,phones:boolean,x:number,z:number){
 if(!phones){
  const pan=c.createStereoPanner()
  pan.pan.value=x
  return pan
 }
 const p=c.createPanner()
 p.panningModel='HRTF';p.rolloffFactor=0
 p.positionX.value=x;p.positionY.value=.16;p.positionZ.value=z
 return p
}
// Early reflections are auxiliary sends only. Preserve the direct stereo pair.
export function room(c:BaseAudioContext,input:AudioNode,out:AudioNode,s:Scene){
 const a=seats[s.seat]
 for(const [x,z,ms,level] of [[-.78,-.62,13,.44],[.71,-.54,21,.39],[-.49,.8,37,.28],[.62,.84,53,.22]]){
  const d=c.createDelay(.2),tone=c.createBiquadFilter(),g=c.createGain()
  d.delayTime.value=(ms+a.depth*6)/1000
  tone.type='lowpass';tone.frequency.value=4700-450*a.depth;tone.Q.value=.4
  g.gain.value=a.room*level
  input.connect(d).connect(tone).connect(position(c,s.phones,x,z)).connect(g).connect(out)
 }
 const ir=c.createBuffer(2,Math.round(c.sampleRate*a.tail),c.sampleRate)
 let seed=903
 for(let k=0;k<2;k++){
  const y=ir.getChannelData(k);let smooth=0
  for(let i=0;i<y.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   smooth+=.36*(seed/2147483648-1-smooth)
   const t=i/y.length
   y[i]=smooth*Math.exp(-6.9*t)*Math.min(1,t*45)
  }
 }
 const reverb=c.createConvolver(),wet=c.createGain()
 reverb.buffer=ir;wet.gain.value=a.room
 input.connect(reverb).connect(wet).connect(out)
}
// Soft mechanical taps and dry rustles synthesized locally, with no sample loops.
function material(c:BaseAudioContext,kind:number,variant:number){
 const b=c.createBuffer(1,Math.floor(c.sampleRate*[.082,.13,.28][kind]),c.sampleRate)
 const a=b.getChannelData(0)
 let seed=17+variant*3941+kind*971,y=0
 for(let i=0;i<a.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  const t=i/c.sampleRate,u=i/a.length
  y+=.22*(seed/2147483648-1-y)
  const wood=Math.sin(6.283*t*(125+variant*17))
  a[i]=(kind===2?y*(.6+.4*Math.sin(91*t)):y+.26*wood)*Math.min(1,t*(kind===2?28:700))*Math.exp(-6*u)
 }
 return b
}
export class Touch{
 c:BaseAudioContext
 buffers:AudioBuffer[]=[]
 lanes:GainNode[]=[]
 count=0
 ear=new Justesse()
 shelter:Shelter
 voice?:GainNode
 reset(t=this.c.currentTime){
  this.voice?.gain.setTargetAtTime(0,t,.009)
  this.voice=undefined
  this.ear=new Justesse()
 }
 constructor(c:BaseAudioContext,out:AudioNode,s:Scene){
  this.c=c
  this.shelter=new Shelter(c,out)
  for(let i=0;i<12;i++)this.buffers.push(material(c,i>>2,i%4))
  const a=seats[s.seat]
  for(const x of [-.8,-.4,0,.4,.8]){
   const g=c.createGain();g.gain.value=a.near
   g.connect(position(c,s.phones,x*a.reach,-a.depth)).connect(this.shelter.input)
   this.lanes.push(g)
  }
 }
 hit(n:number,v:number,t:number,mix:number,off=false){
  if(off){this.ear.release(n);return}
  const p=this.ear.attack(n,v,t)
  this.shelter.follow(p,t)
  if(!p.tonal||!mix)this.voice?.gain.setTargetAtTime(0,t,.009)
  if(!mix||!p.touch)return
  this.voice?.gain.setTargetAtTime(0,t,.009)
  const i=++this.count,kind=!p.tonal?2:i%7===0?2:i%3===0?1:0
  const src=this.c.createBufferSource(),g=this.c.createGain()
  src.buffer=this.buffers[kind*4+(i+n)%4]
  this.voice=g
  // Put the short wood resonance on a played octave, never a new chord tone.
  const hz=110*2**(((n-21)%12)/12)
  src.playbackRate.value=kind===2?.86+.001*n:hz/(125+17*((i+n)%4))
  g.gain.value=Math.sqrt(mix)*(.016+.042*Math.min(1,v/127))*(kind===1?.64:1)
  const lane=kind===2?(i%2?0:4):Math.max(0,Math.min(4,Math.round((n-60)/17)+2))
  src.connect(g).connect(this.lanes[lane])
  src.start(t+(kind===2?.055:.004))
 }
}
export function scoreTouch(c:BaseAudioContext,out:AudioNode,s:Scene,events:Event[]){
 if(!s.touch)return
 const layer=new Touch(c,out,s);let mix=0
 for(const e of events){
  const t=.2+e.t/1000
  if(e.kind==='boundary')layer.reset(t)
  if(e.kind==='pedal')layer.ear.pedal(e.on)
  if(e.kind==='setting'){mix=e.mix;if(!mix)layer.reset(t)}
  if(e.kind==='on'||e.kind==='off')layer.hit(e.n,e.v,.2+e.t/1000,mix,e.kind==='off')
 }
}
export async function masterLevel(pcm:PCM,signal:AbortSignal,target?:number):Promise<PCM>{
 signal.throwIfAborted()
 const worker=new Worker(new URL('./level.worker.ts',import.meta.url),{type:'module'})
 return new Promise<PCM>((resolve,reject)=>{
  const done=()=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);worker.terminate()}
  const cancel=()=>{done();reject(new DOMException('Interrompu','AbortError'))}
  // A wedged browser worker must not leave the Studio permanently busy.
  const timer=setTimeout(()=>{done();reject(Error('Mesure audio trop longue. Réessaie ou raccourcis la prise.'))},Math.max(30000,Math.min(180000,pcm.frames/pcm.rate*1000)));
  signal.addEventListener('abort',cancel,{once:true})
  worker.onerror=()=>{done();reject(Error('Mesure audio interrompue.'))}
  worker.onmessageerror=()=>{done();reject(Error('Résultat audio illisible.'))}
  worker.onmessage=({data})=>{done();if(data.error)reject(Error(data.error));else resolve(data)}
  const channels=pcm.channels.map(ch=>ch.slice())
  try{worker.postMessage({channels,rate:pcm.rate,target},channels.map(ch=>ch.buffer))}catch(e){done();reject(e)}

 })
}
