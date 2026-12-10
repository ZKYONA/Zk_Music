export interface LayerLevel{rmsDb:number;peakDb:number;gainDb:number;role:"lead"|"backing"}
export interface LayerBalanceReport{status:"adjusted"|"unchanged"|"unmeasurable";secondaryCount:number;reductionDb:number;estimatedRelativeDb:number|null}
const amplitude=(db:number)=>10**(db/20);
const level=(a:number)=>20*Math.log10(Math.max(a,1e-12));
/** Conservative initial gain staging for vocal layers. Sum amplitudes rather
 * than assuming that copies or harmonies are statistically independent.
 * Uses whole-track RMS and peak bounds, not a perceived-loudness measure.
 * Does not change the lead, pan, arrangement, effects or source samples. */
export function balanceVocalLayers(input:LayerLevel[]):{gains:number[];report:LayerBalanceReport}{
 if(input.length>5||input.some(t=>!["lead","backing"].includes(t.role)||![t.rmsDb,t.peakDb,t.gainDb].every(Number.isFinite)||t.rmsDb>t.peakDb+.001||t.peakDb>3||t.gainDb< -36||t.gainDb>8))throw Error("Niveles vocales inválidos.");
 const gains=input.map(t=>t.gainDb),secondary=input.filter(t=>t.role==="backing");
 const report:LayerBalanceReport={status:"unmeasurable",secondaryCount:secondary.length,reductionDb:0,estimatedRelativeDb:null};
 const lead=input.filter(t=>t.role==="lead"&&t.rmsDb>=-60);
 if(!lead.length||!secondary.length)return {gains,report};
 // Use the strongest audible lead as the reference rather than rewarding
 // multiple lead tracks with a larger secondary budget.
 const ref=Math.max(...lead.map(t=>amplitude(t.rmsDb+t.gainDb)));
 const secondarySum=(values:number[])=>input.reduce((n,t,i)=>n+(t.role==="backing"?amplitude(t.rmsDb+values[i]):0),0);
 const sum=secondarySum(gains),budget=ref*amplitude(-9);
 const cut=Math.max(0,level(sum/budget));
 for(let i=0;i<input.length;i++){
  const t=input[i];if(t.role!=="backing")continue;
  // Secondary tracks must not be boosted into clipping, even when sparse.
  gains[i]=Math.max(-36,Math.min(t.gainDb-cut,-3-t.peakDb));
 }
 report.reductionDb=Math.max(0,...input.map((t,i)=>t.gainDb-gains[i]));
 report.estimatedRelativeDb=level(secondarySum(gains)/ref);
 report.status=report.reductionDb>.001?"adjusted":"unchanged";
 return {gains,report};
}
