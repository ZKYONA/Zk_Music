import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

function offlineStudio():Plugin{
 return {
  name:"zk-offline-studio",apply:"build",enforce:"post",
  generateBundle(_options,bundle){
   const names=[...new Set(["index.html","manifest.webmanifest","icons/zk-192.png","icons/zk-512.png","worklets/noise-gate.js",...Object.keys(bundle).filter(n=>!n.endsWith(".map"))])].sort();
   const hash=createHash("sha256").update("zk-sw-v1").update(JSON.stringify(names));
   for(const file of ["manifest.webmanifest","icons/zk-192.png","icons/zk-512.png","worklets/noise-gate.js"])hash.update(readFileSync(new URL(`./public/${file}`,import.meta.url)));
   for(const item of Object.values(bundle)){hash.update(item.type==="chunk"?item.code:item.source);}
   const version=hash.digest("hex").slice(0,16);
   const source=`
const PREFIX="zk-studio:"+self.registration.scope+":";
const CACHE=PREFIX+${JSON.stringify(version)};
const FILES=${JSON.stringify(names)};
const URLS=FILES.map(p=>new URL(p,self.registration.scope).href);
const ALLOWED=new Set(URLS);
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
  event.respondWith((async()=>{try{return await fetch(request);}catch{return (await caches.open(CACHE)).match(HOME).then(r=>r||Response.error());}})());return;
 }
 if(!ALLOWED.has(url.href))return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE);return (await cache.match(request))||fetch(request);})());
});
`;
   this.emitFile({type:"asset",fileName:"sw.js",source});
  }
 };
}
export default defineConfig({
 plugins:[react(),offlineStudio()],
 server:{host:"127.0.0.1",port:5173},
 build:{target:"es2022"},
});
