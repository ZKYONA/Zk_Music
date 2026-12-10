import type {PcmTake} from "./pcm";
import {MAX_PRODUCTION_SECONDS,PRODUCTION_RATE} from "./productionLimits.ts";
export type VocalQualityStatus="accepted"|"fallback"|"low-signal";
export interface VocalQualityReport{status:VocalQualityStatus;reason:string;activeWindows:number;activeChangeDb:number|null;worstLossDb:number|null;outputPeakDb:number}
const db=(x:number)=>20*Math.log10(Math.max(x,1e-9));
const rmsDb=(energy:number)=>db(Math.sqrt(energy));
const ceiling=10**(-1/20);
function length(t:PcmTake):number{
 const n=t.channels[0]?.length??0;
 if(t.sampleRate!==PRODUCTION_RATE||!n||n>MAX_PRODUCTION_SECONDS*PRODUCTION_RATE||t.channels.length<1||t.channels.length>2||t.channels.some(c=>c.length!==n))throw Error("Formato vocal incompatible.");
 return n;
}
function scan(t:PcmTake,n:number){
 const window=960,energy:number[]=[];let peak=0;
 for(let start=0;start<n;start+=window){
  const end=Math.min(n,start+window);let sum=0;
  for(const c of t.channels)for(let i=start;i<end;i++){const x=c[i];if(!Number.isFinite(x))return null;peak=Math.max(peak,Math.abs(x));sum+=x*x;}
  energy.push(sum/((end-start)*t.channels.length));
 }
 return {energy,peak};
}
/** Conservative post-FX energy/peak safety check, not a speech intelligibility,
 * pitch-accuracy or artistic-quality measurement. Compare aligned PCM after tuning. */
export function guardVocalFinish(reference:PcmTake,candidate:PcmTake):{take:PcmTake;report:VocalQualityReport}{
 const n=length(reference),a=scan(reference,n);
 if(!a)throw Error("La fuente vocal contiene muestras inválidas.");
 const safe=()=>a.peak<=ceiling?reference:{sampleRate:reference.sampleRate,channels:reference.channels.map(c=>Float32Array.from(c,x=>x*ceiling/a.peak))};
 let count=0,change:number|null=null,worst:number|null=null;
 const fallback=(status:VocalQualityStatus,reason:string)=>({take:safe(),report:{status,reason,activeWindows:count,activeChangeDb:change,worstLossDb:worst,outputPeakDb:db(Math.min(a.peak,ceiling))}});
 let b:ReturnType<typeof scan>;
 try{if(length(candidate)!==n||candidate.channels.length!==reference.channels.length)return fallback("fallback","Formato o duración alterados.");b=scan(candidate,n);}catch{return fallback("fallback","Formato de salida inválido.");}
 if(!b||b.peak>1)return fallback("fallback","Salida inválida o saturada.");
 const sorted=[...a.energy].sort((x,y)=>x-y),high=sorted[Math.floor((sorted.length-1)*.85)];
 if(rmsDb(high)<-55)return fallback("low-signal","Señal insuficiente para validar la mejora.");
 const threshold=Math.max(10**(-50/10),high*.1);
 let sumA=0,sumB=0,worstLoss=0;
 for(let i=0;i<a.energy.length;i++){
  if(a.energy[i]<threshold)continue;
  count++;sumA+=a.energy[i];sumB+=b.energy[i];
  worstLoss=Math.max(worstLoss,rmsDb(a.energy[i])-rmsDb(b.energy[i]));
 }
 if(count<3)return fallback("low-signal","Muy pocos segmentos activos para evaluar la mejora.");
 change=rmsDb(sumB/count)-rmsDb(sumA/count);worst=worstLoss;
 if(change< -12||change>9||worst>24)return fallback("fallback","Cambio de energía excesivo o pérdida de un segmento activo.");
 return {take:candidate,report:{status:"accepted",reason:"Validación técnica de energía y picos superada.",activeWindows:count,activeChangeDb:change,worstLossDb:worst,outputPeakDb:db(b.peak)}};
}
