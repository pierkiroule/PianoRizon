import test from 'node:test'
import assert from 'node:assert/strict'
import {HORIZONS,responsePlan,octaveNote} from '../src/horizons.ts'
import {CATALOG,normalizeMorph} from '../src/morph.ts'
import {Take,cleanClip} from '../src/score.ts'
import {matchingAudio,matchingOutput} from '../src/studioRoute.ts'
import {balanceStems,previewWindow} from '../src/studioMix.ts'
import {materialGain} from '../src/sourceLevel.ts'

test('eight unique factory horizons with matching persistent acoustic signatures',()=>{
 assert.equal(HORIZONS.length,8)
 assert.equal(new Set(HORIZONS.map(m=>m.id)).size,8)
 assert.equal(new Set(HORIZONS.map(m=>m.air)).size,8)
 const plans=HORIZONS.map(m=>JSON.stringify(responsePlan(m.horizonKind,60,70,1,1,m.reverb)))
 assert.equal(new Set(plans).size,8)
 for(const m of HORIZONS){
  const legacy=CATALOG.find(x=>x.id===m.id)
  assert.equal(legacy.horizonKind,undefined)
  assert.equal(normalizeMorph(legacy,m).horizonKind,m.horizonKind)
  const t=new Take(m,.65,0);t.on(60,70,0);t.off(60,1000)
  assert.equal(cleanClip(JSON.parse(JSON.stringify(t.finish(1300)))).settings[0].morph.horizonKind,m.horizonKind)
  for(const n of [21,60,108])for(const e of responsePlan(m.horizonKind,n,70,1,1,m.reverb))assert.ok((octaveNote(n,e.offset)-n)%12===0)
 }
 assert.equal(responsePlan(6,60,10,1,1,55).length,0)
 assert.ok(responsePlan(3,60,70,1,9,85)[0].gain<responsePlan(3,60,70,1,1,85)[0].gain)
})
test('capture requires unambiguous matched devices and never a microphone',()=>{
 const input={id:'a',name:'CLP-825',manufacturer:'Yamaha'}
 assert.equal(matchingOutput(input,[{id:'b',name:'CLP-825',manufacturer:'Yamaha'}]).id,'b')
 assert.equal(matchingOutput(input,[{id:'b',name:'other'}]),undefined)
 assert.equal(matchingAudio(input,[{deviceId:'phone',label:'Internal microphone'}]),undefined)
 assert.equal(matchingAudio(input,[{deviceId:'a',label:'Yamaha CLP-835 USB Audio'}]),undefined)
 assert.equal(matchingAudio(input,[{deviceId:'a',label:'Yamaha CLP-825'}]).deviceId,'a')
 assert.equal(matchingAudio(input,[{deviceId:'a',label:'Yamaha CLP-825'},{deviceId:'b',label:'Yamaha CLP-825'}]),undefined)
})
const pcm=(amp,other=amp,rate=48000)=>({rate,frames:rate,peak:Math.max(amp,other),channels:[Float32Array.from({length:rate},(_,i)=>amp*Math.sin(i*.05)),Float32Array.from({length:rate},(_,i)=>other*Math.sin(i*.05))]})
test('mix protects headroom, preserves time and piano and stays stereo',()=>{
 const piano=pcm(.6,.5),res=pcm(.35,.25),air=pcm(.8,.7)
 const dry=balanceStems(piano,res,air,'Naturel'),wet=balanceStems(piano,res,air,'Horizon'),wide=balanceStems(piano,res,air,'Immersif')
 assert.equal(dry.frames,wet.frames);assert.equal(wet.frames,wide.frames)
 assert.ok(wet.peak<=.88&&wide.peak<=.88)
 assert.notDeepEqual(wet.channels[0],dry.channels[0])
 assert.notDeepEqual(wide.channels[0],wet.channels[0])
 assert.notDeepEqual(wet.channels[0],wet.channels[1])
 assert.equal(piano.peak,.6)
 assert.throws(()=>balanceStems(piano,pcm(.1,.2,44100),air,'Horizon'),/synchronisées/)
})
test('quiet material is raised gently; loud peaks are protected',()=>{
 assert.ok(materialGain(.05,.4)>1)
 assert.ok(materialGain(.45,.99)<1)
 assert.equal(materialGain(0,0),1)
 assert.equal(previewWindow(10000,[]).start,0)
 assert.deepEqual(previewWindow(30000,[{t:28000,v:100}]),{start:15,seconds:15})
})
