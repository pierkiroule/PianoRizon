import React,{useState} from 'react';
import {ALL as MORPHS,type Morph} from './morph';
import {cross} from './genetics';
import {ATELIER,orizonColor} from './sunset';
import type {Study} from './collection';
type Choice={key:string;name:string;morph:Morph;color:string};
export function Fusion({studies,preview,world}:{world:number;studies:Study[];preview:(m:Morph)=>void}){
 const choices:Choice[]=[...MORPHS.slice(world,world+12).map((m,i)=>({key:m.id,name:m.name,morph:{...m,name:m.name},color:ATELIER[i+world]?.color??orizonColor(m,i+world)})),...studies.map(s=>({key:s.id,name:s.name,morph:{...s.morph,name:s.name},color:orizonColor(s.morph,Math.max(0,MORPHS.findIndex(m=>m.id===s.morph.id)))}))];
 const [a,setA]=useState(choices[0]?.key??''),[b,setB]=useState(choices[2]?.key??choices[0]?.key??''),[slot,setSlot]=useState(0),[result,setResult]=useState<Morph|null>(null),[generation,setGeneration]=useState(0),[weight,setWeight]=useState(.5);
 const left=choices.find(c=>c.key===a)??choices[0],right=choices.find(c=>c.key===b)??choices[2]??choices[1]??choices[0];
 if(!left||!right)return <section className="lab"><p className="lab-hint">Aucun Orizon disponible pour la fusion.</p></section>;
 function select(key:string,target=slot){if(target===0){setA(key);setSlot(1);}else{setB(key);setSlot(0);}setResult(null);}
 const color=(m:Morph)=>orizonColor(m,Math.max(0,MORPHS.findIndex(x=>x.id===m.id)));
 function fuse(){const m=cross(left.morph,right.morph,weight);setResult(m);setGeneration(n=>n+1);}
 return <section className="lab"><p className="lab-hint">Choisis deux O° puis fusionne-les. Tu pourras affiner le résultat dans Chimiste.</p>
 <div className="fusion-stage"><div className="fusion-equation">
 {[left,right].map((c,i)=><React.Fragment key={i}>{i===1&&<span className="fusion-sign">+</span>}<button className={'parent '+(slot===i?'active':'')} onClick={()=>setSlot(i)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const k=e.dataTransfer.getData('text/plain');if(choices.some(x=>x.key===k))select(k,i);}}><span className="living-orb" style={{'--orb':c.color} as React.CSSProperties}/><strong>{c.name}</strong><small>Parent {i+1}</small></button></React.Fragment>)}
 <span className="fusion-sign">=</span><div className="parent child"><span key={generation} className={'living-orb '+(result?'born':'unborn')} style={{'--orb':result?color(result):'#8e94a0'} as React.CSSProperties}/><strong>{result?'Nouvel Orizon':'?'}</strong><small>Découverte</small></div></div>
 <label className="fusion-balance"><span>Équilibre entre les deux sons</span><input aria-label="Influence des parents" type="range" min=".15" max=".85" step=".05" value={weight} onChange={e=>{setWeight(Number(e.target.value));setResult(null);}}/></label>
 <div className="lab-actions"><button className="primary" onClick={fuse}>{result?'Une autre fusion':'Fusionner'}</button>{result&&<button onClick={()=>preview(result)}>Affiner dans Chimiste →</button>}</div></div>
 <p className="lab-hint">Choisis deux soleils ou dépose-les dans les emplacements. Chaque fusion donne une variation jouable.</p>
 <div className="orb-library">{choices.map(c=><button draggable onDragStart={e=>e.dataTransfer.setData('text/plain',c.key)} key={c.key} onClick={()=>select(c.key)} aria-pressed={a===c.key||b===c.key}><span className="living-orb" style={{'--orb':c.color} as React.CSSProperties}/><span>{c.name}</span></button>)}</div>
 </section>;
}

