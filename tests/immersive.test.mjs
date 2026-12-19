import test from 'node:test'
import assert from 'node:assert/strict'
import {finalize,truePeak} from '../src/meter.ts'

for(const rate of [44100,48000])test('Stereo master at '+rate,()=>{
 const l=Float32Array.from({length:rate},(_,i)=>.1*Math.sin(i*2000*Math.PI/rate))
 const {analysis}=finalize([l,l.slice()],rate)
 assert.ok(Math.abs(analysis.lufs+16)<.1)
 assert.ok(Math.abs(analysis.monoLoss)<.01)
})
test('Preserve transient, detect mono cancellation and reject silence',()=>{
 const l=Float32Array.from({length:48000},(_,i)=>i===900?.97:.01*Math.sin(i*.07))
 const r=l.map(x=>-x)
 const {analysis}=finalize([l,r],48000)
 assert.ok(analysis.monoLoss < -30)
 assert.ok(truePeak([l,r])<=10**(-1.59/20))
 assert.ok(l[900]>.8)
 assert.throws(()=>finalize([new Float32Array(48000)],48000))
})
