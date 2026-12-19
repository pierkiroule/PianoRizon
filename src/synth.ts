import {Resonator,names} from './resonance.mjs'
import processor from './resonance.mjs?url&no-inline'
import type {PCM} from './edition'
import type {Event} from './score'
export {names}
let reference=440
export function tune(hz:number){if(!Number.isFinite(hz))return;reference=Math.max(415,Math.min(466,hz));send('tuning',{hz:reference})}
let node:AudioWorkletNode|undefined
let loading:Promise<void>|undefined
export async function prepare(c:AudioContext){
 if(node?.context===c)return
 if(!c.audioWorklet)throw Error('AudioWorklet indisponible')
 loading??=c.audioWorklet.addModule(processor).catch(error=>{loading=undefined;throw error})
 await loading
 if(!node){
  node=new AudioWorkletNode(c,'orizon-resonance',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]})
  node.connect(c.destination)
  send('tuning',{hz:reference})
 }
}
function command(e:Event){
 return e.kind==='setting'?{kind:e.kind,patch:e.morph.resonance,mix:e.morph.resonance==null?0:e.mix}:e
}
export function event(e:Event){node?.port.postMessage(command(e))}
export function send(kind:string,data={}){node?.port.postMessage({kind,...data})}
export function configure(patch:number|undefined,mix:number){send('setting',{patch:patch,mix:patch==null?0:mix})}
export const used=(events:Event[])=>events.some(e=>e.kind==='setting'&&e.morph.resonance!=null)
export async function render(raw:PCM,events:Event[],signal:AbortSignal):Promise<PCM>{
 if(!used(events))return raw
 const dsp=new Resonator(raw.rate)
 dsp.message({kind:'tuning',hz:reference})
 const l=raw.channels[0].slice(),r=(raw.channels[1]??raw.channels[0]).slice()
 let pos=0,peak=0,next=raw.rate
 for(const e of [...events,null]){
  const stop=e?Math.min(raw.frames,Math.round((.2+e.t/1000)*raw.rate)):raw.frames
  while(pos<stop){
   signal.throwIfAborted()
   const to=Math.min(stop,pos+8192)
   dsp.render(l,r,pos,to,true)
   for(;pos<to;pos++)peak=Math.max(peak,Math.abs(l[pos]),Math.abs(r[pos]))
   if(pos>=next){await new Promise(resolve=>setTimeout(resolve,0));next+=raw.rate}
  }
  if(e)dsp.message(command(e))
 }
 if(peak>.98)for(let i=0;i<pos;i++){l[i]*=.98/peak;r[i]*=.98/peak}
 return {...raw,channels:[l,r],peak:Math.min(.98,peak),pianoOnly:false}
}
