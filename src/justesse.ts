// One clock in seconds, fed by MIDI live or by the Studio event list.
export class Justesse {
 keys=new Set<number>()
 ringing=new Set<number>()
 down=false
 last=-Infinity
 density=0
 brightness=0
 lastTouch=-Infinity
 lastAir=-Infinity
 pedal(on:boolean){
  this.down=on
  if(!on)this.ringing.clear()
 }
 release(n:number){
  if(this.keys.delete(n)&&this.down)this.ringing.add(n)
 }
 supports(n:number){
  for(const notes of [this.keys,this.ringing]){
   for(const k of notes){
    const interval=Math.abs(k-n)%12
    if(interval===1||interval===6||interval===11)return false
   }
  }
  return true
 }
 attack(n:number,v:number,t:number){
  const gap=Math.max(0,t-this.last)
  const speed=Math.max(0,Math.min(1,v/127))
  this.density=this.density*Math.exp(-gap/.76)+.42+.86*speed
  this.brightness=Math.max(this.brightness*Math.exp(-gap/1.1),Math.min(1,Math.max(0,(n-59)/28)))
  this.last=t
  this.keys.add(n)
  this.ringing.delete(n)
  const load=this.density+.24*Math.max(0,this.keys.size+this.ringing.size-1)
  const strength=Math.max(.06,1/(1+.43*Math.max(0,load-.8)**2))*(1-.28*speed)
  const touch=load<3.6&&t-this.lastTouch>.115+.065*load
  const air=load<2.85&&t-this.lastAir>.52+.23*load
  if(touch)this.lastTouch=t
  if(air)this.lastAir=t
  return {strength,touch,air,tonal:this.supports(n)&&load<2.5,
    cutoff:4400-2250*this.brightness-850*(1-strength),
    // Keep a narrow, moving space free around the played register.
    focus:Math.max(135,Math.min(3600,440*2**((n-69)/12)))}
 }
}

// Only the generated layer crosses this filter. Never process the direct piano here.
export class Shelter {
 input:BiquadFilterNode
 shade:BiquadFilterNode
 level:GainNode
 constructor(c:BaseAudioContext,out:AudioNode){
  this.input=c.createBiquadFilter()
  this.input.type='peaking'
  this.input.Q.value=.85
  this.input.gain.value=-4
  this.shade=c.createBiquadFilter()
  this.shade.type='lowpass'
  this.shade.Q.value=.5
  this.shade.frequency.value=3000
  this.level=c.createGain()
  this.input.connect(this.shade).connect(this.level).connect(out)
 }
 follow(p:ReturnType<Justesse['attack']>,t:number){
  this.input.frequency.setTargetAtTime(p.focus,t,.08)
  this.shade.frequency.setTargetAtTime(p.cutoff,t,.055)
  this.level.gain.setTargetAtTime(p.strength,t,.018)
 }
}
