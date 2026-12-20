import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CleanPeak} from '../public/demo-peak.worklet.js';
import {queueDemo,displayedDemo} from '../src/demoClock.ts';
test('Clean peak limiter preserves stereo ratio, caps overloaded blocks, and never waveshapes samples',()=>{
 const peak=new CleanPeak(48000),N=128;let previous,seen=0;
 for(let block=0;block<40;block++){
  const volume=block%7===0?3.5:block<20?.39:1.5;
  const left=Float32Array.from({length:N},(_,i)=>volume*Math.sin((block*N+i)*.15)),right=left.map(v=>v*.4);
  const out=[new Float32Array(N),new Float32Array(N)];peak.process([left,right],out);
  for(let i=0;i<N;i++){const a=out[0][i],b=out[1][i];assert.ok(Number.isFinite(a)&&Math.abs(a)<=.750001);assert.ok(Math.abs(a*.4-b)<1e-6);
   if(previous&&Math.abs(previous[i])>1e-4){assert.ok(a/previous[i]>=0&&a/previous[i]<=1.00001);seen+=Math.abs(a);}
  }previous=left;
 }
 assert.ok(seen>10);
});
test('Audio-clock lookahead covers irregular timer callbacks without changing note timing',()=>{
 const hits=Array.from({length:50},(_,i)=>({time:i*42,n:60+i%12,v:90,ch:0}));let cursor=0,display=0,late=0;
 const audio=[],visual=[],origin=.055;
 for(let t=0;t<2.6;t+=.071){const r=queueDemo(hits,cursor,origin,t,(hit,at)=>audio.push({hit,at}));cursor=r.cursor;late+=r.late;display=displayedDemo(hits,display,origin,t,h=>visual.push(h));}
 assert.equal(audio.length,hits.length);assert.equal(visual.length,hits.length);assert.equal(late,0);
 for(const {hit,at} of audio)assert.ok(Math.abs(at-(origin+hit.time/1000))<1e-9);
});
