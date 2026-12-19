import test from 'node:test'
import assert from 'node:assert/strict'
import {Justesse} from '../src/justesse.ts'
import {Touch,scoreTouch} from '../src/scene.ts'

test('Sustain retains a semitone conflict until pedal up',()=>{
 const j=new Justesse()
 j.attack(60,55,0)
 j.pedal(true)
 j.release(60)
 assert.equal(j.supports(61),false)
 assert.equal(j.supports(66),false)
 assert.equal(j.supports(67),true)
 j.pedal(false)
 assert.equal(j.supports(61),true)
})
test('High, crowded playing recedes and sparse playing recovers',()=>{
 const j=new Justesse()
 const quiet=j.attack(48,40,0)
 let dense
 for(let i=0;i<16;i++)dense=j.attack(82+i,116,.01*i)
 assert.ok(dense.cutoff<quiet.cutoff&&dense.strength<quiet.strength*.15)
 assert.ok(!dense.air&&!dense.touch&&!dense.tonal)
 for(const n of [...j.keys])j.release(n)
 const next=j.attack(48,40,7)
 assert.ok(next.air&&next.touch&&next.tonal&&next.strength>.8)
})
function graph(){
 const starts=[],moves=[]
 function node(){
  const p={setTargetAtTime(...a){moves.push(a)}}
  return {connect(n){return n},gain:p,frequency:p,Q:{},pan:{},playbackRate:{},start(t){starts.push(t)}}
 }
 return {starts,moves,sampleRate:44100,createGain:node,createStereoPanner:node,createBufferSource:node,createBiquadFilter:node,createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)})}
}
const scene={seat:'Confident',phones:false,touch:true}
test('A chord triggers one gesture, no retrigger on release, live and Studio agree',()=>{
 const a=graph(),b=graph(),layer=new Touch(a,{},scene)
 const events=[{kind:'setting',mix:.7,t:0}]
 for(const n of [60,64,67]){
  layer.hit(n,64,.2,.7)
  events.push({kind:'on',n,v:64,t:0})
 }
 for(const n of [60,64,67]){
  layer.hit(n,0,.7,.7,true)
  events.push({kind:'off',n,v:0,t:500})
 }
 scoreTouch(b,{},scene,events)
 assert.equal(a.starts.length,1)
 assert.deepEqual(a.starts,b.starts)
 assert.deepEqual(a.moves,b.moves)
 layer.hit(72,40,3,0)
 assert.equal(a.starts.length,1)
})
