import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import {createHash} from "node:crypto";
import {readFileSync,readdirSync,writeFileSync} from "node:fs";
import {resolve,relative,join} from "node:path";

function offlineStudio():Plugin{
 let outputDir="";
 return {
  name:"zk-offline-studio",apply:"build",enforce:"post",
  configResolved(config){outputDir=resolve(config.root,config.build.outDir);},
  closeBundle(){
   // Vite emits worker chunks and copies public files separately from the main bundle.
   // Walk the completed output instead of relying on a partial Rollup asset list.
   function walk(dir:string):string[]{
    return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(join(dir,entry.name)): [join(dir,entry.name)]);
   }
   const names=walk(outputDir).map(file=>relative(outputDir,file).replace(/\\/g,"/")).filter(name=>name!=="sw.js"&&!name.endsWith(".map")).sort();
   const hash=createHash("sha256").update("zk-sw-v3").update(JSON.stringify(names));
   for(const name of names)hash.update(readFileSync(join(outputDir,name)));
   const version=hash.digest("hex").slice(0,16);
   const source=`
const PREFIX="zk-studio:"+self.registration.scope+":";
const CACHE=PREFIX+${JSON.stringify(version)};
const FILES=${JSON.stringify(names)};
const URLS=FILES.map(p=>new URL(p,self.registration.scope).href);
const ALLOWED=new Set(URLS);
const STATIC_PATHS=new Map(URLS.map(url=>[new URL(url).pathname,url]));
const HOME=new URL("index.html",self.registration.scope).href;
self.addEventListener("install",event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(URLS.map(url=>new Request(url,{cache:"reload"})))));
});
self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);await self.clients.claim();})());
});
self.addEventListener("fetch",event=>{
 const request=event.request;if(request.method!=="GET")return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 if(request.mode==="navigate"&&url.href.startsWith(self.registration.scope)){
  // Serve a coherent shell from the active version; updates activate after existing tabs close.
  event.respondWith((async()=>{const cache=await caches.open(CACHE);return (await cache.match(HOME,{ignoreVary:true}))||fetch(request);})());return;
 }
 const key=ALLOWED.has(url.href)?url.href:STATIC_PATHS.get(url.pathname);
 if(!key)return;
 // Cache keys are canonical build URLs; browser reload/cache modes and query strings must not change the lookup.
 event.respondWith((async()=>{const cache=await caches.open(CACHE);return (await cache.match(key,{ignoreVary:true}))||fetch(request);})());
});
`;
   writeFileSync(join(outputDir,"sw.js"),source);
  }
 };
}
export default defineConfig({
 plugins:[react(),offlineStudio()],
 server:{host:"127.0.0.1",port:5173},
 build:{target:"es2022"},
});
