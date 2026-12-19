import {CATALOG as MORPHS,normalizeMorph,unit,type Morph} from './morph.ts';
// Share only the musical preset. Personal texture URLs, device IDs and recordings stay private.
const KEYS=['horizonKind','editionNo','presence','shapeA','shapeB','brightness','reverb','chorus','attack','release','velocity','delay','echo','octave','strings','warmth','color','voice','voice2','fusion','name','description','family','family2','visualBlend','harmony','pan','drift'] as const;
export function presetFragment(m:Morph,mix:number){const p=new URLSearchParams();p.set('edition',m.id);p.set('mix',unit(mix).toFixed(2));for(const k of KEYS)if(m[k]!==undefined)p.set(k,String(m[k]));return '#'+p.toString();}
export function readPreset(hash:string){try{const p=new URLSearchParams(hash.replace(/^#/,'')),base=MORPHS.find(m=>m.id===p.get('edition'));if(!base)return null;const raw:Record<string,unknown>={};for(const k of KEYS){if(!p.has(k))continue;const v=p.get(k)!;raw[k]=(['color','voice','voice2','name','description'] as string[]).includes(k)?v:Number(v);}return {morph:normalizeMorph(base,raw),mix:p.has('mix')?unit(Number(p.get('mix'))):.85};}catch{return null;}}
export type Study={id:string;name:string;morph:Morph;mix:number};
export function normalizeStudy(raw:unknown):Study|null{if(!raw||typeof raw!=='object')return null;const r=raw as Partial<Study>;const base=MORPHS.find(m=>m.id===r.morph?.id);if(!base||typeof r.id!=='string'||typeof r.name!=='string')return null;return {id:r.id.slice(0,80),name:r.name.trim().slice(0,40)||base.name,morph:normalizeMorph(base,r.morph),mix:unit(typeof r.mix==='number'?r.mix:.85)};}


