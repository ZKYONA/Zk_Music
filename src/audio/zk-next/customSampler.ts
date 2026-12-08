import {validVelocityLayer} from "./sampleSelection.ts";
import type {InstrumentSample} from "./sequencer";
export const SAMPLE_MAX_BYTES=16*1024*1024;
export interface CustomSample {id:string;name:string;root:number;channels:Float32Array[];velocity?:number}
export function validSampleId(id:unknown):id is string{return typeof id==="string"&&/^[a-f0-9]{64}$/.test(id);}
export function normalizeSample(channels:Float32Array[],root:number):InstrumentSample{
 if(!Number.isInteger(root)||root<24||root>96||channels.length<1||channels.length>2||!channels[0]?.length||channels[0].length>48000*6||channels.some(c=>!(c instanceof Float32Array)||c.length!==channels[0].length))throw new Error("Muestra inválida.");
 let peak=0;for(const ch of channels)for(const x of ch)if(Number.isFinite(x))peak=Math.max(peak,Math.abs(x));
 if(peak<1e-5)throw new Error("Muestra silenciosa.");
 let start=0;while(start<Math.min(channels[0].length-1,5760)&&channels.every(ch=>Math.abs(ch[start])<peak*.005))start++;
 const gain=Math.min(4,.9/peak);
 return {root,channels:channels.map(ch=>Float32Array.from(ch.subarray(start),x=>Number.isFinite(x)?x*gain:0))};
}
async function openDb():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{const r=indexedDB.open("zk-music-sampler",1);r.onupgradeneeded=()=>r.result.createObjectStore("samples",{keyPath:"id"});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(new Error("Almacenamiento de muestras bloqueado."));});
}
export async function readCustomSample(id:string):Promise<CustomSample>{
 if(!validSampleId(id))throw new Error("Identificador de muestra inválido.");
 const db=await openDb();try{return await new Promise((resolve,reject)=>{const r=db.transaction("samples","readonly").objectStore("samples").get(id);r.onsuccess=()=>{if(!r.result)reject(new Error("Falta la muestra personal. Importa el mismo archivo y nota raíz."));else resolve(r.result as CustomSample);};r.onerror=()=>reject(r.error);});}finally{db.close();}
}
export async function listCustomSamples():Promise<CustomSample[]>{
 const db=await openDb();try{return await new Promise((resolve,reject)=>{const r=db.transaction("samples","readonly").objectStore("samples").getAll();r.onsuccess=()=>resolve(r.result as CustomSample[]);r.onerror=()=>reject(r.error);});}finally{db.close();}
}
export async function importCustomSample(file:File,root:number,velocity?:number):Promise<CustomSample>{
 if(velocity!==undefined&&!validVelocityLayer(velocity))throw Error("Intensidad inválida.");
 if(!Number.isInteger(root)||root<24||root>96||file.size<1||file.size>SAMPLE_MAX_BYTES)throw new Error("Elige una muestra de hasta 16 MiB y una nota raíz válida.");
 const bytes=await file.arrayBuffer(),tagged=new Uint8Array(bytes.byteLength+(velocity===undefined?1:2));tagged.set(new Uint8Array(bytes));tagged[bytes.byteLength]=root;if(velocity!==undefined)tagged[bytes.byteLength+1]=velocity;
 const id=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",tagged)),v=>v.toString(16).padStart(2,"0")).join("");
 const ctx=new OfflineAudioContext(2,1,48000),audio=await ctx.decodeAudioData(bytes);
 if(audio.duration>6.00003||audio.length<2||audio.numberOfChannels>2)throw new Error("Usa un sonido mono o estéreo de hasta seis segundos.");
 const sample:CustomSample={id,name:file.name.slice(0,120),...(velocity===undefined?{}:{velocity}),...normalizeSample(Array.from({length:audio.numberOfChannels},(_,i)=>audio.getChannelData(i)),root)};
 const db=await openDb();try{
 await new Promise<void>((resolve,reject)=>{const tx=db.transaction("samples","readwrite"),store=tx.objectStore("samples"),count=store.count();tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error("Biblioteca llena o almacenamiento no disponible."));count.onsuccess=()=>{const existing=store.getKey(id);existing.onsuccess=()=>{if(count.result>=16&&existing.result===undefined){tx.abort();return;}store.put(sample);};};});
 }finally{db.close();}
 return sample;
}
export async function deleteCustomSample(id:string):Promise<void>{
 const db=await openDb();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction("samples","readwrite");tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error("No se pudo eliminar."));tx.objectStore("samples").delete(id);});}finally{db.close();}
}
