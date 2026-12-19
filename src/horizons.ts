import {ALL,type Morph} from './morph.ts'
export const HORIZONS = [
 {id:'felt',name:'Velours',description:'Intime, feutré. Une chaleur qui naît du toucher doux.',horizonKind:1,brightness:32,reverb:38,presence:.66,air:5,airLevel:.22,wear:.18,octave:-.12},
 {id:'pat0',name:'Brindilles',description:'De fines matières de bois et de papier accompagnent les notes.',horizonKind:2,brightness:59,reverb:44,presence:.58,air:17,habitat:7,airLevel:.65,wear:.30},
 {id:'pat7',name:'Ressac',description:'Des vagues souples s’élargissent autour de chaque phrase.',horizonKind:3,brightness:51,reverb:85,presence:.72,air:1,airLevel:.45,wear:.20},
 {id:'cosmos5',name:'Brume',description:'De longues résonances aériennes, lentes et transparentes.',horizonKind:4,brightness:43,reverb:100,presence:.68,air:11,airLevel:.41,wear:.23},
 {id:'noir',name:'Braise',description:'Des graves profonds et une matière chaude, presque minérale.',horizonKind:5,brightness:26,reverb:54,presence:.70,air:12,airLevel:.36,wear:.34,octave:-.20},
 {id:'cosmos6',name:'Cristal',description:'Les accents font apparaître de fines lueurs harmoniques.',horizonKind:6,brightness:82,reverb:55,presence:.65,air:2,airLevel:.38,wear:.20},
 {id:'pat11',name:'Sillage',description:'De brefs reflets de tes notes s’effacent derrière la mélodie.',horizonKind:7,brightness:58,reverb:68,presence:.66,air:7,airLevel:.27,wear:.28},
 {id:'aurore',name:'Canopée',description:'Une pluie légère, des scintillements et des résonances mouvantes.',horizonKind:8,brightness:64,reverb:77,presence:.66,air:9,airLevel:.39,wear:.23},
].map(recipe=>({...ALL.find(x=>x.id===recipe.id)!,...recipe,seed:2147+recipe.horizonKind*103,autoAir:true,release:.42+recipe.reverb/220,reactivity:.55})) satisfies Morph[]

type Echo={offset:number;delay:number;attack:number;length:number;gain:number;type:OscillatorType;side:number}
export function responsePlan(kind:number|undefined,n:number,v:number,gap:number,density:number,reverb:number,legacyOctave=0):Echo[]{
 const level=v/127,space=.75+reverb/200
 const damp=1/(1+.38*Math.max(0,density-1))
 const echo=(offset:number,delay:number,attack:number,length:number,gain:number,type:OscillatorType='sine',side=0):Echo=>({
  offset,delay,attack,length:length*space,gain:gain*damp,type,side
 })
 if(!kind)return [echo(legacyOctave<0?-12:12,0,.07,1.3,.024)]
 // The eight signatures differ in articulation, register, delay and density.
 // All tonal replies are octaves of played keys, never a competing harmony.
 switch(kind){
 case 1:return level<.78&&gap>.09?[echo(-12,.01,.14,1.6,.044*(1-level*.45),'sine')]:[]
 case 2:return gap>.22?[echo(12,.045,.02,.35,.028,'triangle',.15)]:[]
 case 3:return gap>.18?[echo(12,.12,.31,2.4,.039,'sine',-.15)]:[]
 case 4:return gap>.25?[echo(12,.09,.38,2.6,.036,'sine',.42),echo(24,.19,.4,2.1,.014,'sine',-.42)]:[]
 case 5:return n<72&&gap>.19?[echo(-12,.04,.16,2.2,.045,'triangle')]:[]
 case 6:return level>.44&&gap>.10?[echo(12,.035,.012,.75,.032,'triangle',.22),echo(24,.10,.018,.48,.015,'sine',-.23)]:[]
 case 7:return gap>.24?[echo(12,.16,.045,.63,.039,'sine',-.26),echo(12,.47,.04,.60,.019,'sine',.26)]:[]
 case 8:return gap>.16?[echo(12,.07,.07,1.2,.030,'sine',-.32),echo(24,.21,.03,.7,.015,'triangle',.32)]:[]
 default:return []
 }
}
export function octaveNote(n:number,offset:number){let target=n+offset;while(target>108)target-=12;while(target<21)target+=12;return target}
