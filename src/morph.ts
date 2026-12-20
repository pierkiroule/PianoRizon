import {ROOM_KINDS,type RoomKind} from './acousticSpace.ts';
import {airVolume} from './airLevel.ts';
import {particles} from './particles.ts';
// Pianorizon V0.8 — deterministic transformations of the player's own notes.
import {YAMAHA_VOICES,type YamahaVoice} from './yamaha.ts';
export type Voice=YamahaVoice;
export type Morph={acoustic?:true;mechanics?:number;roomKind?:RoomKind;micDistance?:number;arp?:'off'|'cascade'|'organic';arpRate?:number;arpAmount?:number;habitat?:number;resonance?:number;midiOff?:boolean;audioFX?:boolean;autoAir?:boolean;wear?:number;reactivity?:number;second?:number;seed?:number;editionNo?:2;soundId?:string;air?:number;airLevel?:number;presence?:number;shapeA?:number;shapeB?:number;color?:Voice;id:string;name:string;description:string;voice:Voice;palette:number;brightness:number;reverb:number;chorus:number;attack:number;release:number;velocity:number;delay:number;echo:number;octave:number;strings:number;warmth:number;voice2?:Voice;fusion?:number;family?:number;family2?:number;visualBlend?:number;harmony?:number;pan?:number;drift?:number;};
export const MORPHS:Morph[]=[
 {id:'felt',name:'Feutré',description:'Doux, intime, néoclassique',voice:'bosendorfer',palette:0,brightness:37,reverb:28,chorus:0,attack:.035,release:.42,velocity:.73,delay:0,echo:0,octave:0,strings:0,warmth:2.5},
 {id:'cinema',name:'Cinématique',description:'Ample, profond, orchestral',voice:'cfx',palette:1,brightness:72,reverb:86,chorus:5,attack:.006,release:.8,velocity:.96,delay:0,echo:0,octave:.19,strings:0,warmth:1.6},
 {id:'dream',name:'Onirique',description:'Des échos dans un espace flottant',voice:'cfx',palette:2,brightness:49,reverb:76,chorus:38,attack:.025,release:.7,velocity:.84,delay:.39,echo:.31,octave:0,strings:0,warmth:0},
 {id:'noir',name:'Noir',description:'Sombre, profond, mélancolique',voice:'bosendorfer',palette:3,brightness:29,reverb:42,chorus:0,attack:.012,release:.62,velocity:.82,delay:0,echo:0,octave:-.25,strings:0,warmth:4},
 {id:'vintage',name:'Vintage',description:'Piano électrique, chaleur analogique',voice:'stage',palette:4,brightness:57,reverb:22,chorus:53,attack:.005,release:.26,velocity:.82,delay:0,echo:0,octave:0,strings:0,warmth:3.4},
 {id:'ether',name:'Éthéré',description:'Piano suspendu dans une nappe aérienne',voice:'cfx',palette:2,brightness:55,reverb:96,chorus:18,attack:.021,release:1.1,velocity:.86,delay:.48,echo:.12,octave:0,strings:.28,warmth:0}
];
export const unit=(x:number)=>Math.max(0,Math.min(1,Number.isFinite(x)?x:0));
export const byte=(x:number)=>Math.round(Math.max(0,Math.min(127,x)));
export function transformedVelocity(v:number,m:Morph){return Math.max(1,byte(24+(Math.max(1,Math.min(127,v))-24)*m.velocity));}
export function transformedNotes(n:number,v:number,m:Morph){
 const notes=[{n,v:transformedVelocity(v,m),gain:1}];
 if(m.octave){const shifted=n+(m.octave<0?-12:12);if(shifted>=21&&shifted<=108)notes.push({n:shifted,v:Math.max(1,byte(v*Math.abs(m.octave))),gain:Math.abs(m.octave)});}
 if(m.harmony&&n+7<=108)notes.push({n:n+7,v:Math.max(1,byte(v*m.harmony)),gain:m.harmony});
 return notes;
}
export function blend(x:number){const t=unit(x);return {original:Math.cos(t*Math.PI/2),morph:Math.sin(t*Math.PI/2)};}
// Native MIDI mapping only. Software delay / octave / pad are generated separately.
export function nativeSettings(m:Morph,mix:number){return {voice:m.voice,volume:100,pan:64,expression:byte(110*blend(mix).morph),reverb:byte(m.reverb),chorus:byte(m.chorus),brightness:byte(m.brightness)};}
export function normalizeMorph(base:Morph,raw:unknown):Morph{if(!raw||typeof raw!=='object')return {...base};const r=raw as Partial<Morph>,m={...base};if(r.acoustic===true)m.acoustic=true;if(Number.isFinite(r.mechanics))m.mechanics=unit(r.mechanics!);if(ROOM_KINDS.includes(r.roomKind as RoomKind))m.roomKind=r.roomKind;if(Number.isFinite(r.micDistance))m.micDistance=unit(r.micDistance!);if(r.arp==='off'||r.arp==='cascade'||r.arp==='organic')m.arp=r.arp;for(const k of ['arpRate','arpAmount'] as const)if(Number.isFinite(r[k]))m[k]=unit(r[k]!);if(Number.isInteger(r.resonance)&&r.resonance!>=0&&r.resonance!<12)m.resonance=r.resonance;if(r.midiOff===true)m.midiOff=true;if(r.audioFX===true)m.audioFX=true;if(typeof r.autoAir==='boolean')m.autoAir=r.autoAir;for(const k of ['wear','reactivity'] as const)if(Number.isFinite(r[k]))m[k]=unit(r[k]!);
 if(Number.isInteger(r.second)&&r.second!>=0&&r.second!<=12)m.second=r.second;
 if(Number.isInteger(r.seed))m.seed=r.seed!>>>0;
 if(r.editionNo===2)m.editionNo=2;if(Number.isInteger(r.air)&&r.air!>=0&&r.air!<=22)m.air=r.air;if(m.air===17&&Number.isInteger(r.habitat)&&r.habitat!>0&&r.habitat!<=2047)m.habitat=r.habitat;if(m.air===4&&typeof r.soundId==='string'&&/^[a-f0-9]{64}$/.test(r.soundId))m.soundId=r.soundId;if(Number.isFinite(r.airLevel))m.airLevel=airVolume(r.airLevel);if(YAMAHA_VOICES.some(v=>v.id===r.color))m.color=r.color;for(const k of ['brightness','reverb','chorus'] as const)if(typeof r[k]==='number'&&Number.isFinite(r[k]))m[k]=byte(r[k]!);for(const k of ['presence','shapeA','shapeB','attack','release','velocity','delay','echo','octave','strings','warmth'] as const)if(typeof r[k]==='number'&&Number.isFinite(r[k])){const limits={presence:[0,1],shapeA:[.5,1.5],shapeB:[.5,1.5],attack:[.003,.18],release:[.12,1.8],velocity:[.4,1.15],delay:[0,.8],echo:[0,.45],octave:[-.32,.32],strings:[0,.4],warmth:[0,5]}[k];m[k]=Math.max(limits[0],Math.min(limits[1],r[k]!));}if(YAMAHA_VOICES.some(v=>v.id===r.voice))m.voice=r.voice!;if(typeof r.name==='string'&&r.name.trim())m.name=r.name.trim().slice(0,40);if(typeof r.description==='string'&&!legacyDescriptions.has(r.description))m.description=r.description.slice(0,120);if(YAMAHA_VOICES.some(v=>v.id===r.voice2)&&r.voice2!==m.voice)m.voice2=r.voice2; if(m.voice2)m.fusion=typeof r.fusion==='number'&&Number.isFinite(r.fusion)?Math.max(.15,Math.min(.85,r.fusion)):.5;for(const k of ['family','family2'] as const)if(Number.isInteger(r[k])&&r[k]!>=0&&r[k]!<24)m[k]=r[k];if(typeof r.visualBlend==='number'&&Number.isFinite(r.visualBlend))m.visualBlend=unit(r.visualBlend);for(const k of ['harmony','pan','drift'] as const)if(typeof r[k]==='number'&&Number.isFinite(r[k]))m[k]=k==='pan'?Math.max(-1,Math.min(1,r[k]!)):k==='harmony'?Math.max(0,Math.min(.22,r[k]!)):unit(r[k]!);return m;}

