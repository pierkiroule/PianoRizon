import type {Morph} from './morph'
import type {Clip} from './score'
import {sequence} from './score'
import type {PCM} from './edition'
import {pianoMix} from './air'
import {renderMaster,MASTER_PRESETS} from './mastering'

import {keyPan} from './performance'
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
  private room:GainNode
  private output:GainNode
  constructor(private c:BaseAudioContext, private zones:Zone[]=[], private full=false){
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
    const amount=mix*(m.presence??.65)
    if(amount<.015)return
    const osc=this.c.createOscillator(),g=this.c.createGain(),pan=this.c.createStereoPanner()
    const offset=m.octave&&m.octave<0?-12:12
    osc.frequency.value=440*2**((Math.max(21,Math.min(108,n+offset))-69)/12)
    pan.pan.value=keyPan(n,.8)
    const len=.55+2.2*m.reverb/127
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.024*amount*(v/127)**.9,t+.07);g.gain.exponentialRampToValueAtTime(.00001,t+len)
    osc.connect(g).connect(pan).connect(this.room);osc.start(t);osc.stop(t+len+.03)
    osc.onended=()=>{osc.disconnect();g.disconnect();pan.disconnect()}
  }
  off(n:number,t:number,force=false){const voice=this.voices.get(n);if(!voice)return;voice.held=false;this.voices.delete(n);if(this.pedal&&!force)this.sustained.add(voice);else voice.release(t)}
  sustain(on:boolean,t:number){this.pedal=on;if(!on){for(const voice of this.sustained)voice.release(t);this.sustained.clear()}}
  reset(t=this.c.currentTime){this.sustain(false,t);for(const n of this.voices.keys())this.off(n,t,true)}
  dispose(){this.reset();this.output.disconnect()}
}
export async function renderTake(clip:Clip,signal:AbortSignal){
  signal.throwIfAborted()
  const rate=48000,frames=Math.ceil((clip.duration/1000+3.8)*rate)
  const c=new OfflineAudioContext(2,frames,rate),zones=await preparePiano(c)
  const piano=new ResonantPiano(c,zones,true),events=sequence([clip])
  let m=clip.settings[0].morph,mix=clip.settings[0].mix
  for(const e of events){
    const t=.2+e.t/1000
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
  const raw:PCM={channels,rate,frames,peak,pianoOnly:true}
  const composite=await pianoMix(raw,events,true);signal.throwIfAborted()
  return renderMaster(composite,MASTER_PRESETS.Naturel,signal,events)
}
