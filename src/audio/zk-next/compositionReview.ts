import type {QualityMetrics} from "./autoImprove";
import type {CompositionStyle,VocalHarmonyReport} from "./voiceProducer";
export interface RankedCandidateInput{style:CompositionStyle;result:QualityMetrics;harmonicReport?:VocalHarmonyReport}
export interface CandidateScore{style:CompositionStyle;gap:number;limiting:number;peak:number;coverage:number|null;crest:number;crestLoss:number;score:number}
export interface CompositionReview{scores:CandidateScore[];excluded:{style:CompositionStyle;reason:string}[];recommended:CompositionStyle|null;reason:string}
/** Test whether the nominal winner remains preferable under different
 * reasonable technical priorities. This is not a statistical confidence score. */
export function stableTechnicalWinner(scores:CandidateScore[]):boolean{
 if(scores.length<2)return false;
 const winner=scores[0];
 for(const limiting of [.35,.85])for(const dynamics of [.2,.6])for(const harmonic of [.02,.06]){
  const penalty=(s:CandidateScore)=>s.gap+limiting*s.limiting+dynamics*Math.max(0,s.crestLoss-1)+(s.coverage===null?0:(100-s.coverage)*harmonic);
  if(scores.slice(1).some(s=>penalty(s)-penalty(winner)<.15))return false;
 }
 return true;
}
const styles=["classic","melodic","rhythmic"] as const;
const empty=(reason:string):CompositionReview=>({scores:[],excluded:[],recommended:null,reason});
const validStats=(s:QualityMetrics["stats"])=>[s.peakDb,s.rmsDb,s.duration].every(Number.isFinite)&&s.duration>0&&s.duration<=30.001&&s.rmsDb>=-65&&s.peakDb<=0&&s.peakDb>=s.rmsDb;
const validEvidence=(r:VocalHarmonyReport|undefined):r is VocalHarmonyReport=>!!r&&Number.isInteger(r.supportedBars)&&r.supportedBars>0&&Number.isInteger(r.fallbackBars)&&r.fallbackBars>=0&&r.supportedBars+r.fallbackBars<=151&&r.matchedPercent!==null&&Number.isFinite(r.matchedPercent)&&r.matchedPercent>=0&&r.matchedPercent<=100;
/** Conservative technical comparison, not a score of artistic quality.
 * A classic baseline supplies the crest-factor reference for all alternatives. */
export function reviewCompositions(candidates:RankedCandidateInput[]):CompositionReview{
 if(candidates.length!==3||new Set(candidates.map(c=>c.style)).size!==3||candidates.some(c=>!styles.includes(c.style)))return empty("Se necesitan los tres estilos de composición.");
 const classic=candidates.find(c=>c.style==="classic")!,first=classic.result,base=first.master;
 if(!base||!Number.isFinite(base.targetLufs)||!validStats(first.stats))return empty("No hay una referencia clásica medible para comparar la dinámica.");
 if(candidates.some(c=>!Number.isFinite(c.result.stats.duration)||Math.abs(c.result.stats.duration-first.stats.duration)>.005||c.result.master?.targetLufs!==base.targetLufs))return empty("Duración u objetivo de master diferentes.");
 const baselineCrest=first.stats.peakDb-first.stats.rmsDb;
 const reports=candidates.map(c=>c.harmonicReport),reference=classic.harmonicReport;
 const useCoverage=validEvidence(reference)&&reports.every(r=>validEvidence(r)&&r.supportedBars===reference.supportedBars&&r.fallbackBars===reference.fallbackBars);
 const scores:CandidateScore[]=[],excluded:CompositionReview["excluded"]=[];
 for(const c of candidates){const m=c.result.master,s=c.result.stats;
  const reject=(reason:string)=>excluded.push({style:c.style,reason});
  if(!m||m.outputLufs===null||!validStats(s)||![m.outputLufs,m.estimatedPeakDbtp,m.limiterReductionDb].every(Number.isFinite)){reject("Mediciones inválidas o señal no medible.");continue;}
  if(m.estimatedPeakDbtp>-.99||m.limiterReductionDb<0||m.limiterReductionDb>4.001){reject("Picos o limitación fuera de los límites.");continue;}
  const gap=Math.abs(m.targetLufs-m.outputLufs),crest=s.peakDb-s.rmsDb,crestLoss=Math.max(0,baselineCrest-crest),coverage=useCoverage?c.harmonicReport!.matchedPercent:null;
  if(gap>2){reject("Sonoridad a más de 2 LU del objetivo.");continue;}
  if(crestLoss>3){reject("Pérdida de factor de cresta superior a 3 dB.");continue;}
  const score=gap+.55*m.limiterReductionDb+.35*Math.max(0,crestLoss-1)+(coverage===null?0:(100-coverage)*.04);
  scores.push({style:c.style,gap,limiting:m.limiterReductionDb,peak:m.estimatedPeakDbtp,coverage,crest,crestLoss,score});
 }
 scores.sort((a,b)=>a.score-b.score);
 if(scores.length<2)return {scores,excluded,recommended:null,reason:"No hay suficientes candidatos con mediciones seguras."};
 const best=scores[0],second=scores[1];
 // Do not trade a material loss of vocal chord-tone overlap for loudness.
 if(useCoverage&&best.coverage!==null&&Math.max(...scores.map(s=>s.coverage??0))-best.coverage>5)return {scores,excluded,recommended:null,reason:"La ventaja técnica implica menor coincidencia armónica vocal. Escucha y elige manualmente."};
 if(second.score-best.score<.35)return {scores,excluded,recommended:null,reason:"Diferencia técnica pequeña: escucha y elige tu estilo."};
 if(!stableTechnicalWinner(scores))return {scores,excluded,recommended:null,reason:"La recomendación depende de la importancia asignada a las métricas. Compara las versiones a volumen igualado."};
 return {scores,excluded,recommended:best.style,reason:"Ventaja estable con diferentes prioridades técnicas. Menor penalización técnica por sonoridad, limitación y factor de cresta"+(useCoverage?" y coincidencia armónica vocal":"")+". No mide creatividad ni éxito comercial."};
}