export const INSTRUMENTS:Morph[]=MORPHS.map((m,i)=>{
 const [name,description,voice,color]=([
 ['Intime','Effleure le médium pour révéler le piano électrique.','bosendorfer','stage'],
 ['Réponse','Laisse un silence après un accord pour entendre sa quinte ou son octave.','cfx','vibraphone'],
 ['Éclat','Accentue le sommet d’un accord pour en détacher un reflet aigu.','pop','dx'],
 ['Profondeur','Tiens une basse pour faire entrer l’orgue.','bosendorfer','pipe'],
 ['Cordes','Garde une touche enfoncée pour faire éclore les cordes.','cfx','strings'],
 ['Détaché','Joue staccato pour ponctuer le relâchement au clavecin.','stage','harpsichord']
 ] as const)[i];
 return {...m,voice,name,description,color,strings:0,octave:0,echo:0,delay:0,velocity:i===0?.85:1};
});

// Keep the historic six bases intact for old JSON takes and recipes.
const scenes=[
 ['archipel','Arpège','Tiens un accord de trois notes. Le vibraphone en parcourt les îles.','bosendorfer','vibraphone',54,49,4],
 ['pluie','Cascade','Relâche un accord ensemble. Ses notes retombent de l’aigu vers le grave.','cfx','dx',62,67,13],
 ['vestige','Mémoire','Joue trois à cinq notes séparées, puis laisse le silence les rappeler plus haut.','stage','cfx',49,56,19],
 ['pulsar','Ostinato','Tiens une basse et improvise au-dessus. Une pulsation ternaire prend racine.','pop','stage',63,27,6],
 ['aurore','Legato','Lie deux notes du médium sans lever le premier doigt. Une octave de cordes suit la mélodie.','bosendorfer','strings',44,61,3],
 ['balancier','Trémolo','Garde exactement deux touches enfoncées. Leurs reflets alternent et ralentissent.','dx','harpsichord',59,36,22]
] as const;
for(const [id,name,description,voice,color,brightness,reverb,chorus] of scenes){
 INSTRUMENTS.push({...INSTRUMENTS[0],id,name,description,voice,color,brightness,reverb,chorus,velocity:1});
}
export const CATALOG=[...MORPHS,...INSTRUMENTS.slice(MORPHS.length).map(m=>({...m}))];

