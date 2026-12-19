export type Sound={id:string;name:string};
const buffers=new Map<string,AudioBuffer>();
export const bufferFor=(id:string)=>buffers.get(id);
export function releaseExcept(ids:string[]){
 for(const key of buffers.keys())if(!ids.includes(key))buffers.delete(key);
}
async function store<T>(write:boolean,action:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const db=await new Promise<IDBDatabase>((ok,fail)=>{
   const r=indexedDB.open('pianorizon-sounds',1);
   r.onupgradeneeded=()=>r.result.createObjectStore('files');
   r.onerror=()=>fail(r.error);r.onsuccess=()=>ok(r.result);
 });
 try{return await new Promise<T>((ok,fail)=>{
   const tx=db.transaction('files',write?'readwrite':'readonly');
   const r=action(tx.objectStore('files'));
   tx.oncomplete=()=>ok(r.result);tx.onabort=()=>fail(tx.error);
 });}finally{db.close();}
}
export async function listSounds():Promise<Sound[]>{
 const keys=await store(false,s=>s.getAllKeys());
 return keys.map(k=>({id:String(k).slice(0,64),name:String(k).slice(65)}));
}
export async function loadSound(c:BaseAudioContext,id:string,file?:File):Promise<Sound>{
 if(file&&(!/\.(wav|mp3|m4a|aac|ogg|opus|webm|flac|mp4)$/i.test(file.name)||file.size>40*1024*1024))throw Error('Choisis un fichier audio de 40 Mo maximum.');
 if(!file){
   const item=(await listSounds()).find(x=>x.id===id);
   if(!item)throw Error('Son absent de ce navigateur. Réimporte le fichier original dans Mes sons.');
   if(buffers.has(id))return item;
   file=await store(false,s=>s.get(id+':'+item.name));
 }
 if(!file)throw Error('Fichier introuvable.');
 const bytes=await file.arrayBuffer();
 const importing=!id;
 if(importing)id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 const sound=await c.decodeAudioData(bytes).catch(()=>{throw Error('Ce son est illisible. Essaie un fichier WAV ou MP3 non protégé.');});
 if(sound.duration>180||sound.numberOfChannels>2)throw Error('Choisis un son mono ou stéréo de 3 minutes maximum.');
 const name=file.name;
 if(importing&&!(await listSounds()).some(x=>x.id===id)){
   await store(true,s=>s.put(file,id+':'+name)).catch(()=>{throw Error('Stockage local indisponible ou plein.');});
 }
 buffers.set(id,sound);
 return {id,name};
}
export function removeSound(x:Sound){return store(true,s=>s.delete(x.id+':'+x.name));}

