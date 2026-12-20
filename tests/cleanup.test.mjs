import test from 'node:test';
import assert from 'node:assert/strict';
import {PianoEngine} from '../src/pianoEngine.ts';
import {ACOUSTIC_PRESETS} from '../src/acousticRecipe.ts';
import {ALL} from '../src/morph.ts';
import {legacyAir} from '../src/air.ts';
import {mixAcousticStems} from '../src/acousticStudio.ts';

test('live transnumerist voice does not allocate or trigger orchestration channels',async()=>{
 const messages=[],engine=new PianoEngine({send:d=>(messages.push(d),true)});
 const m={...ACOUSTIC_PRESETS[0],arp:'cascade'};
 await engine.prepare([{kind:'setting',t:0,morph:m,mix:1}]);
 engine.configure(m,1);engine.on(60,90);engine.on(64,90);engine.off(60);engine.off(64);engine.panic();
 assert.deepEqual(messages.filter(d=>d[0]>>4===9),[[145,60,90],[145,64,90]]);
 assert.ok(messages.every(d=>(d[0]&15)===1));
});
test('historical voice loads on demand and current piano can resume afterward',async()=>{
 const messages=[],engine=new PianoEngine({send:d=>(messages.push(d),true)});
 const m={...ALL[0],acoustic:undefined};
 await engine.prepare([{kind:'setting',t:0,morph:m,mix:1}]);
 engine.configure(m,1);engine.on(60,80);engine.off(60);
 engine.configure(ACOUSTIC_PRESETS[0],1);messages.length=0;
 engine.on(64,90);engine.off(64);engine.panic();
 assert.deepEqual(messages.filter(d=>d[0]>>4===9),[[145,64,90]]);
 assert.ok(messages.every(d=>(d[0]&15)===1));
});
test('old landscapes are distinguished from current generated or imported stereo environments',()=>{
 const m=ACOUSTIC_PRESETS[0];
 for(const air of [0,4,18,19,20,21,22])assert.equal(legacyAir({...m,air}),false);
 for(const air of [1,2,3,5,17])assert.equal(legacyAir({...m,air}),true);
 assert.equal(legacyAir({...m,air:4,autoAir:true}),true);
});
test('auxiliary layers share a bounded coherent RMS budget and leave the source untouched',()=>{
 const channels=[new Float32Array(400).fill(.2),new Float32Array(400).fill(.2)];
 const source={rate:44100,frames:400,channels,peak:.2};
 const result=mixAcousticStems(source,source,[.12,.1585,.0794].map((cap,k)=>({key:String(k),pcm:source,cap})));
 assert.ok(result.mix.peak<=.248001);
 assert.ok(result.mix.peak>.23);
 assert.equal(source.channels[0][0],Math.fround(.2));
 assert.equal(Object.keys(result.layers).length,3);
});
