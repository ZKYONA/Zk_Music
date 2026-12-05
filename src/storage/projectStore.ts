import type {MasterTarget} from "../audio/zk-next/mastering";
import type {StudioTrack} from "../audio/zk-next/mixClient";
export interface MixProject {version:1;id?:string;name:string;updatedAt:number;tracks:StudioTrack[];master?:MasterTarget}
export interface ProjectSummary {id:string;name:string;updatedAt:number;trackCount:number}
const DATABASE="zk-music-projects", STORE="drafts", KEY="current", RECOVERY_KEY="__zk_recovery__";
function open():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    if(!("indexedDB" in window)){reject(new Error("Almacenamiento no disponible."));return;}
    const req=indexedDB.open(DATABASE,1);
    req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE);};
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error??new Error("No se pudo abrir el proyecto."));
    req.onblocked=()=>reject(new Error("Cierra otra pestaña de ZK Music e inténtalo de nuevo."));
  });
}
function done(tx:IDBTransaction):Promise<void>{return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error??new Error("No se pudo guardar."));tx.onabort=()=>reject(tx.error??new Error("Transacción cancelada."));});}
export function validateProject(value:unknown):MixProject{
  if(!value||typeof value!=="object")throw new Error("Proyecto inválido.");
  const p=value as MixProject;
  if(p.version!==1||typeof p.name!=="string"||p.name.length>120||!Number.isFinite(p.updatedAt)||!Array.isArray(p.tracks)||p.tracks.length>8)throw new Error("Proyecto incompatible.");
  if(p.id!==undefined&&(typeof p.id!=="string"||!p.id||p.id.length>128||p.id===RECOVERY_KEY))throw new Error("Identificador inválido.");
  if(p.master!==undefined&&!["off","balanced","dynamic","loud"].includes(p.master))throw new Error("Preset master inválido.");
  let bytes=0;const ids=new Set<string>();
  for(const t of p.tracks){
    if(!t||typeof t.id!=="string"||ids.has(t.id)||typeof t.name!=="string"||!(t.blob instanceof Blob)||!Number.isFinite(t.duration)||t.duration<=0||t.duration>300||!Number.isFinite(t.offset)||t.offset<0||!Number.isFinite(t.gainDb)||t.gainDb< -36||t.gainDb>12||!Number.isFinite(t.pan)||Math.abs(t.pan)>1||typeof t.mute!=="boolean"||typeof t.solo!=="boolean")throw new Error("Pista de proyecto inválida.");
    const start=t.trimStart??0,end=t.trimEnd??t.duration;
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>t.duration+.001||end<=start||t.offset+end-start>300.01)throw new Error("Recorte inválido.");
    if(t.peaks!==undefined&&(!Array.isArray(t.peaks)||t.peaks.length>240||!t.peaks.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))throw new Error("Forma de onda inválida.");
    ids.add(t.id);bytes+=t.blob.size;
  }
  if(bytes>128*1024*1024)throw new Error("El proyecto supera 128 MiB.");
  return p;
}
export async function saveProject(project:MixProject):Promise<void>{
  validateProject(project);const db=await open();
  try{const tx=db.transaction(STORE,"readwrite");const completion=done(tx);tx.objectStore(STORE).put(project,project.id??KEY);await completion;}
  finally{db.close();}
}
export async function loadProject(id=KEY):Promise<MixProject|null>{
  const db=await open();
  try{const tx=db.transaction(STORE,"readonly");const completion=done(tx);
    const read=new Promise<unknown>((resolve,reject)=>{const req=tx.objectStore(STORE).get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    const [value]=await Promise.all([read,completion]);return value===undefined?null:{...validateProject(value),id};
  }finally{db.close();}
}
export async function listProjects():Promise<ProjectSummary[]>{
  const db=await open();
  try{
    const tx=db.transaction(STORE,"readonly"),completion=done(tx);
    const summaries=await new Promise<ProjectSummary[]>((resolve,reject)=>{
      const rows:ProjectSummary[]=[],req=tx.objectStore(STORE).openCursor();
      req.onsuccess=()=>{const cursor=req.result;if(!cursor){resolve(rows);return;}
        try{if(cursor.key===RECOVERY_KEY){cursor.continue();return;}const p=validateProject(cursor.value);rows.push({id:String(cursor.key),name:p.name,updatedAt:p.updatedAt,trackCount:p.tracks.length});}catch{}
        cursor.continue();
      };req.onerror=()=>reject(req.error);
    });
    await completion;return summaries.sort((a,b)=>b.updatedAt-a.updatedAt);
  }finally{db.close();}
}
export async function deleteProject(id:string):Promise<void>{
  const db=await open();
  try{const tx=db.transaction(STORE,"readwrite"),completion=done(tx);tx.objectStore(STORE).delete(id);await completion;}
  finally{db.close();}
}

/** Recovery is a separate snapshot, never overwrites a named project. */
export async function saveRecovery(project:MixProject):Promise<void>{
 const snapshot={...project,id:undefined};validateProject(snapshot);const db=await open();
 try{const tx=db.transaction(STORE,"readwrite"),completion=done(tx);tx.objectStore(STORE).put(snapshot,RECOVERY_KEY);await completion;}
 finally{db.close();}
}
export async function loadRecovery():Promise<MixProject|null>{
 const p=await loadProject(RECOVERY_KEY);
 return p?{...p,id:undefined}:null;
}
export async function clearRecovery():Promise<void>{await deleteProject(RECOVERY_KEY);}
