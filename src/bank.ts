import {materialGain,measureMaterial} from './sourceLevel.ts'
export const VIVARIUM=17
export const HOME=7,KEYS=504,PEDALS=1536,MECHANICS=KEYS|PEDALS,ALL=HOME|MECHANICS
export const selection=(m:unknown)=>typeof m==='number'&&Number.isInteger(m)&&m>0&&m<=ALL?m:MECHANICS
// Stable order: bit positions are persisted in Orizons and MIDI settings.
export const library=[
 {name:'Page tournée',tag:'Papier · léger',url:new URL('./vivarium/book-flip.wav',import.meta.url).href},
 {name:'Livre posé',tag:'Impact · mat',url:new URL('./vivarium/book-place.wav',import.meta.url).href},
 {name:'Porte ancienne',tag:'Bois · grincement',url:new URL('./vivarium/door-creak.wav',import.meta.url).href},
 ...[new URL('./vivarium/rel16.wav',import.meta.url),new URL('./vivarium/rel28.wav',import.meta.url),
 new URL('./vivarium/rel40.wav',import.meta.url),new URL('./vivarium/rel52.wav',import.meta.url),
 new URL('./vivarium/rel64.wav',import.meta.url),new URL('./vivarium/rel76.wav',import.meta.url)].map((url,i)=>({name:'Marteau · Do '+(2+i),tag:'Relâchement · MIDI '+(36+i*12),url:url.href})),
 {name:'Pédale enfoncée',tag:'Mécanique · appui',url:new URL('./vivarium/pedalD1.wav',import.meta.url).href},
 {name:'Pédale relevée',tag:'Mécanique · retour',url:new URL('./vivarium/pedalU1.wav',import.meta.url).href}
]
let pending:Promise<AudioBuffer[]>|undefined
let decoded:AudioBuffer[]=[]
export function prepareBank(c:BaseAudioContext){
 return pending??=Promise.all(library.map(async s=>{
  const r=await fetch(s.url)
  if(!r.ok)throw Error(s.name)
  return c.decodeAudioData(await r.arrayBuffer())
 })).then(b=>decoded=b).catch(()=>{pending=undefined;throw Error('Vivarium indisponible. Recharge la banque de sons.')})
}
export function nearest(mask:number,n:number){
 let best=-1,distance=Infinity
 for(let i=3;i<=8;i++){
  const d=Math.abs(n-36-(i-3)*12)
  if(mask&(1<<i)&&d<distance){best=i;distance=d}
 }
 return best
}
export class Habitat{
 mask:number
 index=0
 lastHome=-Infinity
 lastKey=-Infinity
 notes=new Map<number,number>()
 voices:(GainNode|undefined)[]=[]
 constructor(mask:number){this.mask=mask}
 stop(t:number){
  for(const g of this.voices)g?.gain.setTargetAtTime(0,t,.012)
  this.voices=[];this.notes.clear()
 }
 play(bus:GainNode,i:number,t:number,amp:number,pan:number,rate=1){
  if(i<0||!(this.mask&(1<<i))||!decoded[i])return
  const c=bus.context,src=c.createBufferSource(),g=c.createGain(),p=c.createStereoPanner()
  const lane=i<3?0:1
  this.voices[lane]?.gain.setTargetAtTime(0,t,.014)
  this.voices[lane]=g
  src.buffer=decoded[i];src.playbackRate.value=rate
  g.gain.value=amp;p.pan.value=pan
  src.connect(g).connect(p).connect(bus);src.onended=()=>{src.disconnect();g.disconnect();p.disconnect()};src.start(t)
 }
 // A short, windowed fragment of a recorded material, not a new melody.
 sow(bus:GainNode,i:number,n:number,v:number,t:number){
  const b=decoded[i];if(!b||b.duration<=0)return
  const c=bus.context,src=c.createBufferSource(),g=c.createGain(),p=c.createStereoPanner(),filter=c.createBiquadFilter()
  const k=this.index,rate=.55+.12*(k%4),length=Math.min(b.duration,.12+.07*(k%4))
  const offset=Math.max(0,b.duration-length)*((k*0.61803398875)%1)
  const mtr=typeof b.getChannelData==='function'?measureMaterial(b,Math.floor(offset*b.sampleRate),Math.ceil(length*b.sampleRate)):null
  const duration=length/rate,amp=.065*(.35+.65*v/127)*(mtr?materialGain(mtr.rms,mtr.peak,.18):1)
  src.buffer=b;src.playbackRate.value=rate
  filter.type='lowpass';filter.frequency.value=1800+v*22
  p.pan.value=Math.sin(k*2.399)*.82
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+duration*.24);g.gain.linearRampToValueAtTime(0,t+duration)
  src.connect(filter).connect(g).connect(p).connect(bus)
  src.onended=()=>{src.disconnect();filter.disconnect();g.disconnect();p.disconnect()}
  src.start(t,offset,length)
 }
 attack(bus:GainNode,n:number,v:number,t:number,allowed:boolean,tonal:boolean){
  this.notes.set(n,v)
  if(!tonal)this.voices[0]?.gain.setTargetAtTime(0,t,.028)
  if(!allowed||t-this.lastHome<1.6)return
  const pool=[0,1,2].filter(i=>(this.mask&(1<<i))&&(i!==2||tonal&&t-this.lastHome>3))
  if(!pool.length)return
  const i=pool[this.index++%pool.length]
  this.lastHome=t
  this.sow(bus,i,n,v,t)
  if(v<85&&pool.length>1)this.sow(bus,pool[this.index%pool.length],n,v,t+.18)
 }
 release(bus:GainNode,n:number,t:number){
  const v=this.notes.get(n)
  this.notes.delete(n)
  if(!v||t-this.lastKey<.14)return
  const i=nearest(this.mask,n)
  if(i<0)return
  this.lastKey=t
  this.play(bus,i,t,.11+.08*v/127,Math.max(-.36,Math.min(.36,(n-60)/110)))
 }
 pedal(bus:GainNode,down:boolean,t:number){
  this.play(bus,down?9:10,t,.14,0)
 }
}

