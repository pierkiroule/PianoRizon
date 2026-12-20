import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {ACOUSTIC_PRESETS,acousticParams} from '../src/acousticRecipe.ts';
import {AcousticMidi,compileAcousticScore} from '../src/acousticMidi.ts';
import {NativeMorph} from '../src/nativeMorph.ts';
import {presetFragment,readPreset} from '../src/collection.ts';
import {Take,sequence} from '../src/score.ts';
import {alignedStem,alignRegister,addRegisterSide,phaseGuard,mixResonance,masterChoice,setReplayOffset} from '../src/acousticStudio.ts';
import {notePan,closestRoot} from '../src/acousticLayer.ts';
const setting=(morph,mix=1)=>({kind:'setting',t:0,morph,mix});
const ev=(kind,t,n,v=80)=>({kind,t,n,v});
const pcm=(channels,rate=48000,offset=200)=>({channels,frames:channels[0].length,rate,peak:Math.max(...channels.map(ch=>ch.reduce((x,v)=>Math.max(x,Math.abs(v)),0))),replayOffsetMs:offset});

test('eight acoustic recipes keep one and only one CFX native attack',()=>{
 const data=[],engine=new NativeMorph({send:d=>{data.push(d);return true}});
 for(const m of ACOUSTIC_PRESETS){
  engine.configure(m,.8);data.length=0;engine.on(60,85);
  assert.deepEqual(data.filter(d=>(d[0]&240)===144&&d[2]>0),[[145,60,85]]);
  engine.off(60);engine.panic();
 }
 assert.equal(ACOUSTIC_PRESETS.length,8);
});
test('acoustic recipes survive take, sharing and storage; mix zero leaves native note',()=>{
 const m={...ACOUSTIC_PRESETS[6],micDistance:.67,arp:'organic',arpAmount:.58};
 const p=readPreset(presetFragment(m,.6));assert.equal(p.morph.acoustic,true);assert.equal(p.morph.arp,'organic');assert.equal(p.morph.micDistance,.67);
 const t=new Take(m,.6,0);t.on(60,80,0);t.off(60,200);assert.equal(t.finish(550).settings[0].morph.acoustic,true);
 const data=[],piano=new AcousticMidi({send:d=>{data.push(d);return true}});piano.configure(m,0);piano.on(60,80);
 assert.ok(data.some(d=>d.join(',')==='145,60,80'));piano.panic();
});
test('deterministic score expansion with no ornaments on held pitches, single-note or off mode',()=>{
 const notes=[ev('on',0,60),ev('on',1,64),ev('on',2,67),ev('off',1100,60,0),ev('off',1101,64,0),ev('off',1102,67,0),{kind:'boundary',t:1500}];
 for(const arp of ['cascade','organic']){
  const input=[setting({...ACOUSTIC_PRESETS[6],arp,arpAmount:.8}),...notes];
  const a=compileAcousticScore(input);assert.deepEqual(a,compileAcousticScore(input));
  const reply=a.filter(x=>x.kind==='on'&&x.t>2);
  assert.ok(reply.length>0&&reply.every(x=>![60,64,67].includes(x.n)));
  assert.equal(a[0].morph.arp,'off');assert.ok(a.every((e,i)=>!i||a[i-1].t<=e.t));
  assert.equal(compileAcousticScore([setting({...ACOUSTIC_PRESETS[6],arp:'off'}),...notes]).filter(e=>e.kind==='on').length,3);
  assert.equal(compileAcousticScore([setting({...ACOUSTIC_PRESETS[6],arp}),ev('on',0,60),ev('off',800,60,0),{kind:'boundary',t:1000}]).filter(e=>e.kind==='on').length,1);
 }
});
test('live arp cancels on release and panic, never repeats a held key',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const log=[],p=new AcousticMidi({send:d=>{log.push(d);return true}});
 p.configure({...ACOUSTIC_PRESETS[6],arp:'cascade',arpAmount:.8},1);p.on(60,80);p.on(64,85);
 t.mock.timers.tick(1000);
 assert.ok(log.some(d=>d[0]===145&&d[1]!==60&&d[1]!==64));
 p.panic();const length=log.length;t.mock.timers.tick(2000);assert.equal(log.length,length);
});
test('sample bank is pinned and present; pan follows register with centred low end',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../public/resonances/manifest.json',import.meta.url)));
 assert.equal(manifest.license,'CC0-1.0');assert.equal(manifest.samples.length,16);
 for(const sample of manifest.samples){const file=readFileSync(new URL('../public/resonances/'+sample.note+'.flac',import.meta.url));assert.equal(file.subarray(0,4).toString(),'fLaC');assert.equal(createHash('sha256').update(file).digest('hex'),sample.sha256);}
 assert.equal(closestRoot(108),108);assert.ok(notePan(36,.8)<0&&notePan(90,.8)>0);assert.equal(notePan(50,0),0);
 assert.ok(acousticParams({...ACOUSTIC_PRESETS[0],echo:.45,chorus:127,reverb:127},1).level<acousticParams(ACOUSTIC_PRESETS[0],1).level);
});
test('relative alignment, phase-safe stereo side, and gain-capped independent resonance',()=>{
 const n=48000,rate=48000,lag=240;const l=Float32Array.from({length:n},(_,i)=>i<9000?0:Math.sin(i*.071)*Math.sin(i*.00041)*.3);
 const a=pcm([l],rate,200),b=pcm([Float32Array.from({length:n},(_,i)=>l[i-lag]??0)],rate,205);
 const fitted=alignRegister(a,b);assert.ok(Math.abs(fitted.lag-lag)<=1);assert.ok(fitted.score>.98);
 const aligned=alignedStem(a,b,fitted.lag),stereo=pcm([l.slice(),l.slice()],rate);
 assert.equal(addRegisterSide(a,stereo,aligned,-.22,fitted.score),true);
 assert.ok(stereo.channels[0].some((x,i)=>x!==stereo.channels[1][i]));
 for(let i=0;i<n;i+=49)assert.ok(Math.abs((stereo.channels[0][i]+stereo.channels[1][i])*.5-l[i])<1e-6);
 const phase=phaseGuard(pcm([l.slice(),l.map(v=>-v)],rate));assert.ok(phase.peak>.1);assert.deepEqual(phase.channels[0],phase.channels[1]);
 const result=mixResonance(a,pcm([l.slice(),l.slice()],rate));
 assert.equal(result.mix.channels.length,2);assert.ok(result.layer.peak<=a.peak*.159);assert.ok(result.mix.peak<=.86);
 assert.equal(masterChoice(stereo),112);
 assert.ok(setReplayOffset(a,[ev('on',0,60)]).replayOffsetMs>=0);
});

test('original and expanded MIDI exports remain independent and readable',async()=>{
 const {midiFile}=await import('../src/score.ts');
 const {readMidi}=await import('../src/demoMidi.ts');
 const t=new Take({...ACOUSTIC_PRESETS[6],arp:'cascade',arpAmount:.8},1,0);
 t.on(60,80,0);t.on(64,85,5);t.off(60,1100);t.off(64,1110);
 const clip=t.finish(1500),events=sequence([clip]);
 const count=bytes=>readMidi(bytes).filter(e=>e.n>=21&&e.v>0).length;
 assert.equal(count(midiFile([clip])),2);
 assert.ok(count(midiFile([clip],compileAcousticScore(events)))>2);
 assert.equal(clip.notes.length,2);
});
