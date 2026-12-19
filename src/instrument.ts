import type {Morph} from './morph'
import type {Clip} from './score'
import {sequence} from './score'
import type {PCM} from './edition'
import {pianoMix} from './air'
import {renderMaster,MASTER_PRESETS} from './mastering'

import {keyPan} from './performance'
import {responsePlan,octaveNote} from './horizons'
type Zone={lo:number;hi:number;root:number;start:number;end:number;buffer:AudioBuffer}
let bank:Promise<Zone[]>|undefined
export function preparePiano(c:BaseAudioContext){
  bank??=Promise.all(['kw.json','kw.bin'].map(async name=>{
    const response=await fetch(import.meta.env.BASE_URL+'explorer/'+name)
    if(!response.ok)throw Error('Piano de studio indisponible. Réessaie avec une connexion Internet.')
    return name.endsWith('json')?response.json():response.arrayBuffer()
  })).then(async ([map,bytes])=>Promise.all((map as number[][]).map(async ([lo,hi,root,start,end,pos,size])=>({
    lo,hi,root,start:start/44100,end:(end+1)/44100,
    buffer:await c.decodeAudioData((bytes as ArrayBuffer).slice(pos,pos+size))
  })))).catch(e=>{bank=undefined;throw e})
  return bank
}

type Voice={release:(t:number)=>void;held:boolean}
export class ResonantPiano {
  private voices=new Map<number,Voice>()
  private sustained=new Set<Voice>()
  private pedal=false
  private last=-Infinity
  private density=0
  private responses=new Set<{osc:OscillatorNode;gain:GainNode;started:number}>()
  private room:GainNode
  private output:GainNode
  constructor(private c:BaseAudioContext, private zones:Zone[]=[], private full=false,private resonance=true){
    this.output=c.createGain();this.output.gain.value=.65
    this.output.connect(c.destination)
    const ir=c.createBuffer(2,Math.round(c.sampleRate*2.7),c.sampleRate),verb=c.createConvolver()
    let seed=414
    for(let k=0;k<2;k++){const a=ir.getChannelData(k);for(let i=0;i<a.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;a[i]=(seed/2147483648-1)*Math.pow(1-i/a.length,3)*Math.min(1,i/300)}}
    verb.buffer=ir;this.room=c.createGain();this.room.connect(verb).connect(this.output)
  }
  on(n:number,v:number,t:number,m:Morph,mix:number){
    this.off(n,t,true)
    // Keep the physical piano untouched. The extra layer occupies a higher,
    // quiet register and the studio adds the sampled fundamental.
    const zone=this.zones.find(z=>n>=z.lo&&n<=z.hi)
    if(this.full&&zone){
      const src=this.c.createBufferSource(),g=this.c.createGain(),pan=this.c.createStereoPanner(),tone=this.c.createBiquadFilter(),wet=this.c.createGain()
      src.buffer=zone.buffer;src.playbackRate.value=2**((n-zone.root)/12)
      if(zone.end>zone.start&&zone.end<=zone.buffer.duration){src.loop=true;src.loopStart=zone.start;src.loopEnd=zone.end}
      tone.type='lowpass';tone.frequency.value=1800+10000*(1-mix+mix*m.brightness/127)*(.45+.55*v/127)
      pan.pan.value=keyPan(n);wet.gain.value=.12+mix*m.reverb/127*.32
      src.connect(tone).connect(g).connect(pan).connect(this.output);pan.connect(wet).connect(this.room)
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.42*(v/127)**1.5,t+.006)
      g.gain.setTargetAtTime(0,t+.006,5.5)
      src.start(t);src.stop(t+35)
      let stopped=false
      const voice:Voice={held:true,release:at=>{if(stopped)return;stopped=true;g.gain.cancelScheduledValues(at);g.gain.setTargetAtTime(0,at,.13+mix*m.release*.12);try{src.stop(at+1.6)}catch{}}}
      src.onended=()=>{src.disconnect();tone.disconnect();g.disconnect();pan.disconnect();wet.disconnect();this.sustained.delete(voice);if(this.voices.get(n)===voice)this.voices.delete(n)}
      this.voices.set(n,voice)
    }
    if(!this.resonance)return
    const amount=mix*(m.presence??.65)
    if(amount<.015)return
    const gap=t-this.last;this.last=t;this.density=this.density*Math.exp(-gap/.6)+1
    for(const reply of responsePlan(m.horizonKind,n,v,gap,this.density,m.reverb,m.octave)){
      const osc=this.c.createOscillator(),g=this.c.createGain(),pan=this.c.createStereoPanner(),near=this.c.createGain()
      const start=t+reply.delay,len=Math.max(reply.length,reply.attack+.12)
      const target=octaveNote(n,reply.offset)
      osc.type=reply.type;osc.frequency.value=440*2**((target-69)/12)
      pan.pan.value=Math.max(-.85,Math.min(.85,keyPan(n,.8)+reply.side))
      g.gain.setValueAtTime(0,start)
      g.gain.linearRampToValueAtTime(Math.max(.00002,reply.gain*amount*(v/127)**.8),start+reply.attack)
      g.gain.exponentialRampToValueAtTime(.00001,start+len)
      osc.connect(g).connect(pan).connect(this.room);near.gain.value=.28;pan.connect(near).connect(this.output)
      const voice={osc,gain:g,started:start};this.responses.add(voice)
      osc.start(start);osc.stop(start+len+.03)
      osc.onended=()=>{this.responses.delete(voice);osc.disconnect();g.disconnect();pan.disconnect();near.disconnect()}
    }
  }
  off(n:number,t:number,force=false){const voice=this.voices.get(n);if(!voice)return;voice.held=false;this.voices.delete(n);if(this.pedal&&!force)this.sustained.add(voice);else voice.release(t)}
  sustain(on:boolean,t:number){this.pedal=on;if(!on){for(const voice of this.sustained)voice.release(t);this.sustained.clear()}}
  reset(t=this.c.currentTime){this.sustain(false,t);for(const n of this.voices.keys())this.off(n,t,true);this.last=-Infinity;this.density=0;if(!this.full&&this.c instanceof AudioContext){for(const r of this.responses){try{r.gain.gain.cancelScheduledValues(t);r.gain.gain.setTargetAtTime(0,t,.015);r.osc.stop(Math.max(t+.06,r.started+.01))}catch{}}}}
  dispose(){this.reset();this.output.disconnect()}
}
// Render piano and resonances independently on the same timeline; the studio
// can balance these plus the atmosphere without changing the performance.
export async function renderPianoLayer(clip:Clip,signal:AbortSignal,full:boolean,resonance:boolean,rate=48000,frames=Math.ceil((clip.duration/1000+3.8)*rate)):Promise<PCM>{
  signal.throwIfAborted()
  const c=new OfflineAudioContext(2,frames,rate),zones=full?await preparePiano(c):[]
  const piano=new ResonantPiano(c,zones,full,resonance),events=sequence([clip])
  let m=clip.settings[0].morph,mix=clip.settings[0].mix
  for(const e of events){
    const t=.2+e.t/1000
    if(t>=frames/rate)break
    if(e.kind==='setting'){m=e.morph;mix=e.mix}
    if(e.kind==='on')piano.on(e.n,e.v,t,m,mix)
    if(e.kind==='off')piano.off(e.n,t)
    if(e.kind==='pedal')piano.sustain(e.on,t)
    if(e.kind==='boundary')piano.reset(t)
  }
  const b=await c.startRendering();signal.throwIfAborted()
  const channels=[b.getChannelData(0),b.getChannelData(1)];let peak=0
  for(const ch of channels)for(const x of ch)peak=Math.max(peak,Math.abs(x))
  if(peak>.9){for(const ch of channels)for(let i=0;i<ch.length;i++)ch[i]*=.9/peak;peak=.9}
  return {channels,rate,frames,peak,pianoOnly:full&&!resonance}
}
export async function renderTake(clip:Clip,signal:AbortSignal){
  const raw=await renderPianoLayer(clip,signal,true,true)
  const composite=await pianoMix(raw,sequence([clip]),true);signal.throwIfAborted()
  return renderMaster(composite,MASTER_PRESETS.Naturel,signal,sequence([clip]))
}
