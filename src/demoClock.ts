import type {Hit} from './demoMidi.ts';
export const DEMO_LOOKAHEAD=.12;
export const DEMO_START_LEAD=.055;
// Schedule from the audio clock rather than assuming a JavaScript timer
// fired on time. UI animation and the audio graph use independent cursors.
export function queueDemo(hits:Hit[],cursor:number,origin:number,now:number,send:(hit:Hit,time:number)=>void){
 let late=0;
 while(cursor<hits.length){
  const hit=hits[cursor],at=origin+hit.time/1000;
  if(at>now+DEMO_LOOKAHEAD)break;
  if(at<now-.005)late++;
  send(hit,Math.max(now+.003,at));cursor++;
 }
 return {cursor,late};
}
export function displayedDemo(hits:Hit[],cursor:number,origin:number,now:number,show:(hit:Hit)=>void){
 while(cursor<hits.length&&origin+hits[cursor].time/1000<=now)show(hits[cursor++]);
 return cursor;
}
