import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {library,ALL,KEYS,HOME,nearest,selection,MECHANICS,VIVARIUM} from '../src/bank.ts'
import {normalizeMorph,MORPHS} from '../src/morph.ts'
import {mixAir} from '../src/air.ts'

test('Vivarium restores the selected palette and limits hammer choices',()=>{
 const preset=normalizeMorph(MORPHS[0],{air:VIVARIUM,habitat:521})
 assert.equal(preset.air,17)
 assert.equal(preset.habitat,521)
 assert.equal(selection(-1),MECHANICS)
 assert.equal(nearest(HOME,65),-1)
 assert.equal(nearest(KEYS,61),5)
 assert.equal(nearest(8,93),3)
})
test('Studio schedules the real WAV bank with note releases, pedal and USB preroll',async t=>{
 const starts=[],original=globalThis.OfflineAudioContext
 t.after(()=>{globalThis.OfflineAudioContext=original})
 t.mock.method(globalThis,'fetch',async url=>{
  const data=await readFile(new URL(url))
  assert.equal(data.toString('ascii',0,4),'RIFF')
  assert.equal(data.readUInt32LE(24),48000)
  assert.equal(data.readUInt16LE(22),1)
  assert.equal(data.readUInt32LE(4)+8,data.length)
  return {ok:true,arrayBuffer:async()=>url}
 })
 globalThis.OfflineAudioContext=class{
  destination={}
  async decodeAudioData(url){return {name:url.split('/').pop(),duration:1}}
  createGain(){return {context:this,connect(next){return next},gain:{setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){}}}}
  createWaveShaper(){return this.createGain()}
  createStereoPanner(){return {...this.createGain(),pan:{}}}
  createBiquadFilter(){return {...this.createGain(),frequency:{setTargetAtTime(){}},Q:{}}}
  createBufferSource(){return {...this.createGain(),playbackRate:{},start(time){starts.push([this.buffer.name,Math.round(time*1000)])}}}
  async startRendering(){return {getChannelData:()=>Float32Array.of(0)}}
 }
 await mixAir({channels:[Float32Array.of(0)],frames:1,rate:48000,peak:0},[
  {kind:'setting',t:0,morph:{air:VIVARIUM,habitat:ALL}},
  {kind:'on',t:0,n:60,v:80},{kind:'pedal',t:120,on:true},
  {kind:'off',t:550,n:60,v:0},{kind:'pedal',t:900,on:false}
 ])
 assert.equal(library.length,11)
 assert.ok(starts.some(([name,time])=>name==='book-flip.wav'&&time===200))
 for(const expected of [['pedalD1.wav',320],['rel40.wav',750],['pedalU1.wav',1100]]) assert.ok(starts.some(([name,time])=>name===expected[0]&&time===expected[1]))
})
