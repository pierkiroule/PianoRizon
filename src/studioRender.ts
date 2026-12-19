import type {Clip} from './score'
import {sequence} from './score'
import type {PCM} from './edition'
import {renderPianoLayer} from './instrument'
import {pianoMix,usesAir} from './air'
import {renderMaster,MASTER_PRESETS} from './mastering'
import {masterLevel} from './scene'
import {balanceStems,type StudioMode} from './studioMix'
import {inspectAudio} from './quality'

export type StudioSource={id:string;kind:'Piano capturé'|'Piano de studio'|'Ancienne capture mixée';piano:PCM;resonance?:PCM;air?:PCM}
function empty(p:PCM):PCM{return {channels:[new Float32Array(p.frames),new Float32Array(p.frames)],rate:p.rate,frames:p.frames,peak:0}}
export async function studioSource(clip:Clip,raw:PCM|undefined,signal:AbortSignal):Promise<StudioSource>{
 signal.throwIfAborted()
 if(raw&&raw.peak>=.995)throw Error('La capture d’origine est saturée. Un nouveau rendu est nécessaire.')
 const piano=raw??await renderPianoLayer(clip,signal,true,false)
 return {id:clip.id,kind:!raw?'Piano de studio':raw.pianoOnly?'Piano capturé':'Ancienne capture mixée',piano}
}
async function resample(p:PCM,signal:AbortSignal):Promise<PCM>{
 if(p.rate===48000)return p
 const frames=Math.ceil(p.frames*48000/p.rate),ctx=new OfflineAudioContext(p.channels.length,frames,48000)
 const buffer=ctx.createBuffer(p.channels.length,p.frames,p.rate)
 p.channels.forEach((v,i)=>buffer.copyToChannel(v,i))
 const src=ctx.createBufferSource();src.buffer=buffer;src.connect(ctx.destination);src.start()
 const out=await ctx.startRendering();signal.throwIfAborted()
 const channels=Array.from({length:out.numberOfChannels},(_,i)=>out.getChannelData(i));let peak=0
 for(const ch of channels)for(const x of ch)peak=Math.max(peak,Math.abs(x))
 return {...p,channels,frames,rate:48000,peak}
}
export async function studioVariant(source:StudioSource,clip:Clip,mode:StudioMode,signal:AbortSignal):Promise<PCM>{
 signal.throwIfAborted()
 let piano=await resample(source.piano,signal)
 source.piano=piano
 const events=sequence([clip]),isLegacy=source.kind==='Ancienne capture mixée'
 if(!isLegacy&&mode!=='Naturel'){
  source.resonance??=await renderPianoLayer(clip,signal,false,true,piano.rate,piano.frames)
  source.air??=usesAir(events)?await pianoMix(empty(piano),events,true):empty(piano)
 }
 signal.throwIfAborted()
 const mono=piano.channels.length===1
 const raw=mode==='Naturel'||isLegacy?piano:balanceStems(piano,source.resonance!,source.air!,mode)
 const image=inspectAudio(raw.channels).image
 const width=image==='Phase à vérifier'?77:mode==='Immersif'?112:100
 const settings={...MASTER_PRESETS.Naturel,warmth:mode==='Immersif'?.7:0,air:mode==='Immersif'?1.25:0,
  width,space:mode==='Immersif'?9:mono?4:0,dynamics:mode==='Immersif'?28:12,level:-20,spatial:mono||mode==='Immersif'}
 let pcm=await renderMaster(raw,settings,signal,events)
 // The worker performs the K-weighted gated loudness measurement, 4x true-peak
 // reconstruction, linked gain normalization and mono compatibility check.
 pcm=await masterLevel(pcm,signal)
 if((pcm.analysis?.monoLoss??0)<-4){
  const [l,r]=pcm.channels
  if(r)for(let i=0;i<pcm.frames;i++){const m=(l[i]+r[i])*.5,d=(l[i]-r[i])*.30;l[i]=m+d;r[i]=m-d}
  pcm=await masterLevel(pcm,signal)
 }
 if(pcm.channels.length!==2||pcm.rate!==48000||!pcm.analysis||pcm.analysis.tp> -1.45||pcm.analysis.monoLoss< -4)throw Error('Rendu non conforme : image stéréo ou niveau à vérifier.')
 return pcm
}
