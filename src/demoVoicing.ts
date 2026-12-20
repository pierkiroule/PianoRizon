import type {Morph} from './morph.ts';

const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,Number.isFinite(v)?v:lo));
// Different voicings are intentional, not simply different stereo spreads.
// Frequency and space controls still modify each signature continuously.
const character:Record<string,[number,number,number,number,number,number,number,number]> = {
 // body, wood / mid presence, upper presence, air, cutoff, base brightness, room emphasis, trim dB
 felt:      [ 3.2,-2.8,-4.5,-4.0, 3000,32,.65,-.9],
 cinema:    [ 4.5, 2.8,-1.7,-1.0, 6500,48,.75,-5.7],
 dream:     [-1.6, 1.4, 3.2, 1.8,13000,66,.65,0],
 noir:      [ 2.6,-2.5,-5.0,-5.0, 2300,28,.95,-1.4],
 vintage:   [ 0.6, 4.5,-3.0,-4.0, 4200,36,.75,-4.2],
 ether:     [ 1.8, 1.5,-1.0,-1.5, 6100,43,1.0,-2.2],
 archipel:  [ 2.4,-1.5,-2.5,-2.0, 4400,46,1.05,-3.4],
 pluie:     [ 2.1, 0.2, 1.7, 1.0,10000,50,1.0,-2.1],
};
export function demoVoicing(m:Morph,mix:number){
 const x=clamp(mix,0,1),b=clamp(m.brightness,0,127),body=clamp(m.presence??.5,0,1);
 if(x===0)return {x,bass:0,low:0,mid:0,presence:0,air:0,cutoff:20000,width:.16,reflection:0,room:0,trim:1};
 const distance=clamp(m.micDistance??.3,0,1),width=clamp(Math.abs(m.pan??.65),0,1),room=clamp(m.reverb/127,0,1);
 const [low,mid,presence,air,hz,reference,space,trimDb]=character[m.id]??[2,0,-1,-1,6500,50,1,-1.5];
 const cutoff=clamp(hz*2**((b-reference)/28),1500,17000);
 // Audible body at 180–320 Hz even on small speakers, not only sub-bass.
 return {x,bass:x*(1.8+2.6*body),low:x*(low+(body-.5)*8),mid:x*mid,presence:x*(presence+(b-reference)*.045),
  air:x*air,cutoff:20000*Math.pow(cutoff/20000,x),
  width:.16+x*(.30+.54*width),reflection:x*(.05+.19*distance),
  room:x*Math.min(.48,(.045*Math.min(1,room/.1)+.44*room)*space),trim:10**(x*trimDb/20)};
}
