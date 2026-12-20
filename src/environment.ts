// Original, synthetic stereo soundscapes. No sampled music, no notes, and no
// third-party environmental recording is presented as an authentic recording.
export const ENVIRONMENTS=[
 {id:0,label:'Silence'},{id:18,label:'Vinyle'},{id:19,label:'Pluie'},{id:20,label:'Mer'},
 {id:21,label:'Forêt · vent'},{id:22,label:'Feu de cheminée'},{id:4,label:'Mes sons'}
] as const;
export const isEnvironment=(id:number)=>id>=18&&id<=22;
export function environmentBuffer(c:BaseAudioContext,id:number,seed=2147){
 const rate=22050,n=rate*12,b=c.createBuffer(2,n,rate);
 for(let k=0;k<2;k++){
  const a=b.getChannelData(k);let state=(seed+k*317+id*173)>>>0,lp=0,slow=0,deep=0,crackle=0;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2147483648-1);
  for(let i=0;i<n;i++){
   const t=i/rate,x=rand();lp+=.14*(x-lp);slow+=.018*(lp-slow);deep+=.002*(slow-deep);
   const phase=2*Math.PI*t/12;let y=0;
   if(id===18){if(rand()>.9991)crackle=rand()*.45;crackle*=.81;y=.085*(x-lp)+.12*slow+crackle;}
   if(id===19){if(rand()>.993)crackle=rand()*.30;crackle*=.75;y=.25*lp+.07*(x-lp)+crackle;}
   if(id===20){const wave=.40+.32*Math.sin(phase*3+.4)+.13*Math.sin(phase*5+k*.25);y=(1.9*slow+3.1*deep+.06*lp)*wave;}
   if(id===21){const wind=.53+.25*Math.sin(phase*2+.8*k)+.20*Math.cos(phase*5);y=(2.8*slow+5*deep)*wind;}
   if(id===22){if(rand()>.9987)crackle=rand()*.85;crackle*=.94;y=1.6*deep+.13*lp+crackle*(.45+.35*x);}
   a[i]=Math.tanh(y)*.44;
  }
  // Seamless wrap: blend into the first 90 ms rather than introduce a click.
  const blend=Math.round(rate*.09);
  for(let i=0;i<blend;i++){const x=i/blend,j=n-blend+i;a[j]=a[j]*(1-x)+a[i]*x;}
  // Last and first samples are identical; use the end of the blended section as loop start.
 }
 return b;
}
