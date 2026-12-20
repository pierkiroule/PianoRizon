import test from 'node:test';
import assert from 'node:assert/strict';
import {ACOUSTIC_PRESETS,acousticRecipe} from '../src/acousticRecipe.ts';
import {MechanicalGesture,mechanicalKey} from '../src/mechanics.ts';
import {roomImpulse,ROOMS,ROOM_KINDS} from '../src/acousticSpace.ts';
import {ENVIRONMENTS,environmentBuffer,isEnvironment} from '../src/environment.ts';
import {normalizeMorph} from '../src/morph.ts';
import {readPreset,presetFragment} from '../src/collection.ts';
import {Take,sequence} from '../src/score.ts';
import {compileAcousticScore} from '../src/acousticMidi.ts';
const fake={sampleRate:1000,createBuffer:(c,n,r)=>{const a=Array.from({length:c},()=>new Float32Array(n));return {length:n,duration:n/r,getChannelData:k=>a[k]};}};
test('transnumerist signatures do not create an additional pitch or creative effect',()=>{
 for(const m of ACOUSTIC_PRESETS){
  assert.equal(m.voice,'cfx');assert.equal(m.arp,'off');assert.equal(m.echo,0);assert.equal(m.chorus,0);assert.equal(m.strings,0);
  assert.ok(m.mechanics>0);assert.ok(ROOM_KINDS.includes(m.roomKind));
  const events=[{kind:'setting',t:0,morph:acousticRecipe({...m,arp:'organic',echo:.4,chorus:88}),mix:1},{kind:'on',t:0,n:40,v:75},{kind:'on',t:1,n:64,v:89},{kind:'off',t:800,n:40,v:0},{kind:'off',t:900,n:64,v:0},{kind:'boundary',t:1000}];
  assert.equal(compileAcousticScore(events).filter(e=>e.kind==='on').length,2);
 }
});
test('mechanical gesture tracks a single release and debounces pedal contact',()=>{
 const g=new MechanicalGesture();assert.equal(g.off(60),undefined);assert.equal(g.on(60,77),true);assert.equal(g.off(60),77);assert.equal(g.off(60),undefined);
 assert.ok(g.sustain(true,0));assert.equal(g.sustain(true,.1),false);assert.equal(g.sustain(false,.02),false);assert.ok(g.sustain(true,.2));assert.ok(g.sustain(false,.4));g.reset();assert.equal(g.pedal,false);
 assert.equal(mechanicalKey(21),0);assert.equal(mechanicalKey(108),5);
});
test('room tails are deterministic, stereo, wet-only and genuinely distinct',()=>{
 for(const id of ROOM_KINDS){const b=roomImpulse(fake,id),a=b.getChannelData(0),r=b.getChannelData(1);
  assert.equal(b.duration,Math.ceil(ROOMS[id].seconds*1000)/1000);assert.equal(a[0],0);assert.ok(a.some(x=>x!==0));assert.ok(a.some((x,i)=>x!==r[i]));assert.deepEqual(a,roomImpulse(fake,id).getChannelData(0));}
 assert.ok(ROOMS.cathedrale.seconds>ROOMS.studio.seconds*5);
});
test('environment synthesis is finite, stereo and repeatable for every built-in sound',()=>{
 for(const id of ENVIRONMENTS.filter(e=>isEnvironment(e.id)).map(e=>e.id)){
  const b=environmentBuffer(fake,id),a=b.getChannelData(0),r=b.getChannelData(1);
  assert.ok(a.every(Number.isFinite));assert.ok(a.some(x=>Math.abs(x)>.001));assert.ok(a.some((x,i)=>x!==r[i]));assert.deepEqual(a,environmentBuffer(fake,id).getChannelData(0));
 }
});
test('mechanics, room and built-in environment survive presets and recorded settings',()=>{
 const m={...ACOUSTIC_PRESETS[3],mechanics:.78,roomKind:'cathedrale',air:20,airLevel:.42};
 const p=readPreset(presetFragment(m,.7));assert.equal(p.morph.mechanics,.78);assert.equal(p.morph.roomKind,'cathedrale');assert.equal(p.morph.air,20);assert.equal(p.morph.airLevel,.42);
 const take=new Take(m,.7,0);take.on(60,80,0);take.off(60,200);const events=sequence([take.finish(600)]);
 assert.equal(events[0].morph.mechanics,.78);assert.equal(events[0].morph.roomKind,'cathedrale');
 assert.equal(normalizeMorph(m,{mechanics:2,roomKind:'unknown'}).mechanics,1);
});
