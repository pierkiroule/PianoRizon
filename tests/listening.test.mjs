import test from 'node:test';
import assert from 'node:assert/strict';
import {Listening} from '../src/listening.ts';
import {NativeMorph} from '../src/nativeMorph.ts';
import {INSTRUMENTS} from '../src/morph.ts';
import {Pattern} from '../src/legacyAtmosphere.ts';

test('chords count as one attack, pulse adapts then releases under rubato',()=>{
 const e=new Listening();
 for(let i=0;i<6;i++)for(const n of [60,64,67])e.on(n,40,i*500+n-60);
 assert.equal(e.pulse,500);
 assert.equal(e.pace(280),250);
 assert.ok(e.touch<0);
 e.on(72,90,3300);
 assert.equal(e.pace(280),280);
 e.reset();assert.equal(e.touch,0);assert.equal(e.pulse,0);
});
test('a fading phrase leaves space and a fresh phrase can answer',()=>{
 const e=new Listening();
 [95,85,42,30].forEach((v,i)=>{e.on(60,v,i*400);e.off(60,i*400+100)});
 assert.equal(e.canRecall(2100),false);
 e.on(67,50,5000);e.off(67,5100);
 assert.equal(e.canRecall(5150),false);
 assert.equal(e.canRecall(5500),true);
});
test('pedal protects sounding semitones, no inferred pitches',()=>{
 const e=new Listening();
 e.pedal(true);e.on(61,70,0);e.off(61,55);e.on(60,70,100);
 assert.equal(e.allows(72),false);
 e.pedal(false);
 assert.equal(e.allows(72),true);assert.equal(e.allows(67),false);
});
test('dense attacks thin the response, a long rest restores space',()=>{
 const e=new Listening();
 e.on(60,70,0);const initial=e.gain;
 for(let i=1;i<9;i++)e.on(60,70,i*120);
 assert.ok(e.gain<initial*.7);
 e.on(60,70,4500);assert.equal(e.gain,initial);
});
test('the first new attack stops an echo and its old timer cannot cut the next one',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 let at=0;t.mock.method(performance,'now',()=>at);
 const wait=n=>{at+=n;t.mock.timers.tick(n)};
 const sent=[];const p=new NativeMorph({send:d=>{sent.push(d);return true}});
 p.configure(INSTRUMENTS[1],1);
 p.on(60,80);wait(360);p.off(60);
 p.on(60,80);
 assert.deepEqual(sent.filter(d=>[150,134].includes(d[0])).map(d=>d[0]),[150,134]);
 wait(360);wait(330);
 assert.deepEqual(sent.filter(d=>[150,134].includes(d[0])).map(d=>d[0]),[150,134,150,134]);
 p.panic();
});
test('an original chromatic gesture survives while secondary echoes stay silent',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const sent=[];const p=new NativeMorph({send:d=>{sent.push(d);return true}});
 p.configure(INSTRUMENTS[1],.7);
 p.sustain(true);p.on(61,67);p.off(61);p.on(60,71);t.mock.timers.tick(1000);
 assert.deepEqual(sent.filter(d=>d[0]===145),[[145,61,67],[145,60,71]]);
 assert.equal(sent.filter(d=>d[0]===150).length,0);p.panic();
});
test('high notes retain their pitch class in the pitched ambience',()=>{
 for(let n=21;n<=108;n++){
  const rate=new Pattern().hit(2,n,80,0)[0][2];
  assert.equal(Math.round(69+12*Math.log2(rate))%12,n%12);
 }
});
test('inversions preserve the root and ambiguous pedal harmonies retreat',()=>{
 const e=new Listening();
 for(const n of [63,67,72])e.on(n,80,0);
 assert.deepEqual(e.harmony,{root:0,quality:'minor'});
 const before=e.replyGain;
 e.on(70,80,100);
 assert.equal(e.harmony,null);assert.ok(e.replyGain<before);
 e.reset();
 for(const n of [64,67,72])e.on(n,80,0);
 assert.deepEqual(e.harmony,{root:0,quality:'major'});
});
