(()=>{
 const api=window.PianoAndroid
 if(!api)return
 const access={inputs:new Map(),outputs:new Map()}
 let active='',seq=0,promise,resolveMidi,status=0,bytes=[]
 window.midiReady=(id,ok)=>{if(id===seq)resolveMidi?.(ok)}
 function open(id){
  if(active===id&&promise)return promise
  active=id
  const serial=++seq
  promise=new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>resolveMidi(false),6000)
   resolveMidi=ok=>{
    clearTimeout(timer)
    if(ok)resolve()
    else{active='';promise=null;reject(Error('Connexion MIDI USB impossible'))}
   }
   api.connect(Number(id),serial)
  })
  return promise
 }
 function close(){
  if(active)api.disconnect()
  active='';promise=null;status=0;bytes=[]
  return Promise.resolve()
 }
 window.refreshMidi=()=>{
  const seen=new Set()
  for(const [key,name,manufacturer] of JSON.parse(api.ports())){
   const id=String(key);seen.add(id)
   if(access.inputs.has(id))continue
   const port={id,name,manufacturer,state:'connected',open:()=>open(id),close}
   access.inputs.set(id,{...port,type:'input'})
   access.outputs.set(id,{...port,type:'output',send(d){if(!api.send(d[0],d[1],d[2]??-1))throw Error('MIDI interrompu')}})
  }
  for(const map of [access.inputs,access.outputs])for(const [id,p] of map)if(!seen.has(id)){p.state='disconnected';map.delete(id)}
  access.onstatechange?.()
 }
 window.receiveMidi=(key,data)=>{
  if(String(key)!==active)return
  const port=access.inputs.get(active)
  for(const c of atob(data)){
   const b=c.charCodeAt(0)
   if(b>=248)continue
   if(b>=128){status=b<240?b:0;bytes=[];continue}
   if(!status)continue
   bytes.push(b)
   if(bytes.length===((status&224)===192?1:2)){
    port?.onmidimessage?.({data:new Uint8Array([status,...bytes])})
    bytes=[]
   }
  }
 }
 Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>{refreshMidi();return access}})
 window.usbInputs=()=>JSON.parse(api.inputs()).map(([id,label])=>({deviceId:'native-'+id,label:'USB · '+label,kind:'audioinput'}))
 const wait=(ms,signal)=>new Promise((resolve,reject)=>{
  signal.throwIfAborted();
  const abort=()=>{clearTimeout(timer);reject(new DOMException('Interrompu','AbortError'))};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve()},ms);
  signal.addEventListener('abort',abort,{once:true});
 });
 window.readUsb=async(id,replay,signal,tail)=>{
  if(!api.permission()&&!await new Promise(resolve=>window.permissionDone=resolve))throw Error('Autorise la capture USB dans Android.')
  signal.throwIfAborted()
  const rate=api.record(Number(id.slice(7)))
  if(rate<1)throw Error('Entrée stéréo USB indisponible. Vérifie le câble et ferme les autres applications audio.')
  try{
   const recordStart=performance.now()
   await wait(200,signal)
   signal.throwIfAborted()
   const replayOffsetMs=performance.now()-recordStart
   await replay()
   await wait(tail,signal)
   signal.throwIfAborted()
   const frames=api.finish()
   if(frames<=0)throw Error('Capture USB interrompue.')
   const channels=[new Float32Array(frames),new Float32Array(frames)]
   let peak=0,pos=0
   while(pos<frames){
    signal.throwIfAborted()
    const block=atob(api.chunk())
    if(!block.length||block.length%8)throw Error('Bloc USB incomplet.')
    const samples=new Float32Array(Uint8Array.from(block,c=>c.charCodeAt(0)).buffer)
    for(let i=0;i<samples.length;i+=2){
     channels[0][pos]=samples[i];channels[1][pos++]=samples[i+1]
     peak=Math.max(peak,Math.abs(samples[i]),Math.abs(samples[i+1]))
    }
    if(pos%262144===0)await new Promise(r=>setTimeout(r,0))
   }
   if(!Number.isFinite(peak)||peak<.00005)throw Error('Signal USB silencieux ou invalide.')
   return {rate,frames,channels,peak,replayOffsetMs}
  }finally{api.clear()}
 }
 let saving=false
 window.savePiano=async(blob,name)=>{
  if(saving)return
  saving=true
  try{
   if(!api.save(name,blob.type||'application/octet-stream'))throw Error()
   for(let i=0;i<blob.size;i+=32768){
    const part=await blob.slice(i,i+32768).arrayBuffer()
    if(!api.write(btoa(String.fromCharCode(...new Uint8Array(part)))))throw Error()
   }
   api.commit(true);alert('Enregistré dans Téléchargements · '+name)
  }catch{api.commit(false);alert('Échec de l’enregistrement Android.')}
  finally{saving=false}
 }
})()
