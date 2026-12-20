import {ALL,unit,type Morph} from './morph.ts';
import {roomKind,ROOMS} from './acousticSpace.ts';

// Eight acoustic signatures of the same native piano. Stable IDs preserve saved
// pieces; historical MIDI arrangements are deliberately not rewritten.
const recipes = [
 ['Intime','Feutre doux · mécanique proche',32,.53,.72,.18,25,.66,'studio',0],
 ['Bois','Corps chaud · présence naturelle',48,.66,.55,.27,20,.48,'salon',0],
 ['Clair','Attaque naturelle · studio ouvert',66,.34,.64,.24,16,.22,'studio',0],
 ['Pluviale','Piano doux · pluie de fond',28,.61,.76,.35,37,.52,'salon',19],
 ['Patine','Grain vinyle · velours analogique',36,.58,.73,.26,28,.50,'studio',18],
 ['Chambre','Piano proche · petite pièce',43,.48,.72,.48,51,.58,'salon',0],
 ['Sacré','Résonances profondes · cathédrale',46,.62,.85,.58,82,.30,'cathedrale',0],
 ['Horizon','Grand espace · air et profondeur',50,.58,.91,.72,65,.26,'concert',0],
] as const;
export const ACOUSTIC_PRESETS:Morph[]=recipes.map(([name,description,brightness,presence,pan,micDistance,reverb,mechanics,roomKind,air],i)=>({
 ...ALL[i],name,description,acoustic:true,voice:'cfx',voice2:undefined,color:undefined,
 brightness,presence,pan,micDistance,reverb,mechanics,roomKind,air,airLevel:.32,autoAir:false,
 velocity:1,chorus:0,echo:0,delay:.32,strings:0,octave:0,harmony:0,
 warmth:0,arp:'off',arpRate:.42,arpAmount:.28,
}));
export function acousticRecipe(m:Morph,index=0):Morph{
 const base=ACOUSTIC_PRESETS[index]??ACOUSTIC_PRESETS[0];
 return {...(m.acoustic?m:{...base,name:m.name===ALL[index]?.name?base.name:m.name}),acoustic:true,
  mechanics:unit(m.acoustic?(m.mechanics??base.mechanics!):base.mechanics!),roomKind:m.acoustic&&m.roomKind?roomKind(m):base.roomKind,
  voice:'cfx',voice2:undefined,color:undefined,strings:0,octave:0,harmony:0,resonance:undefined,
  arp:'off',chorus:0,echo:0,midiOff:false,velocity:1};
}
export function acousticParams(m:Morph,mix:number){
 const x=unit(mix),felt=1-unit(m.brightness/127),body=unit(m.presence??.5),
  width=unit(Math.abs(m.pan??.65)),distance=unit(m.micDistance??.3),room=unit(m.reverb/127),
  echo=unit(m.echo/.45),chorus=unit(m.chorus/127);
 const budget=1/(1+.40*room+.35*echo+.25*chorus+.20*distance+.25*unit(m.mechanics??0));
 return {x,felt,body,width,distance,room,echo,chorus,budget,level:x*body*budget,roomSend:ROOMS[roomKind(m)].send};
}
