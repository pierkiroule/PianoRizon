import test from 'node:test'
import assert from 'node:assert/strict'
import {pianoEvent,keyPan} from '../src/performance.ts'
test('passive input understands every MIDI channel without output commands',()=>{
 for(let ch=0;ch<16;ch++){
  assert.deepEqual(pianoEvent([0x90+ch,60,99]),{kind:'on',n:60,v:99})
  assert.deepEqual(pianoEvent([0x90+ch,60,0]),{kind:'off',n:60,v:0})
  assert.deepEqual(pianoEvent([0xb0+ch,64,127]),{kind:'sustain',on:true})
  assert.deepEqual(pianoEvent([0xb0+ch,66,0]),{kind:'middle',on:false})
 }
 assert.equal(pianoEvent([0xf8]),null)
 assert.equal(pianoEvent([0xb0,122,0]),null)
 assert.equal(pianoEvent([0x90,0,90]),null)
})
test('keyboard stereo is bounded and distributed by register',()=>{
 assert.ok(keyPan(21)<-.6)
 assert.ok(Math.abs(keyPan(64))<.02)
 assert.ok(keyPan(108)>.6)
 assert.equal(keyPan(60,0),0)
 assert.ok(Math.abs(keyPan(108,20))<=.72)
})
