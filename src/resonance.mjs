// One DSP shared by the worklet and the offline renderer. Time in seconds.
const table=Float32Array.from({length:8192},(_,i)=>Math.sin(Math.PI*i/4096))
const sin=p=>table[(p*8192)&8191]
export const names=['Velours','Boréal','Cristal','Abysses','Opaline','Poussière','Éther','Luciole','Mémoire','Pulsar','Nébuleuse','Sillage']
const attacks=[.22,.42,.045,.14,.29,.12,.58,.23,.36,.065,.49,.18]
const tails=[.64,1.3,1.45,.84,1.6,.65,2.1,1.3,1.65,.48,1.7,.84]
export class Resonator {
 constructor(rate){
  this.rate=rate
  this.reference=440
  this.voices=[]
  this.depth=this.target=this.patch=0
  this.pedal=false
  this.balance=1
  this.balanceSlew=1-Math.exp(-1/(rate*.12))
  this.slew=1-Math.exp(-1/(rate*.018))
 }
 message(e){
  const a=this.voices
  if(e.kind==='tuning'){if(Number.isFinite(e.hz))this.reference=Math.max(415,Math.min(466,e.hz));return}
  if(e.kind==='reset'){this.enabled=false;a.length=0;this.pedal=false;this.depth=this.target=0;return}
  if(e.kind==='setting'){this.patch=e.patch;this.enabled=e.patch!=null;this.target=.38*Math.sqrt(Math.min(1,Math.max(0,e.mix)));return}
  if(e.kind==='pedal'){this.pedal=e.on;return}
  if(e.kind==='boundary'){this.pedal=false;for(const x of a)x.down=false;return}
  if(e.kind==='off'){for(const x of a)if(x.n===e.n)x.down=false;return}
  if(e.kind!=='on'||!this.enabled||e.n<21||e.n>108)return
  const n=e.n,k=this.patch,v=Math.max(.01,Math.min(1,e.v/127))
  const f=this.reference*2**((n-69)/12),pan=.29*Math.sin(n*2.39)+.18*(n-60)/48
  for(const x of a){
   if(x.n===n){x.down=false;x.stolen=true}
   else if(!x.stolen&&[0,5,7].includes(Math.abs(x.n-n)%12))x.bloom=Math.min(.15,x.bloom+.055*v)
  }
  if(a.length>=16){
   let i=0
   for(let j=1;j<a.length;j++)if(a[j].amp*a[j].decay+(a[j].down?1:0)<a[i].amp*a[i].decay+(a[i].down?1:0))i=j
   a.splice(i,1)
  }
  const pitch=f*(k===3&&n>33?.5:1)
  a.push({n,k,v,age:0,amp:0,down:true,decay:1,bloom:0,stolen:false,
   warm:Math.min(.83,.16+pitch/2700),step:pitch/this.rate,phase:0,wide:0,h:pitch*4<this.rate*.44?1:0,
   attack:1-Math.exp(-2/(Math.min(.16,attacks[k])*this.rate)),release:Math.exp(-8/(tails[k]*this.rate)),
   gain:(.036+.098*v)*Math.min(1,Math.sqrt(1500/f)),l:Math.sqrt(.5-pan),r:Math.sqrt(.5+pan)})
 }
 render(l,r,start=0,end=l.length,add=false){
  const a=this.voices,dt=1/this.rate
  for(let i=start;i<end;i++){
   this.depth+=(this.target-this.depth)*this.slew
   let left=0,right=0
   for(let j=a.length-1;j>=0;j--){
    const x=a[j],k=x.k,t=x.age,p=x.phase,q=x.wide,h=x.h
    if(x.stolen||t>16)x.decay*=.995
    else if(!x.down&&!this.pedal)x.decay*=x.release
    if(x.decay<.0002){a.splice(j,1);continue}
    x.amp+=(1-x.amp)*x.attack
    x.age+=dt;x.phase+=x.step;x.wide+=x.step*(1.002+.001*sin(t*.27))
    const b=sin(p),w=sin(q),o=sin(2*p),slow=sin(.23*t+x.n*.17)
    let y
    switch(k){
     case 0:y=.7*b+.23*w+.07*o;break
     case 1:y=.36*(b+w)+.28*sin(2*q+.15*slow);break
     case 2:y=(.52*o+.32*h*sin(3.008*p)+.16*h*sin(4*q))/(1+1.6*t);break
     case 3:y=.74*b+.2*o+.06*sin(3*q);break
     case 4:y=(.42*b+.32*w+.16*o+.1*h*sin(3*q))*(.87+.13*sin(5*t));break
     case 5:y=.5*o*(.5+.5*sin(t*9.3+x.n))+.5*w*(.5+.5*sin(t*13.7));break
     case 6:y=.32*b+.28*w+.2*o+.2*h*sin(3*q+.11*slow);break
     case 7:y=(.6*o+.4*h*sin(3*p))*(.5+.5*sin(2.4*t+x.n));break
     case 8:y=(.55*b+.45*w)*(.55+.45*sin(t*1.35-.18));break
     case 9:y=sin(p+.16*h*x.v*o)*(.52+.48*sin(4*t));break
     case 10:y=.43*(b+w)+.14*h*sin(3*p+.28*slow);break
     default:y=.42*w+.38*o+.2*h*sin(3.002*p)
    }
    // The first partial fades into the slow envelope, even after a short key press.
    const early=Math.min(1,t/.012)*(1-x.amp)
    const shape=x.amp+.74*early
    const s=t===0?0:((y*(1-x.warm)+b*x.warm)*shape+(x.bloom+.045*early)*o)*x.decay*x.gain/(1+.64*t)
    x.bloom*=1-3*dt
    left+=s*x.l;right+=s*x.r
   }
   // Smooth density compensation, shared by live and offline rendering.
   const desired=1/Math.sqrt(1+.65*Math.max(0,a.length-1))
   this.balance+=(desired-this.balance)*this.balanceSlew
   const gain=this.depth*this.balance*1.18/Math.sqrt(1+.25*a.length)
   left*=gain;right*=gain
   l[i]=(add?l[i]:0)+left/(1+Math.abs(left))
   r[i]=(add?r[i]:0)+right/(1+Math.abs(right))
  }
 }
}
if(typeof registerProcessor==='function'){
 class Choir extends AudioWorkletProcessor{
  constructor(){super();this.dsp=new Resonator(sampleRate);this.port.onmessage=e=>this.dsp.message(e.data)}
  process(_,outputs){this.dsp.render(outputs[0][0],outputs[0][1]);return true}
 }
 registerProcessor('orizon-resonance',Choir)
}
