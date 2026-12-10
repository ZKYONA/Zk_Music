import {stereoSafetyAccepts} from "./mastering.ts";
import type {StudioTrack,RenderedMix} from "./mixClient";
import type {MasterReport} from "./mastering";
import {clipLength} from "./clips.ts";
import {audibleTracks,type GroupMixer} from "./groupMixer.ts";
export interface QualityMetrics{master:MasterReport|null;stats:{peakDb:number;rmsDb:number;duration:number}}
export interface ImprovementPlan{tracks:StudioTrack[];changed:string[]}
export const IMPROVE_MAX_SECONDS=120;
export function masterGap(m:MasterReport|null):number|null{
 return m&&m.outputLufs!==null&&Number.isFinite(m.outputLufs)&&Number.isFinite(m.targetLufs)?Math.abs(m.targetLufs-m.outputLufs):null;
}
/** Reject invalid or effectively silent measurements before planning or
 * accepting a render. A master report alone is not proof of usable audio. */
export function validImprovementMetrics(r:QualityMetrics):boolean{
 const m=r.master,s=r.stats;
 return !!m&&masterGap(m)!==null&&
  [m.estimatedPeakDbtp,m.limiterReductionDb,s.peakDb,s.rmsDb,s.duration].every(Number.isFinite)&&
  s.duration>0&&s.duration<=IMPROVE_MAX_SECONDS+.001&&
  s.peakDb<=0&&s.rmsDb>=-65&&s.peakDb>=s.rmsDb&&
  m.limiterReductionDb>=0;
}
/** Only try transient control when the original render misses its loudness goal
 * and the peak ceiling prevents further gain. Never change vocal tuning,
 * timing, existing compressors, mute/solo, or source audio. */
export function planImprovement(tracks:StudioTrack[],baseline:QualityMetrics,groups:GroupMixer={}):ImprovementPlan|null{
 const m=baseline.master,gap=masterGap(m);
 if(!validImprovementMetrics(baseline)||!m||gap===null||gap<=1||!m.peakLimited||m.outputLufs!>=m.targetLufs||baseline.stats.duration>IMPROVE_MAX_SECONDS)return null;
 const active=audibleTracks(tracks,groups);
 const eligible=active.filter(t=>!t.compressor&&(t.group==="drums"||t.group==="bass"||t.group==="instruments"));
 // Prefer discrete rhythm stems to avoid altering a full backing unnecessarily.
 const rhythmic=eligible.filter(t=>t.group==="drums"||t.group==="bass");
 const targets=new Set((rhythmic.length?rhythmic:eligible).slice(0,4).map(t=>t.id));
 if(!targets.size)return null;
 const changed:string[]=[];
 const next=tracks.map(t=>{if(!targets.has(t.id))return t;changed.push(t.name);
  return {...t,compressor:{threshold:t.group==="bass"?-15:-12,ratio:t.group==="instruments"?1.6:2,attack:t.group==="bass"?6:2,release:100,makeup:0}};
 });
 return {tracks:next,changed};
}
/** A technical acceptance gate, not a musical-quality metric. Keep the target
 * unchanged and reject excessive crest-factor loss or more limiting. */
export function acceptImprovement(before:QualityMetrics,after:QualityMetrics):boolean{
 const a=before.master,b=after.master,g1=masterGap(a),g2=masterGap(b);
 if(!validImprovementMetrics(before)||!validImprovementMetrics(after)||!a||!b||g1===null||g2===null||a.targetLufs!==b.targetLufs)return false;
 const numbers=[a.estimatedPeakDbtp,b.estimatedPeakDbtp,a.limiterReductionDb,b.limiterReductionDb,before.stats.peakDb,before.stats.rmsDb,before.stats.duration,after.stats.peakDb,after.stats.rmsDb,after.stats.duration];
 if(!numbers.every(Number.isFinite)||Math.abs(before.stats.duration-after.stats.duration)>.001)return false;
 const crest1=before.stats.peakDb-before.stats.rmsDb,crest2=after.stats.peakDb-after.stats.rmsDb;
 return stereoSafetyAccepts(a.stereo,b.stereo)&&g1-g2>=.5&&b.estimatedPeakDbtp<=-.99&&b.limiterReductionDb<=4.001&&b.limiterReductionDb<=a.limiterReductionDb+.75&&crest2>=crest1-2;
}
export interface ImproveResult{tracks:StudioTrack[];result:RenderedMix;message:string}
export async function improveProduction(tracks:StudioTrack[],baseline:RenderedMix,render:(tracks:StudioTrack[])=>Promise<RenderedMix>,groups:GroupMixer={}):Promise<ImproveResult>{
 const unchanged=(message:string)=>({tracks,result:baseline,message});
 const ends=tracks.map(t=>t.offset+clipLength(t));
 if(!ends.length||ends.some(end=>!Number.isFinite(end)||end<0)||Math.max(...ends)>IMPROVE_MAX_SECONDS)return unchanged("Auto Improve: revisión sin segundo render (máx. 120 s).");
 const plan=planImprovement(tracks,baseline,groups);
 if(!plan)return unchanged("Auto Improve: revisión completada; sin cambios justificados.");
 try{
  const candidate=await render(plan.tracks);
  if(!acceptImprovement(baseline,candidate))return unchanged("Auto Improve: prueba descartada; se conserva la mezcla inicial.");
  return {tracks:plan.tracks,result:candidate,message:"Auto Improve: ajuste aceptado en "+plan.changed.join(", ")+" · diferencia al objetivo "+masterGap(baseline.master)!.toFixed(1)+" → "+masterGap(candidate.master)!.toFixed(1)+" dB."};
 }catch{return unchanged("Auto Improve: segundo render fallido; se conserva la mezcla inicial.");}
}
