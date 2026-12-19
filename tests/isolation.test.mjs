import test from 'node:test';
import assert from 'node:assert/strict';
import {isolatedCapture,unlock,configureAir,airNote,mixAir} from '../src/air.ts';

test('Capture suspends output, blocks reentry and releases on cancellation',async()=>{
 const log=[];
 globalThis.AudioContext=class{
   state='running';
   async resume(){log.push('resume');this.state='running'}
   async suspend(){log.push('mute');this.state='suspended'}
 };
 try{
  await unlock();
  await assert.rejects(isolatedCapture(async()=>{
   assert.deepEqual(log,['resume','mute']);
   await assert.rejects(unlock(),/suspendue/);
   await assert.rejects(isolatedCapture(async()=>{}),/déjà/);
   configureAir({air:2});airNote(60,90);
   log.push('tracks closed');throw Error('Cancelled');
  }),/Cancelled/);
  assert.deepEqual(log,['resume','mute','tracks closed','resume']);
 }finally{delete globalThis.AudioContext}
});

test('Standalone atmosphere starts at MIDI zero, only USB capture has preroll',async()=>{
 const starts=[];
 globalThis.OfflineAudioContext=class{
  destination={};
  createBiquadFilter(){return {frequency:{setTargetAtTime(){}},gain:{},Q:{},connect(next){return next}}}
  createWaveShaper(){return {connect(){return this}}}
  createGain(){return {gain:{setTargetAtTime(){}},connect(){return this}}}
  createBuffer(){return {getChannelData:()=>new Float32Array(2)}}
  createBufferSource(){return {playbackRate:{},connect(){return this},start:t=>starts.push(t)}}
  async startRendering(){return {getChannelData:()=>new Float32Array([.2])}}
 };
 try{
  const events=[{kind:'setting',t:0,morph:{air:1}},{kind:'on',t:100,n:60,v:80}];
  for(const offset of [0,undefined]){
    const raw={rate:44100,frames:1,channels:[new Float32Array(1)],peak:0};
    await mixAir(raw,events,offset);
    assert.ok(Math.abs(raw.peak-.2)<1e-6);
  }
  assert.deepEqual(starts.map(x=>Math.round(x*1000)),[100,300]);
 }finally{delete globalThis.OfflineAudioContext}
});
import {pianoMix} from '../src/air.ts';
test('dry export needs no external file and offline mix never alters the piano',async()=>{
 const piano={rate:44100,frames:1,channels:[Float32Array.of(.4),Float32Array.of(.2)],peak:.4,pianoOnly:true};
 assert.equal(await pianoMix(piano,[{kind:'setting',morph:{air:4}}],false),piano);
 globalThis.OfflineAudioContext=class{
  destination={};
  createBiquadFilter(){return {frequency:{setTargetAtTime(){}},gain:{},Q:{},connect(next){return next}}}
  createWaveShaper(){return {connect(){return this}}}
  createGain(){return {gain:{setTargetAtTime(){}},connect(){return this}}}
  createBuffer(){return {getChannelData:()=>new Float32Array(2)}}
  async startRendering(){return {getChannelData:()=>Float32Array.of(.1)}}
 };
 try{
 const mix=await pianoMix(piano,[{t:0,kind:'setting',morph:{air:1}}],true);
 assert.equal(mix.pianoOnly,false);assert.equal(mix.channels[0][0],.5);
 assert.equal(piano.pianoOnly,true);assert.equal(piano.channels[0][0],Math.fround(.4));
 }finally{delete globalThis.OfflineAudioContext}
});

