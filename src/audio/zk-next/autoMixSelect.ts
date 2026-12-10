import {stereoSafetyAccepts} from "./mastering.ts";
import {planHitVersion,hitRole} from "./hitLab.ts";
import type {QualityMetrics} from "./autoImprove";
import type {RenderedMix,StudioTrack} from "./mixClient";
export const AUTO_MIX_MAX_SECONDS=60;
export type AutoMixProfile="initial"|"club"|"natural";
export interface AutoMixResult{tracks:StudioTrack[];result:RenderedMix;profile:AutoMixProfile;message:string}
interface Metrics{target:number;duration:number;gap:number;limiting:number;crest:number;peak:number}
function metrics(r:QualityMetrics):Metrics|null{
 const m=r.master,s=r.stats;
 if(!m||m.outputLufs===null||![m.targetLufs,m.outputLufs,m.limiterReductionDb,m.estimatedPeakDbtp,s.duration,s.peakDb,s.rmsDb].every(Number.isFinite)||s.duration<=0||s.duration>AUTO_MIX_MAX_SECONDS+.001||s.rmsDb< -65||s.peakDb>0||s.peakDb<s.rmsDb||m.limiterReductionDb<0)return null;
 return {target:m.targetLufs,duration:s.duration,gap:Math.abs(m.targetLufs-m.outputLufs),limiting:m.limiterReductionDb,crest:s.peakDb-s.rmsDb,peak:m.estimatedPeakDbtp};
}
const penalty=(m:Metrics)=>m.gap+.55*m.limiting;
export function autoMixImprovement(baseline:QualityMetrics,candidate:QualityMetrics):number|null{
 const a=metrics(baseline),b=metrics(candidate);
 if(!stereoSafetyAccepts(baseline.master?.stereo,candidate.master?.stereo))return null;
 if(!a||!b||a.target!==b.target||Math.abs(a.duration-b.duration)>.005||b.peak>-.99||b.limiting>4.001||b.limiting>a.limiting+.3||b.gap>2||b.gap>a.gap+.15||b.crest<a.crest-1.5)return null;
 const loss=Math.max(0,a.crest-b.crest),improvement=penalty(a)-penalty(b)-.2*loss;
 if(improvement<.35)return null;
 // Require a positive improvement even when prioritizing dynamics or limiting.
 for(const w of [.35,.85])for(const d of [.1,.4])if(a.gap-b.gap+w*(a.limiting-b.limiting)-d*loss<.15)return null;
 return improvement;
}
/** Same arrangement and master target: trial only the instrumental balance.
 * The renderer callback is bound to the user's chosen master preset.
 * Preserve all voice tracks, source blobs and any current dynamics settings. */
export async function selectProductionMix(tracks:StudioTrack[],initial:RenderedMix,render:(t:StudioTrack[])=>Promise<RenderedMix>,progress?:(profile:AutoMixProfile)=>void):Promise<AutoMixResult>{
 const keep=(message:string):AutoMixResult=>({tracks,result:initial,profile:"initial",message:"Auto Mix Select: "+message});
 if(initial.stats.duration>AUTO_MIX_MAX_SECONDS)return keep("omitido (máx. 60 s).");
 if(!metrics(initial))return keep("mezcla inicial sin mediciones comparables.");
 let best:AutoMixResult=keep("sin mejora técnica suficiente y estable; mezcla inicial conservada."),score=0,second=0,attempts=0;
 try{
  for(const profile of ["club","natural"] as const){
   const planned=planHitVersion(tracks,profile);
   const variant=tracks.map((t,i)=>["voice","backing"].includes(hitRole(t))?t:planned[i]);
   if(variant.every((t,i)=>t===tracks[i]))continue;
   progress?.(profile);attempts++;
   const candidate=await render(variant),improvement=autoMixImprovement(initial,candidate);
   if(improvement!==null&&improvement>score){second=score;score=improvement;best={tracks:variant,result:candidate,profile,message:"Auto Mix Select: "+(profile==="club"?"impacto urbano":"balance natural")+" aceptado; penalización técnica reducida "+improvement.toFixed(2)+" puntos. Mismo objetivo de master y voz intacta en las pistas. Revisa la escucha."};}else if(improvement!==null)second=Math.max(second,improvement);
  }
 }catch{return keep("una prueba falló; mezcla inicial conservada.");}
 if(second>0&&score-second<.2)return keep("alternativas técnicamente muy próximas; mezcla inicial conservada. Usa Hit Lab para elegir por escucha.");
 return attempts?best:keep("sin pistas instrumentales ajustables.");
}
