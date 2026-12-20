import {openPianoInput} from './usbCapture.ts';
import {reliefInputs} from './usbPiano.ts';
import {inspectAudio,verifyStereo} from './quality.ts';
import {delay} from './transport';
export type PCM={replayOffsetMs?:number;registers?:string[];analysis?:{lufs:number;tp:number;monoLoss:number};particles?:{time:number;n:number}[];pianoOnly?:boolean;input?:ReturnType<typeof verifyStereo>;rate:number;channels:Float32Array[];frames:number;peak:number};
export function wav24(pcm:PCM):Blob{
 const n=pcm.channels.length,bytes=pcm.frames*n*3,buffer=new ArrayBuffer(44+bytes),v=new DataView(buffer);
 const tag=(at:number,s:string)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));};
 tag(0,'RIFF');v.setUint32(4,36+bytes,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,n,true);v.setUint32(24,pcm.rate,true);v.setUint32(28,pcm.rate*n*3,true);v.setUint16(32,n*3,true);v.setUint16(34,24,true);tag(36,'data');v.setUint32(40,bytes,true);
 let pos=44;for(let i=0;i<pcm.frames;i++)for(const ch of pcm.channels){const x=Math.max(-1,Math.min(1,Number.isFinite(ch[i])?ch[i]:0));const a=Math.max(-8388608,Math.min(8388607,Math.round(x*(x<0?8388608:8388607)+(pcm.analysis?Math.random()-Math.random():0))));v.setUint8(pos++,a&255);v.setUint8(pos++,(a>>8)&255);v.setUint8(pos++,(a>>16)&255);}
 return new Blob([buffer],{type:'audio/wav'});
}
export async function listInputs(){if((window as any).usbInputs)return (window as any).usbInputs() as MediaDeviceInfo[];if(!navigator.mediaDevices?.enumerateDevices)throw Error('USB Audio indisponible.');return (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'&&d.deviceId&&d.deviceId!=='default'&&d.deviceId!=='communications');}
export async function discoverInputs(askPermission=false){
 let devices=await listInputs();
 if(askPermission&&!(window as any).usbInputs&&!reliefInputs(devices).eligible.length&&(!devices.length||devices.some(d=>!d.label))){
  // Explicit user action only; the browser may require audio-input permission
  // before revealing labels. Never connect this permission probe or store audio.
  const permission=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
  try{devices=await listInputs();}finally{permission.getTracks().forEach(t=>t.stop());}
 }
 return devices;
}
export function download(data:Blob,name:string){if((window as any).savePiano){void (window as any).savePiano(data,name);return}const url=URL.createObjectURL(data);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),4000);}
export async function captureEdition(id:string,replay:()=>Promise<void>,signal:AbortSignal,tail=3500,allowMono=false,diagnostic=false):Promise<PCM>{
 if(!id)throw Error('Choisis explicitement une entrée audio USB.');if(signal.aborted)throw new DOMException('Interrompu','AbortError');
 if(id.startsWith('native-')&&(window as any).readUsb){
  const raw:PCM=await (window as any).readUsb(id,replay,signal,tail)
  const input=inspectAudio(raw.channels)
  if(diagnostic)return {...raw,input}
  if(allowMono&&['Mono','Double mono','Canal manquant'].includes(input.image))
   return {...raw,pianoOnly:true,channels:[raw.channels[input.right>input.left?1:0]],input}
  return {...raw,pianoOnly:true,input:verifyStereo(raw.channels)}
 }
 const c=new AudioContext({latencyHint:'playback'});let stream:MediaStream|null=null;let source:MediaStreamAudioSourceNode|null=null;let node:AudioWorkletNode|null=null;let failure:Error|null=null;let blocks:Float32Array[][]=[];let frames=0,n=0;
 const closed=()=>{failure=new Error('Entrée audio déconnectée.');};
 try{
  await c.resume();if(!c.audioWorklet)throw Error('AudioWorklet indisponible.');
  await c.audioWorklet.addModule(import.meta.env.BASE_URL+'capture.worklet.js');
  stream=await openPianoInput(id,signal);
  const track=stream.getAudioTracks()[0];
  track.addEventListener('ended',closed,{once:true});source=c.createMediaStreamSource(stream);node=new AudioWorkletNode(c,'morpho-capture',{numberOfInputs:1,numberOfOutputs:0,channelCountMode:'max',channelInterpretation:'discrete'});source.connect(node);
  // Terminal capture sink. There is no physical output or monitor path.
  let ack:(()=>void)|null=null;
  node.port.onmessage=e=>{const m=e.data;if(m.type==='format'){n=m.channels;}else if(m.type==='pcm'){if(frames+m.data[0].length>c.sampleRate*190){failure=Error('Limite de capture atteinte.');return;}frames+=m.data[0].length;blocks.push(m.data);}else if(m.type==='error'){failure=Error(m.message);}else if(m.type==='started'||m.type==='stopped'){ack?.();ack=null;}};
  const command=(name:string)=>new Promise<void>((resolve,reject)=>{const timeout=setTimeout(()=>{ack=null;reject(Error('Collecteur audio sans réponse.'));},3000);ack=()=>{clearTimeout(timeout);resolve();};node!.port.postMessage(name);});
  await command('start');const recordStart=performance.now();await delay(200,signal);if(n===1&&!allowMono)throw Error('Entrée mono détectée. Vérifie le périphérique USB ou autorise une prise mono.');const replayOffsetMs=performance.now()-recordStart;await replay();await delay(tail,signal);await command('stop');if(signal.aborted)throw new DOMException('Interrompu','AbortError');if(failure)throw failure;if(!frames||!n)throw Error('Aucun signal PCM capturé.');
  const channels=Array.from({length:n},()=>new Float32Array(frames));let at=0,peak=0;for(const b of blocks){for(let i=0;i<n;i++){channels[i].set(b[i],at);for(const x of b[i]){if(!Number.isFinite(x))throw Error('Échantillon audio invalide.');peak=Math.max(peak,Math.abs(x));}}at+=b[0].length;}blocks=[];if(peak<.00005)throw Error('Capture silencieuse : vérifie que l’entrée USB reçoit le piano.');
  const input=inspectAudio(channels);
  if(diagnostic)return {channels,frames,peak,rate:c.sampleRate,input,replayOffsetMs};
  if(allowMono&&(input.image==='Mono'||input.image==='Double mono'||input.image==='Canal manquant')){
   return {pianoOnly:true,rate:c.sampleRate,replayOffsetMs,channels:[channels[input.image==="Canal manquant"&&input.right>input.left?1:0]],frames,peak,input};
  }
  return {pianoOnly:true,rate:c.sampleRate,replayOffsetMs,channels,frames,peak,input:verifyStereo(channels)};
 }finally{node?.disconnect();source?.disconnect();stream?.getTracks().forEach(t=>t.stop());await c.close().catch(()=>{});}
}



