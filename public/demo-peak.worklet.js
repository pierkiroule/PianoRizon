// One render quantum of lookahead, shared gain for left/right. The previous
// block is attenuated before it reaches the device; no clipping or waveshaping.
export class CleanPeak {
 constructor(rate,ceiling=.75){this.ceiling=ceiling;this.rate=rate;this.pending=[];this.pendingPeak=0;this.gain=1;}
 process(input,output){
  const n=output[0]?.length??0;if(!n)return;
  if(this.pending.length!==output.length||this.pending[0]?.length!==n){
   this.pending=output.map(()=>new Float32Array(n));this.pendingPeak=0;this.gain=1;
  }
  let nextPeak=0;
  for(let k=0;k<output.length;k++){const a=input[k]??input[0];if(a)for(let i=0;i<n;i++)nextPeak=Math.max(nextPeak,Math.abs(a[i]||0));}
  const ceiling=this.ceiling,own=Math.min(1,ceiling/Math.max(1e-12,this.pendingPeak)),next=Math.min(1,ceiling/Math.max(1e-12,nextPeak));
  // The preceding block already anticipates this block. Start and end are
  // both <= its peak bound, with a continuous fade toward the following one.
  const start=Math.min(this.gain,own),target=Math.min(own,next);
  const end=target<start?target:Math.min(target,1-(1-start)*Math.exp(-n/(this.rate*.065)));
  for(let k=0;k<output.length;k++){
   const a=input[k]??input[0],prev=this.pending[k],dest=output[k];
   for(let i=0;i<n;i++){dest[i]=prev[i]*(start+(end-start)*(i+1)/n);prev[i]=a&&Number.isFinite(a[i])?a[i]:0;}
  }
  this.pendingPeak=nextPeak;this.gain=end;
 }
}
if(typeof registerProcessor==='function'){
 class DemoPeakProcessor extends AudioWorkletProcessor{
  constructor(){super();this.limiter=new CleanPeak(sampleRate);}
  process(inputs,outputs){this.limiter.process(inputs[0]??[],outputs[0]??[]);return true;}
 }
 registerProcessor('pianorizon-clean-peak',DemoPeakProcessor);
}
