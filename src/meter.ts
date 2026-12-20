// K weighting, 400 ms windows at 75% overlap, absolute and relative gates.
function filter(rate:number,shelf:boolean){
 const k=Math.tan(Math.PI*(shelf?1681.974450955533:38.13547087602444)/rate)
 const q=shelf?.7071752369554196:.5003270373238773
 const d=1+k/q+k*k,h=10**(3.999843853973347/20),b=h**.4996667741545416
 const b0=shelf?(h+b*k/q+k*k)/d:1,b1=shelf?2*(k*k-h)/d:-2,b2=shelf?(h-b*k/q+k*k)/d:1
 const a1=2*(k*k-1)/d,a2=(1-k/q+k*k)/d
 let z1=0,z2=0
 return (x:number)=>{const y=b0*x+z1;z1=b1*x-a1*y+z2;z2=b2*x-a2*y;return y}
}
const db=(x:number)=>10*Math.log10(Math.max(1e-14,x))
export function integrated(channels:Float32Array[],rate:number){
 const hop=Math.round(rate/10),n=channels[0].length
 const blocks=new Float64Array(Math.max(4,Math.floor(n/hop)))
 for(const ch of channels){
  const high=filter(rate,true),low=filter(rate,false)
  for(let i=0;i<Math.min(n,blocks.length*hop);i++){
   const x=low(high(ch[i]));blocks[Math.floor(i/hop)]+=x*x/(4*hop)
  }
 }
 function gate(threshold:number){
  let sum=0,count=0
  for(let i=3;i<blocks.length;i++){
   const power=blocks[i]+blocks[i-1]+blocks[i-2]+blocks[i-3]
   if(db(power)-.691>threshold){sum+=power;count++}
  }
  return count?db(sum/count)-.691:-Infinity
 }
 return gate(Math.max(-70,gate(-70)-10))
}
// Fractional-delay FIR at the three intermediate phases of a 4x signal.
const kernels=[.25,.5,.75].map(offset=>{
 const a=Float64Array.from({length:24},(_,j)=>{
  const t=j-11-offset
  return Math.sin(Math.PI*t)/(Math.PI*t)*(.42+.5*Math.cos(Math.PI*t/12)+.08*Math.cos(Math.PI*t/6))
 })
 const sum=a.reduce((s,v)=>s+v,0)
 return a.map(x=>x/sum)
})
export function truePeak(channels:Float32Array[]){
 let peak=0
 for(const x of channels){
  for(let i=0;i<x.length;i++){
   if(!Number.isFinite(x[i]))throw Error('Signal audio invalide')
   peak=Math.max(peak,Math.abs(x[i]))
  }
  const [a,b,c]=kernels
  for(let i=-1;i<x.length;i++){
   let l=0,m=0,r=0
   const from=Math.max(0,11-i),end=Math.min(24,x.length+11-i)
   for(let j=from;j<end;j++){
    const v=x[i+j-11];l+=a[j]*v;m+=b[j]*v;r+=c[j]*v
   }
   peak=Math.max(peak,Math.abs(l),Math.abs(m),Math.abs(r))
  }
 }
 return peak
}
export function finalize(channels:Float32Array[],rate:number,target=-16){
 const start=integrated(channels,rate)
 if(!Number.isFinite(start))throw Error('Signal trop faible pour mesurer le niveau intégré.')
 // Preserve dynamics. The peak ceiling takes precedence over loudness.
 const measuredPeak=truePeak(channels)
 const gain=Math.min(10**(Math.min(12,target-start)/20),10**(-1.6/20)/measuredPeak)
 let peak=0,energy=0,mono=0
 const [l,r=l]=channels
 for(let i=0;i<l.length;i++){
  const a=l[i]*=gain,b=r===l?a:r[i]*=gain
  peak=Math.max(peak,Math.abs(a),Math.abs(b))
  energy+=a*a+b*b;mono+=(a+b)**2
 }
 return {channels,rate,frames:l.length,peak,analysis:{lufs:integrated(channels,rate),tp:2*db(measuredPeak*gain),monoLoss:db(mono/(2*energy))}}
}
