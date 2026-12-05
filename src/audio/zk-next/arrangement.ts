import type {StudioTrack} from "./mixClient";
export const MAX_TRACKS=8,MAX_PROJECT_BYTES=128*1024*1024;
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
