import {finalize} from './meter.ts'
self.onmessage=({data})=>{
 try{
  const result=finalize(data.channels,data.rate,data.target)
  self.postMessage(result,{transfer:result.channels.map(c=>c.buffer)})
 }catch(err){self.postMessage({error:String(err)})}
}
