import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ACOUSTIC_PRESETS} from '../src/acousticRecipe.ts';
import {studioTextureParams,tubeTransfer,renderStudioTexture} from '../src/studioTexture.ts';

test('Studio texture is neutral at zero sensitivity and active at full O',()=>{
 for(const m of ACOUSTIC_PRESETS){
  const dry=studioTextureParams(m,0),wet=studioTextureParams(m,1);
  assert.deepEqual([dry.tube,dry.parallel,dry.attack,dry.hammer,dry.release],[0,0,.009,1,.065]);
  assert.ok(wet.tube>.3&&wet.parallel>.2&&wet.release>=dry.release);
  assert.ok(studioTextureParams(m,.5).tube<wet.tube);
 }
 assert.ok(studioTextureParams(ACOUSTIC_PRESETS[0],1).attack>studioTextureParams(ACOUSTIC_PRESETS[2],1).attack);
});
test('Valve transfer is continuous, bounded and asymmetric without DC at zero',()=>{
 assert.equal(tubeTransfer(0),0);
 assert.ok(Math.abs((tubeTransfer(.00001)-tubeTransfer(-.00001))/.00002-1)<.00001);
 assert.ok(Math.abs(tubeTransfer(.6)+tubeTransfer(-.6))>.08);
 for(let i=-20;i<=20;i+=.01)assert.ok(Number.isFinite(tubeTransfer(i))&&Math.abs(tubeTransfer(i))<1.4);
});
test('Dry recording is returned unchanged and never reprocessed',async()=>{
 const raw={rate:44100,frames:2,channels:[Float32Array.of(.1,-.1)],peak:.1};
 const result=await renderStudioTexture(raw,[{kind:'setting',t:0,morph:ACOUSTIC_PRESETS[0],mix:0}],new AbortController().signal);
 assert.equal(raw,result);
});
