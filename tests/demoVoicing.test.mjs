import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ACOUSTIC_PRESETS} from '../src/acousticRecipe.ts';
import {demoVoicing} from '../src/demoVoicing.ts';

test('Demo A/B uses one identical unprocessed reference across all signatures',()=>{
 const dry=demoVoicing(ACOUSTIC_PRESETS[0],0);
 for(const m of ACOUSTIC_PRESETS)assert.deepEqual(demoVoicing(m,0),dry);
 for(const k of ['bass','low','mid','presence','air','reflection','room'])assert.equal(Math.abs(dry[k]),0);
 assert.equal(dry.trim,1);
});
test('Every O has a distinct mono voicing and controlled acoustic space',()=>{
 const curves=ACOUSTIC_PRESETS.map(m=>demoVoicing(m,1));
 assert.equal(new Set(curves.map(v=>[v.low,v.mid,v.presence,v.air,v.cutoff].join(','))).size,8);
 assert.ok(curves[0].cutoff<curves[2].cutoff);
 assert.ok(curves[6].room>curves[0].room);
 for(const v of curves){assert.ok(v.room>0&&v.room<=.48);assert.ok(v.trim>=.5&&v.trim<=1);}
});
test('Sensitivity and user controls remain progressive and bounded',()=>{
 for(const m of ACOUSTIC_PRESETS){
  const half=demoVoicing(m,.5),full=demoVoicing(m,1);
  assert.ok(half.room<full.room&&half.width<full.width&&half.cutoff>full.cutoff);
  assert.equal(demoVoicing({...m,reverb:0},1).room,0);
  const a=demoVoicing({...m,brightness:0},1),b=demoVoicing({...m,brightness:127},1);
  assert.ok(a.cutoff<b.cutoff);
  for(const x of [-1,0,.5,1,100,NaN])for(const v of Object.values(demoVoicing({...m,reverb:999,pan:-25,presence:Infinity},x)))assert.ok(Number.isFinite(v));
 }
});
