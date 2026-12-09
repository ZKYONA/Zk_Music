import {validEq} from "../audio/zk-next/trackEq.ts";
import {GROUPS,validGroups,type GroupMixer} from "../audio/zk-next/groupMixer.ts";
import {MAX_TRACKS,MAX_PROJECT_BYTES} from "../audio/zk-next/studioLimits.ts";
import type {GridMode} from "../audio/zk-next/timelineGrid";
import type {MasterTarget} from "../audio/zk-next/mastering";
import type {StudioTrack} from "../audio/zk-next/mixClient";
export interface MixProject {version:1;id?:string;name:string;updatedAt:number;tracks:StudioTrack[];master?:MasterTarget;tempo?:number;grid?:GridMode;groups?:GroupMixer;lyrics?:string}
export interface ProjectSummary {id:string;name:string;updatedAt:number;trackCount:number}
const DATABASE="zk-music-projects", STORE="drafts", KEY="current", RECOVERY_KEY="__zk_recovery__";
function open():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    if(!("indexedDB" in window)){reject(new Error("Almacenamiento no disponible."));return;}
    const req=indexedDB.open(DATABASE,1);
    req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE);};
    req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result);};req.onerror=()=>reject(req.error??new Error("No se pudo abrir el proyecto."));
    req.onblocked=()=>reject(new Error("Cierra otra pestaña de ZK Music e inténtalo de nuevo."));
  });
}
function done(tx:IDBTransaction):Promise<void>{return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error??new Error("No se pudo guardar."));tx.onabort=()=>reject(tx.error??new Error("Transacción cancelada."));});}
export function validateProject(value:unknown):MixProject{
  if(!value||typeof value!=="object")throw new Error("Proyecto inválido.");
  const p=value as MixProject;
  if(p.version!==1||typeof p.name!=="string"||p.name.length>120||!Number.isFinite(p.updatedAt)||!Array.isArray(p.tracks)||p.tracks.length>MAX_TRACKS)throw new Error("Proyecto incompatible.");
  if(p.id!==undefined&&(typeof p.id!=="string"||!p.id||p.id.length>128||p.id===RECOVERY_KEY))throw new Error("Identificador inválido.");
  if(p.master!==undefined&&!["off","balanced","dynamic","loud"].includes(p.master))throw new Error("Preset master inválido.");
  if(p.tempo!==undefined&&(!Number.isInteger(p.tempo)||p.tempo<60||p.tempo>200))throw new Error("Tempo inválido.");
  if(p.grid!==undefined&&!["seconds","beat","half","quarter","bar","free"].includes(p.grid))throw new Error("Cuadrícula inválida.");
  if(p.groups!==undefined&&!validGroups(p.groups))throw new Error("Grupos inválidos.");
  if(p.lyrics!==undefined&&(typeof p.lyrics!=="string"||p.lyrics.length>12000))throw new Error("Letra del proyecto inválida.");
  let bytes=0;const ids=new Set<string>();
  for(const t of p.tracks){
    if(!t||typeof t.id!=="string"||ids.has(t.id)||typeof t.name!=="string"||!(t.blob instanceof Blob)||!Number.isFinite(t.duration)||t.duration<=0||t.duration>300||!Number.isFinite(t.offset)||t.offset<0||!Number.isFinite(t.gainDb)||t.gainDb< -36||t.gainDb>12||!Number.isFinite(t.pan)||Math.abs(t.pan)>1||typeof t.mute!=="boolean"||typeof t.solo!=="boolean")throw new Error("Pista de proyecto inválida.");
    if(t.group!==undefined&&!GROUPS.includes(t.group))throw new Error("Grupo de pista inválido.");
    const start=t.trimStart??0,end=t.trimEnd??t.duration;
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>t.duration+.001||end<=start||t.offset+end-start>300.01)throw new Error("Recorte inválido.");
    if(![t.fadeIn??0,t.fadeOut??0].every(v=>Number.isFinite(v)&&v>=0&&v<=5))throw new Error("Fundido inválido.");
    if(t.eq!==undefined&&!validEq(t.eq))throw new Error("Ecualizador inválido.");
    if(t.compressor!==undefined){const c=t.compressor;if(!c||![c.threshold,c.ratio,c.attack,c.release,c.makeup].every(Number.isFinite)||c.threshold< -60||c.threshold>0||c.ratio<1||c.ratio>20||c.attack<1||c.attack>100||c.release<20||c.release>500||c.makeup<0||c.makeup>12)throw new Error("Compresor inválido.");}
    if(t.fx!==undefined){const f=t.fx;if(!f||![f.reverb,f.roomMs,f.echo,f.delayMs,f.feedback,f.saturation].every(Number.isFinite)||f.reverb<0||f.reverb>1||f.roomMs<50||f.roomMs>500||f.echo<0||f.echo>1||f.delayMs<40||f.delayMs>800||f.feedback<0||f.feedback>.75||f.saturation<0||f.saturation>1||([["chorus",0,1],["chorusRate",.1,4],["chorusDepth",1,8],["limiter",0,1],["wetDuck",0,1],["phraseEcho",0,1],["wetTone",0,1]] as const).some(([key,min,max])=>{const v=f[key];return v!==undefined&&(!Number.isFinite(v)||v<min||v>max);}))throw new Error("Efectos inválidos.");}
    if(t.automation!==undefined){const a=t.automation;if(!Array.isArray(a)||a.length<2||a.length>32||a[0]?.position!==0||a[a.length-1]?.position!==1||a.some((p,i)=>!p||!Number.isFinite(p.position)||!Number.isFinite(p.gain)||p.position<0||p.position>1||p.gain<0||p.gain>1.5||(i>0&&p.position<=a[i-1].position)))throw new Error("Automatización inválida.");}
    if(t.peaks!==undefined&&(!Array.isArray(t.peaks)||t.peaks.length>240||!t.peaks.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))throw new Error("Forma de onda inválida.");
    ids.add(t.id);bytes+=t.blob.size;
  }
  if(bytes>MAX_PROJECT_BYTES)throw new Error("El proyecto supera 128 MiB.");
  return p;
}
// Persist plain ArrayBuffers instead of browser-specific Blob backing files.
// The previous Blob representation is still readable; no destructive migration.
export async function packProject(project:MixProject){
 const p=validateProject(project);
 const tracks=await Promise.all(p.tracks.map(async({blob,...track})=>({...track,bytes:await blob.arrayBuffer(),mime:blob.type})));
 return {...p,storageFormat:2 as const,tracks};
}
export function unpackProject(value:unknown):MixProject{
 if(!value||typeof value!=="object")throw new Error("Proyecto inválido.");
 const p=value as Awaited<ReturnType<typeof packProject>>;
 if(p.storageFormat!==2)return validateProject(value);
 if(!Array.isArray(p.tracks)||p.tracks.length>MAX_TRACKS)throw new Error("Proyecto incompatible.");
 let size=0;
 for(const track of p.tracks){
  if(!track||!(track.bytes instanceof ArrayBuffer)||typeof track.mime!=="string")throw new Error("Audio local inválido.");
  size+=track.bytes.byteLength;
 }
 if(size>MAX_PROJECT_BYTES)throw new Error("El proyecto supera 128 MiB.");
 const {storageFormat:_,tracks,...metadata}=p;
 return validateProject({...metadata,tracks:tracks.map(({bytes,mime,...track})=>({...track,blob:new Blob([bytes],{type:mime})}))});
}
let writes:Promise<unknown>=Promise.resolve();
function queue<T>(fn:()=>Promise<T>):Promise<T>{const next=writes.then(fn,fn);writes=next.catch(()=>{});return next;}
async function mutate(operation:(store:IDBObjectStore)=>void){
 const db=await open();
 try{
  const tx=db.transaction(STORE,"readwrite"),completion=done(tx);
  try{operation(tx.objectStore(STORE));}catch(error){try{tx.abort();}catch{}await completion.catch(()=>{});throw error;}
  await completion;
 }finally{db.close();}
}
export function saveProject(project:MixProject):Promise<void>{
 return queue(async()=>{const packed=await packProject(project);await mutate(store=>{store.put(packed,project.id??KEY);});});
}
export async function loadProject(id=KEY):Promise<MixProject|null>{
 await writes;const db=await open();
 try{const tx=db.transaction(STORE,"readonly"),completion=done(tx);
  const read=new Promise<unknown>((resolve,reject)=>{const req=tx.objectStore(STORE).get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  const [value]=await Promise.all([read,completion]);return value===undefined?null:{...unpackProject(value),id};
 }finally{db.close();}
}
export async function listProjects():Promise<ProjectSummary[]>{
 await writes;const db=await open();
 try{
  const tx=db.transaction(STORE,"readonly"),completion=done(tx);
  const read=new Promise<ProjectSummary[]>((resolve,reject)=>{
   const rows:ProjectSummary[]=[],req=tx.objectStore(STORE).openCursor();
   req.onsuccess=()=>{const cursor=req.result;if(!cursor){resolve(rows);return;}
    if(cursor.key!==RECOVERY_KEY){const p=cursor.value;
     if(p&&p.version===1&&typeof p.name==="string"&&Number.isFinite(p.updatedAt)&&Array.isArray(p.tracks)&&p.tracks.length<=MAX_TRACKS)rows.push({id:String(cursor.key),name:p.name,updatedAt:p.updatedAt,trackCount:p.tracks.length});
    }cursor.continue();
   };req.onerror=()=>reject(req.error);
  });
  const [rows]=await Promise.all([read,completion]);return rows.sort((a,b)=>b.updatedAt-a.updatedAt);
 }finally{db.close();}
}
export function deleteProject(id:string):Promise<void>{return queue(()=>mutate(store=>{store.delete(id);}));}
export function saveRecovery(project:MixProject):Promise<void>{
 return queue(async()=>{const packed=await packProject({...project,id:undefined});await mutate(store=>{store.put(packed,RECOVERY_KEY);});});
}
export async function loadRecovery():Promise<MixProject|null>{
 const p=await loadProject(RECOVERY_KEY);return p?{...p,id:undefined}:null;
}
export async function clearRecovery():Promise<void>{await deleteProject(RECOVERY_KEY);}
