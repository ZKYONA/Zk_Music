import type {QualityMetrics} from "./autoImprove";
import type {CompositionStyle,VocalHarmonyReport} from "./voiceProducer";
export interface RankedCandidateInput{style:CompositionStyle;result:QualityMetrics;harmonicReport?:VocalHarmonyReport}
export interface CandidateScore{style:CompositionStyle;gap:number;limiting:number;peak:number;coverage:number|null;score:number}
export interface CompositionReview{scores:CandidateScore[];recommended:CompositionStyle|null;reason:string}
const empty=(reason:string):CompositionReview=>({scores:[],recommended:null,reason});
/** Technical recommendation only. A small margin avoids pretending to
 * distinguish musical taste from near-identical engineering metrics. */
export function reviewCompositions(candidates:RankedCandidateInput[]):CompositionReview{
 if(candidates.length!==3||new Set(candidates.map(c=>c.style)).size!==3)return empty("Se necesitan tres composiciones distintas.");
 const first=candidates[0].result,base=first.master;
 if(!base||!Number.isFinite(base.targetLufs)||!Number.isFinite(first.stats.duration)||first.stats.duration<=0)return empty("No hay mediciones comparables.");
 if(candidates.some(c=>Math.abs(c.result.stats.duration-first.stats.duration)>.005||c.result.master?.targetLufs!==base.targetLufs))return empty("Duración u objetivo de master diferentes.");
 const reports=candidates.map(c=>c.harmonicReport),reference=reports[0];
 const useCoverage=!!reference&&reference.supportedBars>0&&reports.every(r=>!!r&&r.supportedBars===reference.supportedBars&&r.fallbackBars===reference.fallbackBars&&r.matchedPercent!==null&&Number.isFinite(r.matchedPercent)&&r.matchedPercent>=0&&r.matchedPercent<=100);
 const scores:CandidateScore[]=[];
 for(const c of candidates){const m=c.result.master,s=c.result.stats;
  if(!m||m.outputLufs===null||![m.outputLufs,m.estimatedPeakDbtp,m.limiterReductionDb,s.peakDb,s.rmsDb,s.duration].every(Number.isFinite)||m.estimatedPeakDbtp>-.99||m.limiterReductionDb<0||m.limiterReductionDb>4.001||s.rmsDb>0||s.rmsDb<-65||s.peakDb>0||s.peakDb<s.rmsDb)continue;
  const gap=Math.abs(m.targetLufs-m.outputLufs),coverage=useCoverage?c.harmonicReport!.matchedPercent:null;
  // Units are a heuristic penalty, not a 0–100 artistic quality rating.
  // The voice-tone match carries modest weight only with common evidence.
  const score=gap+.55*m.limiterReductionDb+(coverage===null?0:(100-coverage)*.04);
  scores.push({style:c.style,gap,limiting:m.limiterReductionDb,peak:m.estimatedPeakDbtp,coverage,score});
 }
 scores.sort((a,b)=>a.score-b.score);
 if(scores.length<2)return {scores,recommended:null,reason:"No hay suficientes candidatos con mediciones seguras."};
 const best=scores[0],second=scores[1];
 if(second.score-best.score<.35)return {scores,recommended:null,reason:"Diferencia técnica pequeña: escucha y elige tu estilo."};
 return {scores,recommended:best.style,reason:"Menor penalización técnica por sonoridad, limitación"+(useCoverage?" y coincidencia armónica vocal":"")+". No mide creatividad ni éxito comercial."};
}