import {BASES,compose,initialRecipe,type Recipe} from './labRecipe';
import {YAMAHA_VOICES} from './yamaha';
export function Lab({studies,preview}:{studies:Study[];preview:(m:Morph)=>void}){
 const [r,setR]=useState<Recipe>(()=>({...initialRecipe,levels:[...initialRecipe.levels]})),[focus,setFocus]=useState(0);
 const m=compose(r),color=orizonColor(m,0),active=r.levels.filter((v,i)=>i!==7&&v>0).length;
 const level=(i:number,v:number)=>setR(old=>({...old,levels:old.levels.map((x,j)=>j===i?v:x)}));
 const set=<K extends keyof Recipe,>(k:K,v:Recipe[K])=>setR(old=>({...old,[k]:v}));
 // Index 7 controls a software preview envelope, unavailable on the USB piano.
 const nativeSlots=BASES.map((_,i)=>i).filter(i=>i!==7);
 const angle=(i:number)=>nativeSlots.indexOf(i)*2*Math.PI/nativeSlots.length;
 const polar=(i:number,rad:number)=>[180+rad*Math.sin(angle(i)),180-rad*Math.cos(angle(i))];
 const select=(i:number)=>{setFocus(i);if(!r.levels[i])level(i,50);};
 return <section className="radial-lab">

 <header className="section-lead"><div><p>Touche un ingrédient du cercle, ajuste sa quantité puis touche Jouer au centre.</p></div><span className="lab-index">{String(active).padStart(2,'0')}<small> / {nativeSlots.length}</small></span></header>
 <div className="lab-instrument" style={{'--core':color} as React.CSSProperties}>
 <div className="matrix"><svg viewBox="0 0 360 360" aria-hidden="true">
 <defs><radialGradient id="core-light"><stop offset="0" stopColor={color} stopOpacity=".32"/><stop offset=".7" stopColor={color} stopOpacity=".08"/><stop offset="1" stopColor={color} stopOpacity="0"/></radialGradient></defs>
 {[55,85,116,132].map(rad=><circle key={rad} cx="180" cy="180" r={rad} fill="none" stroke="currentColor" opacity={rad===132?.22:.08} strokeWidth=".7"/>)}
 {Array.from({length:120},(_,i)=>{const a=i*Math.PI/60;return <line key={i} x1={180+128*Math.sin(a)} y1={180+128*Math.cos(a)} x2={180+(i%10===0?135:131)*Math.sin(a)} y2={180+(i%10===0?135:131)*Math.cos(a)} stroke="currentColor" opacity={i%10===0?.45:.15} strokeWidth=".7"/>})}
 {r.levels.map((v,i)=>{const [x,y]=polar(i,112);return i!==7&&v>0&&<path key={i} d={`M${x} ${y} Q${180+35*Math.cos(i)} ${180+35*Math.sin(i)} 180 180`} className="matrix-link" fill="none" stroke={color} strokeWidth={.7+v*.025} opacity={.3+v*.006}/>})}
 <circle cx="180" cy="180" r="70" fill="url(#core-light)"/>
 {r.levels.map((v,i)=>i!==7&&v>0&&<ellipse key={i} className="matrix-petal" cx="180" cy="180" rx={26+v*.19} ry={23+v*.17} transform={`rotate(${angle(i)*180/Math.PI} 180 180)`} fill={color} fillOpacity=".04" stroke={color} strokeOpacity=".7" strokeWidth=".8"/>)}
 </svg>
 {nativeSlots.map(i=>{const b=BASES[i];const [x,y]=polar(i,112);return <button key={b.name} className={'matrix-node '+(r.levels[i]?'linked ':'')+(focus===i?'focus':'')} style={{left:x/3.6+'%',top:y/3.6+'%','--strength':r.levels[i]/100} as React.CSSProperties} aria-label={b.name+' '+r.levels[i]+' pour cent'} aria-pressed={r.levels[i]>0} onClick={()=>select(i)}><span className="node-dot"/><span className="node-name">{b.name}</span></button>})}
 <button className="matrix-core" aria-label="Jouer le nouvel Orizon" onClick={()=>preview(m)}><span>O°</span><small>Jouer</small></button></div>
 <div className="ingredient-editor"><div className="ingredient-title"><span className="eyebrow">INGRÉDIENT {String(nativeSlots.indexOf(focus)+1).padStart(2,'0')}</span><button className="text-action" onClick={()=>level(focus,r.levels[focus]?0:50)}>{r.levels[focus]?'Retirer':'Relier'}</button></div>
 <div className="ingredient-name"><h2>{BASES[focus].name}</h2><strong>{r.levels[focus]}<small>%</small></strong></div><p>{BASES[focus].hint}</p>
 <input type="range" min="0" max="100" value={r.levels[focus]} onChange={e=>level(focus,+e.target.value)} aria-label={'Dosage '+BASES[focus].name}/>
 {focus===0&&<div className="ingredient-options"><label>Voix principale<select value={r.voice} onChange={e=>set('voice',e.target.value as Recipe['voice'])}>{YAMAHA_VOICES.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label><label>Voix associée<select value={r.voice2} onChange={e=>set('voice2',e.target.value as Recipe['voice2'])}>{YAMAHA_VOICES.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label></div>}
 {focus===2&&<div className="ingredient-options"><button aria-pressed={r.low} onClick={()=>set('low',true)}>Grave</button><button aria-pressed={!r.low} onClick={()=>set('low',false)}>Aigu</button></div>}
 {focus===4&&<label className="ingredient-delay">Intervalle · {Math.round(r.delay*1000)} ms<input aria-label="Intervalle des échos" type="range" min=".08" max=".8" step=".01" value={r.delay} onChange={e=>set('delay',+e.target.value)}/></label>}
 {focus===10&&<div className="ingredient-options"><button aria-pressed={r.left} onClick={()=>set('left',true)}>Gauche</button><button aria-pressed={!r.left} onClick={()=>set('left',false)}>Droite</button></div>}
 {focus===11&&<div className="ingredient-options"><button aria-pressed={r.dark} onClick={()=>set('dark',true)}>Sombre</button><button aria-pressed={!r.dark} onClick={()=>set('dark',false)}>Clair</button></div>}
 </div></div>
 <div className="lab-bottom"><button className="text-action" onClick={()=>setR({...initialRecipe,levels:[...initialRecipe.levels]})}>Réinitialiser</button><button className="primary" onClick={()=>preview(m)}>Essayer au piano <span>↗</span></button></div>
 <p className="lab-hint">Le cercle crée un nouvel instrument à partir de tes ingrédients.</p>
 </section>;
}

