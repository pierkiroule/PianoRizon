// Modest gain correction only, never squash natural transients.
export function materialGain(rms:number,peak:number,target=.14){
 if(!(rms>0)||!(peak>0)||!Number.isFinite(rms)||!Number.isFinite(peak))return 1
 return Math.min(3.2,.85/peak,Math.max(.35,target/rms))
}
export function measureMaterial(b:{numberOfChannels:number;length:number;getChannelData:(n:number)=>Float32Array},start=0,length=b.length-start){
 let e=0,peak=0,n=0
 for(let k=0;k<b.numberOfChannels;k++){
  const a=b.getChannelData(k)
  for(let i=start;i<Math.min(a.length,start+length);i++){const x=a[i];e+=x*x;n++;peak=Math.max(peak,Math.abs(x))}
 }
 return {rms:Math.sqrt(e/Math.max(1,n)),peak}
}
