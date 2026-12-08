import {MASTER_TARGETS} from "./mastering.ts";
import type {QualityMetrics} from "./autoImprove";
import {audibleTracks,type GroupMixer} from "./groupMixer.ts";
import {inferMixRole,type MixRole} from "./smartMix.ts";
import {FLAT_EQ} from "./trackEq.ts";
import type {StudioTrack,RenderedMix} from "./mixClient";
import type {MasterTarget} from "./mastering";
export const HIT_PROFILES=["balanced","club","natural"] as const;
export type HitProfile=typeof HIT_PROFILES[number];
export const HIT_DETAILS:Record<HitProfile,{name:string;description:string;master:Exclude<MasterTarget,"off">}>={
 balanced:{name:"Equilibrado",description:"Balance actual con master equilibrado.",master:"balanced"},
 club:{name:"Impacto urbano",description:"Bajo y batería protagonistas, voz presente y master intenso.",master:"loud"},
 natural:{name:"Natural",description:"Menos ambiente vocal y graves contenidos, master dinámico.",master:"dynamic"}
};
export interface HitVersion{profile:HitProfile;tracks:StudioTrack[];result:RenderedMix}
export const HIT_MAX_SECONDS=180;
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
export function hitRole(t:StudioTrack):MixRole{
 if(t.group==="vocals")return "voice";if(t.group==="backing")return "backing";if(t.group==="drums")return "drums";if(t.group==="bass")return "bass";if(t.group==="instruments")return "music";return inferMixRole(t.name);
}
export function planHitVersion(tracks:StudioTrack[],profile:HitProfile,groups:GroupMixer={}):StudioTrack[]{
 if(!HIT_PROFILES.includes(profile))throw Error("Versión inválida.");
 const active=new Set(audibleTracks(tracks,groups).map(t=>t.id));
 if(!active.size)throw Error("No hay pistas audibles para comparar.");
 return tracks.map(t=>{
  if(!active.has(t.id)||profile==="balanced")return t;
  const role=hitRole(t),eq={...(t.eq??FLAT_EQ)},patch:Partial<StudioTrack>={};
  let gain=0;
  if(profile==="club"){
   if(role==="voice"){gain=.5;eq.high=clamp(eq.high+.75,-12,12);}
   else if(role==="bass"){gain=1.5;eq.low=clamp(eq.low+.75,-12,12);}
   else if(role==="drums"){gain=1;eq.high=clamp(eq.high+.5,-12,12);}
   else if(role==="music"){gain=-.75;eq.low=clamp(eq.low-.5,-12,12);}
   else if(role==="backing")gain=-.5;
  }else{
   if(role==="voice"){gain=.75;eq.high=clamp(eq.high-.5,-12,12);if(t.fx)patch.fx={...t.fx,reverb:t.fx.reverb*.65,echo:t.fx.echo*.5};}
   else if(role==="bass"){gain=-1.5;eq.low=clamp(eq.low-1,-12,12);}
   else if(role==="drums")gain=-1;
   else if(role==="music")gain=-.5;
   else if(role==="backing"){gain=-.5;if(t.fx)patch.fx={...t.fx,reverb:t.fx.reverb*.8,echo:t.fx.echo*.7};}
  }
  if(!gain&&!patch.fx&&eq.low===(t.eq??FLAT_EQ).low&&eq.mid===(t.eq??FLAT_EQ).mid&&eq.high===(t.eq??FLAT_EQ).high)return t;
  return {...t,...patch,gainDb:clamp(t.gainDb+gain,-36,12),eq};
 });
}
/** Equal-loudness audition attenuates louder renders; export is untouched. */
export function matchedAuditionVolume(level:number|null,reference:number|null):number{
 return level===null||reference===null||!Number.isFinite(level)||!Number.isFinite(reference)?1:clamp(10**((reference-level)/20),0,1);
}

export interface HitReviewInput{profile:HitProfile;result:QualityMetrics}
export interface HitTechnicalScore{profile:HitProfile;gap:number;limiting:number;crest:number;crestLoss:number;penalty:number}
export interface HitTechnicalReview{scores:HitTechnicalScore[];excluded:{profile:HitProfile;reason:string}[];recommended:HitProfile|null;reason:string}
/** Compare technical delivery against each profile's OWN loudness target.
 * Higher absolute LUFS is not rewarded. Crest factor is a coarse proxy,
 * not a perceptual dynamic-range or artistic-quality measurement. */
export function reviewHitVersions(versions:HitReviewInput[]):HitTechnicalReview{
 const empty=(reason:string):HitTechnicalReview=>({scores:[],excluded:[],recommended:null,reason});
 if(versions.length!==3||new Set(versions.map(v=>v.profile)).size!==3||versions.some(v=>!HIT_PROFILES.includes(v.profile)))return empty("Se necesitan los tres perfiles de mezcla.");
 const duration=versions[0].result.stats.duration;
 if(!Number.isFinite(duration)||duration<=0||duration>HIT_MAX_SECONDS+.001||versions.some(v=>!Number.isFinite(v.result.stats.duration)||Math.abs(v.result.stats.duration-duration)>.005))return empty("Las duraciones no permiten una comparación técnica.");
 const validStats=(s:QualityMetrics["stats"])=>Number.isFinite(s.peakDb)&&Number.isFinite(s.rmsDb)&&s.peakDb<=0&&s.rmsDb>=-65&&s.peakDb>=s.rmsDb;
 const reference=versions.find(v=>v.profile==="balanced")!.result.stats;
 const baselineCrest=validStats(reference)?reference.peakDb-reference.rmsDb:null;
 if(baselineCrest===null)return empty("No hay una mezcla equilibrada medible para comparar la dinámica.");
 const scores:HitTechnicalScore[]=[],excluded:HitTechnicalReview["excluded"]=[];
 for(const {profile,result:{master:m,stats:s}} of versions){
  const reject=(reason:string)=>excluded.push({profile,reason});
  if(!m||m.outputLufs===null||!validStats(s)||![m.targetLufs,m.outputLufs,m.estimatedPeakDbtp,m.limiterReductionDb].every(Number.isFinite)||m.targetLufs!==MASTER_TARGETS[HIT_DETAILS[profile].master]){reject("Mediciones inválidas o master distinto del perfil.");continue;}
  if(m.estimatedPeakDbtp>-.99||m.limiterReductionDb<0||m.limiterReductionDb>4.001){reject("Picos o limitación fuera de los límites técnicos.");continue;}
  const gap=Math.abs(m.targetLufs-m.outputLufs),crest=s.peakDb-s.rmsDb,crestLoss=Math.max(0,baselineCrest-crest);
  if(crestLoss>3){reject("Pérdida de factor de cresta superior a 3 dB frente al perfil equilibrado.");continue;}
  if(gap>2){reject("Sonoridad a más de 2 LU de su objetivo.");continue;}
  scores.push({profile,gap,limiting:m.limiterReductionDb,crest,crestLoss,penalty:gap+.55*m.limiterReductionDb+.35*Math.max(0,crestLoss-1)});
 }
 scores.sort((a,b)=>a.penalty-b.penalty);
 if(scores.length<2)return {scores,excluded,recommended:null,reason:"No hay suficientes perfiles técnicamente comparables. Revisa las mediciones y escucha."};
 if(scores[1].penalty-scores[0].penalty<.35)return {scores,excluded,recommended:null,reason:"Diferencia técnica pequeña. Elige por intención musical y escucha."};
 return {scores,excluded,recommended:scores[0].profile,reason:"Menor desviación de su propio objetivo, limitación y pérdida de factor de cresta. No mide calidad artística."};
}
