import type {Group} from "../audio/zk-next/groupMixer.ts";
import {MAX_TRACKS,MAX_PROJECT_BYTES} from "../audio/zk-next/studioLimits.ts";
import type {TrackFx} from "../audio/zk-next/track-fx.worklet.js";
import type {GainPoint} from "../audio/zk-next/automation";
import type {TrackCompressor} from "../audio/zk-next/track-compressor.worklet.js";
import type {TrackEq} from "../audio/zk-next/trackEq";
import {validateProject,type MixProject} from "./projectStore.js";
const LEGACY_MAGIC="ZKMIX001", MAGIC="ZKMIX002", HEADER=12, MAX_BYTES=MAX_PROJECT_BYTES, MAX_META=1024*1024;
interface FileTrack {name:string;id:string;duration:number;offset:number;gainDb:number;pan:number;mute:boolean;solo:boolean;size:number;mime:string;sha256?:string;group?:Group;trimStart?:number;trimEnd?:number;fadeIn?:number;fadeOut?:number;eq?:TrackEq;compressor?:TrackCompressor;fx?:TrackFx;automation?:GainPoint[];peaks?:number[]}
async function sha256(blob:Blob):Promise<string>{
  const hash=await crypto.subtle.digest("SHA-256",await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function encodeProject(project:MixProject):Promise<Blob>{
  const p=validateProject(project);
  const tracks:FileTrack[]=[];
  for(const {blob,...t} of p.tracks)tracks.push({...t,size:blob.size,mime:blob.type,sha256:await sha256(blob)});
  const meta={version:1,name:p.name,updatedAt:p.updatedAt,master:p.master??"off",...(p.tempo===undefined?{}:{tempo:p.tempo}),...(p.grid===undefined?{}:{grid:p.grid}),...(p.groups===undefined?{}:{groups:p.groups}),...(p.lyrics===undefined?{}:{lyrics:p.lyrics}),tracks};
  const json=new TextEncoder().encode(JSON.stringify(meta));
  if(json.length>MAX_META)throw new Error("Metadatos demasiado grandes.");
  const prefix=new Uint8Array(HEADER);prefix.set(new TextEncoder().encode(MAGIC));new DataView(prefix.buffer).setUint32(8,json.length,true);
  return new Blob([prefix,json,...p.tracks.map(t=>t.blob)],{type:"application/octet-stream"});
}
export async function decodeProject(file:Blob):Promise<MixProject>{
  if(file.size<HEADER||file.size>MAX_BYTES+MAX_META+HEADER)throw new Error("Tamaño de proyecto inválido.");
  const prefix=new Uint8Array(await file.slice(0,HEADER).arrayBuffer());
  const magic=new TextDecoder().decode(prefix.slice(0,8));
  if(magic!==MAGIC&&magic!==LEGACY_MAGIC)throw new Error("No es un archivo ZK Music.");
  const length=new DataView(prefix.buffer).getUint32(8,true);
  if(length<2||length>MAX_META||HEADER+length>file.size)throw new Error("Cabecera de proyecto inválida.");
  const meta=JSON.parse(await file.slice(HEADER,HEADER+length).text());
  if(!meta||meta.version!==1||!Array.isArray(meta.tracks)||meta.tracks.length>MAX_TRACKS)throw new Error("Formato de proyecto incompatible.");
  let offset=HEADER+length;
  const tracks:MixProject["tracks"]=[];
  for(const t of meta.tracks as FileTrack[]){
    if(!t||!Number.isSafeInteger(t.size)||t.size<0||offset+t.size>file.size||typeof t.mime!=="string")throw new Error("Archivo de pista incompleto.");
    const blob=file.slice(offset,offset+t.size,t.mime);offset+=t.size;
    if(magic===MAGIC){if(typeof t.sha256!=="string"||!/^([a-f0-9]{64})$/.test(t.sha256)||await sha256(blob)!==t.sha256)throw new Error("El audio del respaldo está dañado o incompleto: "+t.name);}
    tracks.push({id:t.id,name:t.name,duration:t.duration,offset:t.offset,gainDb:t.gainDb,pan:t.pan,mute:t.mute,solo:t.solo,blob,...(t.group===undefined?{}:{group:t.group}),...(t.trimStart===undefined?{}:{trimStart:t.trimStart}),...(t.trimEnd===undefined?{}:{trimEnd:t.trimEnd}),...(t.fadeIn===undefined?{}:{fadeIn:t.fadeIn}),...(t.fadeOut===undefined?{}:{fadeOut:t.fadeOut}),...(t.eq===undefined?{}:{eq:t.eq}),...(t.compressor===undefined?{}:{compressor:t.compressor}),...(t.fx===undefined?{}:{fx:t.fx}),...(t.automation===undefined?{}:{automation:t.automation}),...(t.peaks===undefined?{}:{peaks:t.peaks})});
  }
  if(offset!==file.size)throw new Error("El tamaño del proyecto no coincide.");
  return validateProject({version:1,name:meta.name,updatedAt:meta.updatedAt,master:meta.master,...(meta.tempo===undefined?{}:{tempo:meta.tempo}),...(meta.grid===undefined?{}:{grid:meta.grid}),...(meta.groups===undefined?{}:{groups:meta.groups}),...(meta.lyrics===undefined?{}:{lyrics:meta.lyrics}),tracks});
}
