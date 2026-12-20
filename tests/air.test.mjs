import test from 'node:test';
import assert from 'node:assert/strict';
import {usesAir,mixAir} from '../src/air.ts';
import {Pattern} from '../src/legacyAtmosphere.ts';
import {INSTRUMENTS} from '../src/morph.ts';
import {Take,cleanClip,sequence} from '../src/score.ts';
test('Air follows notes, limits dense playing and leaves the right hand free',()=>{
 const p=new Pattern();
 assert.deepEqual(p.hit(3,60,90,0),[]);
 assert.equal(p.hit(3,40,90,0).length,2);
 assert.equal(p.hit(3,41,90,.05).length,0);
 assert.ok(p.hit(3,41,90,.4)[1][1]<.26);
 assert.deepEqual(new Pattern().hit(2,60,90,0),new Pattern().hit(2,60,90,0));
 const sea=new Pattern();
 assert.equal(sea.hit(1,60,90,0).length,1);
 assert.equal(sea.hit(1,61,90,.1).length,0);
});
test('Air changes survive full take restoration; plain MIDI skips rendering',async()=>{
 const m={...INSTRUMENTS[0],air:1,airLevel:.42};
 const t=new Take(m,.6,0);
 t.on(60,80,0);t.configure({...m,air:3},.6,400);t.off(60,500);
 const clip=cleanClip(JSON.parse(JSON.stringify(t.finish(600,'Test'))));
 assert.deepEqual(clip.settings.map(s=>s.morph.air),[1,3]);
 assert.equal(clip.settings[0].morph.airLevel,.42);
 assert.ok(usesAir(sequence([clip])));
 await mixAir({peak:.7},[]);
});
test('A saved take links the exact local file without embedding audio',async()=>{
 const id='bc'.repeat(32);
 const t=new Take({...INSTRUMENTS[0],air:4,soundId:id},.65,0);
 t.on(60,80,0);t.off(60,500);
 const clip=cleanClip(JSON.parse(JSON.stringify(t.finish(600,'Local'))));
 assert.equal(clip.settings[0].morph.air,4);
 assert.equal(clip.settings[0].morph.soundId,id);
 const {prepareFiles}=await import('../src/air.ts');
 await assert.rejects(prepareFiles([{kind:'setting',morph:{air:4}}],''),/manquant/);
});
import {airVolume,airCeiling} from '../src/airLevel.ts';
test('ambience keeps previous gains and saves boosted volume in takes',()=>{
 for(const level of [0,.48,1,1.52,2]){
  const t=new Take({...INSTRUMENTS[0],air:1,airLevel:level},.6,0);
  t.on(60,80,0);t.off(60,300);
  assert.equal(cleanClip(JSON.parse(JSON.stringify(t.finish(500,'Air')))).settings[0].morph.airLevel,level);
 }
 assert.equal(airVolume(9),2);
 assert.equal(airVolume(-1),0);
 assert.equal(airCeiling(.55),.55);
 assert.ok(airCeiling(1)<1&&airCeiling(-1)>-1);
});
