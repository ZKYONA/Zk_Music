import {validateProject,type MixProject} from "./projectStore.js";
const MAGIC="ZKMIX001", HEADER=12, MAX_BYTES=128*1024*1024, MAX_META=1024*1024;
interface FileTrack {name:string;id:string;duration:number;offset:number;gainDb:number;pan:number;mute:boolean;solo:boolean;size:number;mime:string;trimStart?:number;trimEnd?:number;fadeIn?:number;fadeOut?:number;peaks?:number[]}
export function encodeProject(project:MixProject):Blob{
  const p=validateProject(project);
  const meta={version:1,name:p.name,updatedAt:p.updatedAt,master:p.master??"off",tracks:p.tracks.map(({blob,...t})=>({...t,size:blob.size,mime:blob.type}))};
  const json=new TextEncoder().encode(JSON.stringify(meta));
  if(json.length>MAX_META)throw new Error("Metadatos demasiado grandes.");
  const prefix=new Uint8Array(HEADER);prefix.set(new TextEncoder().encode(MAGIC));new DataView(prefix.buffer).setUint32(8,json.length,true);
  return new Blob([prefix,json,...p.tracks.map(t=>t.blob)],{type:"application/octet-stream"});
}
export async function decodeProject(file:Blob):Promise<MixProject>{
  if(file.size<HEADER||file.size>MAX_BYTES+MAX_META+HEADER)throw new Error("Tamaño de proyecto inválido.");
  const prefix=new Uint8Array(await file.slice(0,HEADER).arrayBuffer());
  if(new TextDecoder().decode(prefix.slice(0,8))!==MAGIC)throw new Error("No es un archivo ZK Music.");
  const length=new DataView(prefix.buffer).getUint32(8,true);
  if(length<2||length>MAX_META||HEADER+length>file.size)throw new Error("Cabecera de proyecto inválida.");
  const meta=JSON.parse(await file.slice(HEADER,HEADER+length).text());
  if(!meta||meta.version!==1||!Array.isArray(meta.tracks)||meta.tracks.length>8)throw new Error("Formato de proyecto incompatible.");
  let offset=HEADER+length;
  const tracks=meta.tracks.map((t:FileTrack)=>{
    if(!t||!Number.isSafeInteger(t.size)||t.size<0||offset+t.size>file.size||typeof t.mime!=="string")throw new Error("Archivo de pista incompleto.");
    const blob=file.slice(offset,offset+t.size,t.mime);offset+=t.size;
    return {id:t.id,name:t.name,duration:t.duration,offset:t.offset,gainDb:t.gainDb,pan:t.pan,mute:t.mute,solo:t.solo,blob,...(t.trimStart===undefined?{}:{trimStart:t.trimStart}),...(t.trimEnd===undefined?{}:{trimEnd:t.trimEnd}),...(t.fadeIn===undefined?{}:{fadeIn:t.fadeIn}),...(t.fadeOut===undefined?{}:{fadeOut:t.fadeOut}),...(t.peaks===undefined?{}:{peaks:t.peaks})};
  });
  if(offset!==file.size)throw new Error("El tamaño del proyecto no coincide.");
  return validateProject({version:1,name:meta.name,updatedAt:meta.updatedAt,master:meta.master,tracks});
}