// Keep the old factory values for migrating only untouched controls.
const previous=INSTRUMENTS.map(m=>({...m}));
const signatures=[
 ['Velours','Effleure le médium. Le piano électrique se retire sous les accents et laisse le bois du piano à nu.',28,16,0,.79],
 ['Falaise','Pose un accord. Le vibraphone renvoie sa quinte, puis une octave plus lointaine.',61,74,0,.97],
 ['Étincelle','Fais chanter le sommet de l’accord. Les accents projettent un éclat électrique à l’octave.',91,31,9,1.08],
 ['Crypte','Tiens une basse. Un bourdon d’orgue monte sous le piano sombre.',24,93,0,.89],
 ['Marée','Tiens un accord. Les cordes s’ouvrent du grave à l’aigu sous tes doigts.',48,81,4,.93],
 ['Déclic','Joue court. Le clavecin pince la fin de chaque geste sur le piano électrique.',78,9,16,1.05],
 ['Archipel','Tiens trois notes. Le vibraphone voyage entre elles et change de registre à la pédale.',46,57,0,.91],
 ['Averse','Relâche un accord d’un seul geste pour libérer une pluie de notes cristallines.',72,68,22,.95],
 ['Rémanence','Joue trois à cinq notes puis respire. Le piano à queue reprend ton phrasé plus haut.',38,45,34,.86],
 ['Minuit ternaire','Tiens la basse. L’orgue jazz bat à trois temps sous ta main droite.',68,14,7,1.04],
 ['Fil de soie','Lie la mélodie au-dessus de la basse. Les cordes dessinent un fil une octave plus haut.',52,64,3,.94],
 ['Pendule','Tiens deux touches. Le clavecin oscille entre elles jusqu’à l’arrêt.',66,26,41,.9]
] as const;
INSTRUMENTS.forEach((m,i)=>{
 const [name,description,brightness,reverb,chorus,velocity]=signatures[i];
 Object.assign(m,{name,description,brightness,reverb,chorus,velocity});
 if(m.id==='pulsar')m.color='jazz';
});
const firstPress=INSTRUMENTS.map(m=>({...m}));
// A signature is stored on the performance so historical takes keep their articulation.
const voices=[
 ['Velours','bosendorfer','stage','Effleure le médium pour entendre le feutre électrique. Une attaque franche retrouve le bois.'],
 ['Falaise','cfx','vibraphone','Pose une quinte. Son écho revient au vibraphone, puis se perd une octave plus haut.'],
 ['Silex','pop','dx','Frappe le sommet d’un accord. Le clavecin mord et deux éclats électriques se détachent.'],
 ['Crypte','bosendorfer','pipe','Garde une basse. Un bourdon surgit sous le piano et rejoint le grand orgue.'],
 ['Nef','pipe','strings','Tiens un accord d’orgue. Les cordes entrent par vagues du grave à l’aigu.'],
 ['Sémaphore','harpsichord','stage','Pique les touches. Un piano électrique répond au claquement du clavecin.'],
 ['Archipel','stage','vibraphone','Tiens trois notes et ouvre la pédale. L’arpège traverse les octaves avec des accents décalés.'],
 ['Porcelaine','vibraphone','dx','Laisse résonner un accord puis lâche tout. Les éclats tombent de haut en bas.'],
 ['Palimpseste','stage','cfx','Joue trois à cinq notes. À pleine morphose, leur souvenir revient à rebours, dans le grave.'],
 ['Fièvre','jazz','stage','Tiens le grave. Pousse la morphose pour faire basculer le battement en 3 + 3 + 2.'],
 ['Fil de soie','cfx','strings','Lie deux notes. Une ligne de cordes accompagne ta mélodie au-dessus du grave.'],
 ['Vertige','dx','harpsichord','Tiens deux notes et ouvre la morphose. La note supérieure monte à l’octave puis revient.']
] as const;
INSTRUMENTS.forEach((m,i)=>{
 const [name,voice,color,description]=voices[i];
 Object.assign(m,{editionNo:2,name,voice,color,description});
});
export function loadTone(m:Morph,raw:unknown){
 const old=[...previous,...firstPress].find(x=>x.id===m.id&&x.name===(raw as Partial<Morph>)?.name);
 if(!old||!raw||typeof raw!=='object')return normalizeMorph(m,raw);
 const saved={...raw} as Partial<Morph>;
 if(!saved.editionNo&&saved.name===old.name){
   for(const k of Object.keys(old) as (keyof Morph)[])if(saved[k]===old[k])delete saved[k];
 }
 return normalizeMorph(m,saved);
}

