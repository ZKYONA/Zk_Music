import type {PcmTake} from "./pcm";
import {analyzeTakeQuality,type TakeQuality} from "./takeQuality.ts";
export interface CompCandidate{start:number;end:number}
export interface CompComparison{status:"recommend"|"indeterminate";preferred:0|1|null;reason:string;quality:[TakeQuality,TakeQuality]}
/** Compare two manually identified performances of the same phrase.
 * Only decisive technical defects are grounds for a recommendation;
 * timing, intelligibility, pitch and artistic quality are not inferred. */
export function compareVocalFragments(sources:[PcmTake,PcmTake],ranges:[CompCandidate,CompCandidate]):CompComparison{
 const sr=sources[0].sampleRate;
 if(!Number.isInteger(sr)||sr<8000||sr>96000||sources.some(s=>s.sampleRate!==sr||s.channels.length!==1||!(s.channels[0] instanceof Float32Array)||s.channels[0].length>sr*180+1))throw Error("Compara tomas WAV mono de igual frecuencia.");
 const lengths:number[]=[];
 const analyze=(s:PcmTake,r:CompCandidate)=>{
  if(!Number.isFinite(r.start)||!Number.isFinite(r.end)||r.start<0||r.end<=r.start)throw Error("Intervalo inválido.");
  const first=Math.round(r.start*sr),last=Math.round(r.end*sr);
  if(last>s.channels[0].length||last-first<sr*.5||last-first>sr*30)throw Error("Compara fragmentos de 0,5 a 30 segundos dentro de cada toma.");
  lengths.push(last-first);
  return analyzeTakeQuality({sampleRate:sr,channels:[s.channels[0].subarray(first,last)]});
 };
 const quality:[TakeQuality,TakeQuality]=[analyze(sources[0],ranges[0]),analyze(sources[1],ranges[1])];
 const [a,b]=quality,keep=(reason:string):CompComparison=>({status:"indeterminate",preferred:null,reason,quality});
 if(Math.abs(lengths[0]-lengths[1])>sr*.1)return keep("Las duraciones difieren más de 100 ms. Selecciona frases equivalentes.");
 if(a.activeRmsDb===null||b.activeRmsDb===null||a.activePercent<20||b.activePercent<20||Math.abs(a.activePercent-b.activePercent)>20)return keep("Actividad energética insuficiente o demasiado distinta; revisa si las frases son equivalentes.");
 if(a.invalidSamples||b.invalidSamples)return keep("Hay muestras inválidas. Revisa los archivos originales.");
 const usable=(q:TakeQuality)=>q.nearClipSamples===0&&q.activeRmsDb!==null&&q.activeRmsDb>=-36&&q.peakDb>=-24&&q.peakDb<=-1;
 const rate=(q:TakeQuality,i:number)=>q.nearClipSamples/lengths[i];
 const choose=(preferred:0|1,reason:string):CompComparison=>({status:"recommend",preferred,reason,quality});
 if(usable(a)&&b.nearClipSamples>=Math.max(8,lengths[1]*.001)&&rate(b,1)>rate(a,0))return choose(0,"El fragmento 1 tiene margen de pico y evita las muestras cercanas a saturación del fragmento 2.");
 if(usable(b)&&a.nearClipSamples>=Math.max(8,lengths[0]*.001)&&rate(a,0)>rate(b,1))return choose(1,"El fragmento 2 tiene margen de pico y evita las muestras cercanas a saturación del fragmento 1.");
 if(usable(a)&&b.activeRmsDb<-45&&a.activeRmsDb-b.activeRmsDb>=12&&b.peakDb<-28)return choose(0,"El fragmento 1 tiene un nivel de entrada más aprovechable; el segundo es muy débil.");
 if(usable(b)&&a.activeRmsDb<-45&&b.activeRmsDb-a.activeRmsDb>=12&&a.peakDb<-28)return choose(1,"El fragmento 2 tiene un nivel de entrada más aprovechable; el primero es muy débil.");
 return keep("Sin ventaja técnica clara. Escucha las dos interpretaciones y elige por intención, afinación y ritmo.");
}
