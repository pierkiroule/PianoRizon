import {captureEdition,discoverInputs,type PCM} from './edition'
import {isolatedCapture} from './air'
import {sequence,type Clip} from './score'
import {playEvents} from './transport'
import {matchingAudio,matchingOutput} from './studioRoute'
export async function nativeStudioCapture(clip:Clip,input:MIDIInput|null,access:MIDIAccess|null,channel:number,signal:AbortSignal,onStatus:(s:string)=>void):Promise<PCM|undefined>{
 if(!input||!access||input.state!=='connected'||clip.duration>180000)return
 const output=matchingOutput(input,[...access.outputs.values()].filter(p=>p.state==='connected'))
 if(!output)return
 const devices=await discoverInputs(true).catch(()=>[])
 signal.throwIfAborted()
 const audio=matchingAudio(input,devices)
 if(!audio)return
 const opened=output.connection==='open',ch=channel&15,held=new Set<number>()
 const send=(msg:number[])=>{if(output.state!=='connected')throw Error('Piano débranché pendant la capture.');output.send(msg)}
 const release=()=>{try{for(const n of held)send([128+ch,n,0]);send([176+ch,64,0]);held.clear()}catch{}}
 try{
  await output.open();signal.throwIfAborted()
  onStatus('Enregistrement du vrai piano · réécoute de la prise…')
  const pcm=await isolatedCapture(()=>captureEdition(audio.deviceId,()=>playEvents(sequence([clip]),e=>{
   if(e.kind==='on'){send([144+ch,e.n,e.v]);held.add(e.n)}
   if(e.kind==='off'){send([128+ch,e.n,0]);held.delete(e.n)}
   if(e.kind==='pedal')send([176+ch,64,e.on?127:0])
   if(e.kind==='boundary')release()
  },signal),signal,3500,true))
  signal.throwIfAborted()
  if(pcm.peak>=.995)throw Error('Capture saturée')
  return pcm
 }finally{release();if(!opened)await output.close().catch(()=>{})}
}