const patine=[
 ['Cachemire','Effleure le médium. Une octave grave enveloppe les notes douces.','bosendorfer','cfx',25,27,.64],
 ['Ivoire','Détache le haut de tes accords. Une attaque claire, presque sèche.','cfx','pop',72,12,.98],
 ['Acajou','Pose une basse. Un second piano lui donne du corps.','bosendorfer','pop',39,35,.89],
 ['Sépia','Joue doucement pour faire apparaître un double légèrement en retard.','pop','bosendorfer',22,18,.73],
 ['Polaroïd','Accentue une note pour révéler deux reflets décalés.','cfx','bosendorfer',51,38,.85],
 ['Fantôme','Laisse un silence. La dernière note revient de loin.','bosendorfer','cfx',38,84,.82],
 ['Spirale','Tiens un accord de trois notes. Le piano le parcourt en montant.','cfx','bosendorfer',62,45,.92],
 ['Ressac','Laisse respirer chaque note pour écouter une vague de doubles.','bosendorfer','cfx',44,63,.83],
 ['Métronome brisé','Garde une basse. La pulsation trébuche tous les quatre temps.','pop','cfx',58,25,.94],
 ['Fêlure','Marque un accent. Un fragment de piano se répète en accélérant.','bosendorfer','pop',32,34,.81],
 ['Pixel','Pique un aigu. Deux grains de piano se répondent à l’octave.','pop','cfx',82,21,.91],
 ['Rémanence','Joue trois notes puis attends. Un fragment de ta phrase se désagrège.','cfx','bosendorfer',42,68,.8]
] as const;
export const PATINE:Morph[]=patine.map(([name,description,voice,color,brightness,reverb,velocity],i)=>({
 ...INSTRUMENTS[0],id:'pat'+i,name,description,voice,color,brightness,reverb,velocity,chorus:i===3?15:i===4?9:0
}));
CATALOG.push(...PATINE);
export const RESONANCE:Morph[]=particles.map(([name,description,voice,color],i)=>({
 ...INSTRUMENTS[0],id:'cosmos'+i,name,description,voice,color,
 brightness:[28,62,54,24,46,34,72,48,33,38,57,51][i],reverb:47+i*3,velocity:i===0?.73:.91
}));
CATALOG.push(...RESONANCE);
export const ALL=[...INSTRUMENTS,...PATINE,...RESONANCE];

