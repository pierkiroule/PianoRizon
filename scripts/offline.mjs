import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Resvg} from '@resvg/resvg-js';
for(const width of [192,512]){
 const icon=new Resvg(readFileSync('public/icon.svg'),{fitTo:{mode:'width',value:width}});
 writeFileSync('dist/icon-'+width+'.png',icon.render().asPng());
}
const files=readdirSync('dist',{recursive:true,withFileTypes:true}).filter(x=>x.isFile()&&x.name!=='sw.js'&&!x.name.endsWith('.gz')).map(x=>(x.parentPath+'/'+x.name).replace(/^dist\//,'')).sort();
const hash=createHash('sha256');
for(const f of files)hash.update(f).update(readFileSync('dist/'+f));
writeFileSync('dist/sw.js',`
const prefix='pianorizon-'+self.registration.scope+'-',name=prefix+'${hash.digest('hex').slice(0,14)}';
const files=${JSON.stringify(files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
 const url=new URL(req.url);
 if(url.pathname===new URL(self.registration.scope).pathname)url.pathname+='index.html';
 if(req.mode==='navigate'){
  // Always prefer the current published interface when online; the cached shell is only a fallback.
  e.respondWith(fetch(req,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Navigation indisponible');return r;}).catch(()=>caches.open(name).then(c=>c.match(url.href,{ignoreSearch:true}))));
  return;
 }
 e.respondWith(caches.open(name).then(c=>c.match(url.href,{ignoreSearch:true})).then(r=>r||fetch(req)));
});
`);
