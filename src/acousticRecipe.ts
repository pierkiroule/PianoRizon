import {ALL,unit,type Morph} from './morph.ts';

// Eight acoustic perspectives, not eight different instruments. Old MIDI takes
// retain their original morph data; only the V2 playing surface uses these recipes.
const recipes = [
 ['Feutre','Intime, doux, proche',32,.53,.60,.18,25],
 ['Bois','Corps chaud, nuances naturelles',48,.66,.55,.27,20],
 ['Clair','Attaque préservée, médium ouvert',66,.34,.64,.24,16],
 ['Nocturne','Grave velouté, salle discrète',25,.65,.76,.35,37],
 ['Velours','Résonances feutrées, image large',36,.72,.83,.36,42],
 ['Chambre','Piano proche dans une petite pièce',43,.48,.72,.48,51],
 ['Cascade','Arpèges délicats, espace ouvert',46,.44,.77,.40,36],
 ['Horizon','Profondeur, air et grande scène',50,.58,.91,.72,75],
] as const;
export const ACOUSTIC_PRESETS:Morph[]=recipes.map(([name,description,brightness,presence,pan,micDistance,reverb],i)=>({
 ...ALL[i],name,description,acoustic:true,voice:'cfx',voice2:undefined,color:undefined,
 brightness,presence,pan,micDistance,reverb,velocity:1,chorus:0,echo:0,delay:.32,strings:0,octave:0,harmony:0,
 warmth:0,arp:i===6?'cascade':'off',arpRate:.42,arpAmount:.28,
}));
export function acousticRecipe(m:Morph,index=0):Morph{
 const base=ACOUSTIC_PRESETS[index]??ACOUSTIC_PRESETS[0];
 return {...(m.acoustic?m:{...base, name:m.name===ALL[index]?.name?base.name:m.name}),acoustic:true,
  voice:'cfx',voice2:undefined,color:undefined,strings:0,octave:0,harmony:0,resonance:undefined};
}
export function acousticParams(m:Morph,mix:number){
 const x=unit(mix),felt=1-unit(m.brightness/127),body=unit(m.presence??.5),
  width=unit(Math.abs(m.pan??.65)),distance=unit(m.micDistance??.3),room=unit(m.reverb/127),
  echo=unit(m.echo/.45),chorus=unit(m.chorus/127);
 // Share a fixed auxiliary gain budget between overlapping effects.
 const budget=1/(1+.40*room+.35*echo+.25*chorus+.20*distance);
 return {x,felt,body,width,distance,room,echo,chorus,budget,level:x*body*budget};
}