// Preserve storage and MIDI indices across editions. Only the stage order changes.
// Fixed factory order. Keep saved MIDI indices and custom voices intact.
const colours=[
 'Piano rond, doublé d’un velours électrique.',
 'Piano ample et éclats de vibraphone.',
 'Piano pop, attaque pincée et reflets électriques.',
 'Piano sombre et profondeur d’orgue.',
 'Orgue ample bordé de cordes.',
 'Clavecin sec et piano électrique grave.',
 'Piano électrique et perles de vibraphone.',
 'Vibraphone clair aux reflets de verre.',
 'Piano électrique sur un fond de piano grave.',
 'Piano jazz et battement électrique.',
 'Piano clair enveloppé de cordes.',
 'Piano numérique et fil de clavecin aigu.',
 'Piano doux à la doublure grave.',
 'Piano brillant à l’attaque nette.',
 'Deux pianos superposés dans le grave.',
 'Piano assourdi, légèrement voilé.',
 'Piano lumineux doublé à l’octave.',
 'Piano lointain à la traîne sombre.',
 'Piano clair aux harmoniques hautes.',
 'Piano rond et reflets en vagues.',
 'Piano pop aux accents graves.',
 'Piano mat et éclats brefs.',
 'Piano perlé, très aigu.',
 'Deux pianos fondus dans une longue résonance.',
 'Piano feutré parsemé de grains électriques.',
 'Piano clair et tintements de vibraphone.',
 'Deux couleurs de piano électrique superposées.',
 'Piano profond renforcé à l’octave grave.',
 'Piano clair et halo électrique latéral.',
 'Piano doux fondu dans les cordes.',
 'Vibraphone et scintillement numérique.',
 'Piano électrique et vagues de cordes graves.',
 'Piano et cordes aériennes.',
 'Piano sombre aux traces électriques.',
 'Piano électrique et cloches suspendues.',
 'Piano ample et résonance numérique aiguë.'
]
const legacyDescriptions=new Set([...ALL,...previous,...firstPress,...CATALOG].map(m=>m.description))
ALL.forEach((m,i)=>{m.description=colours[i];CATALOG[i].description=colours[i]})

const featured=new Set([0,1,4,6,10, 12,15,17,21,22, 24,25,27,32,35]);
export const variants=new Set(ALL.filter((_,i)=>!featured.has(i)).map(m=>m.id));
export function stageOrder(world:number){
 return ALL.map((_,i)=>i).filter(i=>i>=world&&i<world+12&&!variants.has(ALL[i].id));
}


