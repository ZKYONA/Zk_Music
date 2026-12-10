import type {StudioTrack} from "./mixClient";
import {MAX_TRACKS,MAX_PROJECT_BYTES} from "./studioLimits.ts";
export {MAX_TRACKS,MAX_PROJECT_BYTES};
export function canDuplicate(tracks:StudioTrack[],track:StudioTrack):boolean{
 return tracks.length<MAX_TRACKS&&tracks.reduce((n,t)=>n+t.blob.size,0)+track.blob.size<=MAX_PROJECT_BYTES;
}
export function duplicateTrack(tracks:StudioTrack[],id:string,newId:string):StudioTrack[]{
 const i=tracks.findIndex(t=>t.id===id);
 if(i<0||!newId||tracks.some(t=>t.id===newId))throw new Error("Pista inválida.");
 const original=tracks[i];
 if(!canDuplicate(tracks,original))throw new Error("La copia supera el límite de pistas o memoria.");
 const clone={...original,id:newId,name:(original.name.slice(0,170)+" · Copia"),solo:false};
 return [...tracks.slice(0,i+1),clone,...tracks.slice(i+1)];
}
export function moveTrack(tracks:StudioTrack[],id:string,direction:-1|1):StudioTrack[]{
 const i=tracks.findIndex(t=>t.id===id),j=i+direction;
 if(i<0||j<0||j>=tracks.length)return tracks;
 const next=[...tracks];[next[i],next[j]]=[next[j],next[i]];return next;
}

/** Create sequential editable copies, without altering their shared source. */
export function repeatCapacity(tracks:StudioTrack[],track:StudioTrack):number{
 const length=(track.trimEnd??track.duration)-(track.trimStart??0);
 if(!Number.isFinite(length)||length<=0||!Number.isFinite(track.offset)||track.offset<0)return 0;
 const time=Math.floor((300-track.offset+1e-9)/length)-1;
 const bytes=track.blob.size>0?Math.floor((MAX_PROJECT_BYTES-tracks.reduce((n,t)=>n+t.blob.size,0))/track.blob.size):MAX_TRACKS;
 return Math.max(0,Math.min(MAX_TRACKS-tracks.length,time,bytes));
}
export function repeatTrack(tracks:StudioTrack[],id:string,newIds:string[]):StudioTrack[]{
 const i=tracks.findIndex(t=>t.id===id);
 if(i<0||!newIds.length||new Set(newIds).size!==newIds.length||newIds.some(id=>!id||tracks.some(t=>t.id===id)))throw new Error("Identificadores de repetición inválidos.");
 const t=tracks[i];if(newIds.length>repeatCapacity(tracks,t))throw new Error("Las repeticiones superan el límite del proyecto.");
 const length=(t.trimEnd??t.duration)-(t.trimStart??0);
 const copies=newIds.map((id,j)=>({...t,id,name:t.name.slice(0,160)+" · Repetición "+(j+1),offset:t.offset+length*(j+1),solo:false}));
 return [...tracks.slice(0,i+1),...copies,...tracks.slice(i+1)];
}
export function alignTrack(tracks:StudioTrack[],id:string,position:number):StudioTrack[]{
 const t=tracks.find(x=>x.id===id);
 if(!t||!Number.isFinite(position))throw new Error("Posición inválida.");
 const length=(t.trimEnd??t.duration)-(t.trimStart??0);
 const offset=Math.max(0,Math.min(300-length,position));
 return t.offset===offset?tracks:tracks.map(x=>x.id===id?{...x,offset}:x);
}
