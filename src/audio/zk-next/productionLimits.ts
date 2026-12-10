import {MAX_PCM_BYTES} from "./studioLimits.ts";
export const MAX_PRODUCTION_SECONDS=180,MAX_PRODUCTION_FILE_BYTES=64*1024*1024,MAX_PRODUCTION_SOURCE_BYTES=96*1024*1024,PRODUCTION_RATE=48000;
export function checkProductionBudget(voiceSeconds:number[],beatSeconds:number,doubleSeconds=0,harmonySeconds=0,beatTracks=1):number{
 if(![1,3].includes(beatTracks)||voiceSeconds.length>3||voiceSeconds.some(s=>!Number.isFinite(s)||s<.25||s>MAX_PRODUCTION_SECONDS)||!Number.isFinite(beatSeconds)||beatSeconds<.25||beatSeconds>MAX_PRODUCTION_SECONDS||!Number.isFinite(doubleSeconds)||doubleSeconds<0||doubleSeconds>MAX_PRODUCTION_SECONDS||!Number.isFinite(harmonySeconds)||harmonySeconds<0||harmonySeconds>MAX_PRODUCTION_SECONDS)throw Error("Duración de fuentes inválida.");
 const samples=voiceSeconds.reduce((sum,s)=>sum+Math.round(s*PRODUCTION_RATE),0)+2*beatTracks*Math.round(beatSeconds*PRODUCTION_RATE)+2*Math.round(doubleSeconds*PRODUCTION_RATE)+Math.round(harmonySeconds*PRODUCTION_RATE);
 const bytes=samples*4;
 if(bytes>MAX_PCM_BYTES)throw Error("La producción supera 128 MiB PCM de pistas. Reduce la duración, el número de voces o desactiva el doble estéreo o la armonía.");
 return bytes;
}

/** Optional split mode falls back to a single stereo beat if capacity requires it. */
export function chooseBeatTracks(requested:boolean,voiceSeconds:number[],beatSeconds:number,doubleSeconds=0,harmonySeconds=0):1|3{
 checkProductionBudget(voiceSeconds,beatSeconds,doubleSeconds,harmonySeconds);
 if(!requested)return 1;
 try{checkProductionBudget(voiceSeconds,beatSeconds,doubleSeconds,harmonySeconds,3);return 3;}catch{return 1;}
}
