import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ACOUSTIC_PRESETS} from '../src/acousticRecipe.ts';
import {roundnessGains,ROUNDNESS_BANDS} from '../src/roundness.ts';
test('O warmth is progressive, wide and exactly neutral on the dry reference',()=>{
 for(const m of ACOUSTIC_PRESETS){
  const dry=roundnessGains(m,0),full=roundnessGains(m,1),half=roundnessGains(m,.5);
  assert.ok(dry.every(x=>x===0));
  assert.ok(full[0]>5&&full[0]<7&&full[1]>2.5&&full[1]<4);
  assert.ok(full[2]<-2&&full[3]<-3);
  assert.deepEqual(half,full.map(g=>g*.5));
  assert.ok(roundnessGains({...m,acoustic:false},1).every(x=>x===0));
  assert.ok(roundnessGains({...m,presence:Infinity,brightness:NaN},NaN).every(Number.isFinite));
 }
 assert.deepEqual(ROUNDNESS_BANDS.map(x=>x.hz),[155,285,1350,2450]);
});
