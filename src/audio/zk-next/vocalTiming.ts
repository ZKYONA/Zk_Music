import {MAX_PRODUCTION_SECONDS} from "./productionLimits.ts";
import type {PcmTake} from "./pcm";
export interface RhythmEstimate{bpm:number;phase:number;confidence:number;onsets:number;automatic:boolean}
export type VocalDelivery="melodic"|"rap";
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
/** Short-time amplitude attacks, not a phoneme or beat transcription model. */
export function vocalOnsets(take:PcmTake):number[]{
 const sr=take.sampleRate,x=take.channels[0];if(!x||!Number.isFinite(sr)||sr<8000||sr>192000||x.length/sr>MAX_PRODUCTION_SECONDS+.001)throw Error("Audio rítmico inválido.");
 const hop=Math.round(sr*.01),levels:number[]=[];let max=0;
 for(let i=0;i<x.length;i+=hop){let sum=0;const end=Math.min(x.length,i+hop);for(let j=i;j<end;j++){const v=Number.isFinite(x[j])?x[j]:0;sum+=v*v;}const rms=Math.sqrt(sum/(end-i));levels.push(rms);max=Math.max(max,rms);}
 if(max<.003)return [];
 const flux=levels.map((v,i)=>Math.max(0,Math.log1p(40*v/max)-Math.log1p(40*(levels[i-2]??0)/max)));
 const positive=flux.filter(v=>v>.015).sort((a,b)=>a-b),threshold=Math.max(.12,positive[Math.floor(positive.length*.65)]??0);
 const hits:number[]=[];let last=-Infinity;
 for(let i=0;i<flux.length;i++){if(levels[i]<max*.035||flux[i]<threshold||flux[i]<(flux[i-1]??0)||flux[i]<=(flux[i+1]??0)||i*hop/sr-last<.09)continue;last=i*hop/sr;hits.push(last);}
 return hits;
}
/** Fit a regular eighth-note grid, with a genre-tempo prior and conservative fallback. */
export function estimateVocalRhythm(onsets:number[],preferred:number):RhythmEstimate{
 if(!Number.isInteger(preferred)||preferred<60||preferred>200||onsets.some(t=>!Number.isFinite(t)||t<0||t>MAX_PRODUCTION_SECONDS))throw Error("Parámetros de ritmo inválidos.");
 const times=[...onsets].sort((a,b)=>a-b),fallback={bpm:preferred,phase:0,confidence:0,onsets:times.length,automatic:false};
 if(times.length<7||times.at(-1)!-times[0]<2.5)return fallback;
 function fit(bpm:number,ts:number[]){let a=0,b=0;const period=30/bpm;for(const t of ts){const angle=2*Math.PI*t/period;a+=Math.cos(angle);b+=Math.sin(angle);}return {coherence:Math.hypot(a,b)/ts.length,phase:((Math.atan2(b,a)/(2*Math.PI)%1+1)%1)*period};}
 let best=preferred,quality=-Infinity;
 for(let bpm=Math.max(60,Math.round(preferred*.78));bpm<=Math.min(200,Math.round(preferred*1.22));bpm++){const f=fit(bpm,times),score=f.coherence-.20*Math.abs(Math.log(bpm/preferred));if(score>quality){quality=score;best=bpm;}}
 const fitAll=fit(best,times),half=Math.floor(times.length/2),first=fit(best,times.slice(0,half)),second=fit(best,times.slice(half)),confidence=Math.min(fitAll.coherence,first.coherence,second.coherence);
 if(confidence<.67)return {...fallback,confidence};
 const period=30/best;const phase=fitAll.phase>period-.025?0:fitAll.phase;
 return {bpm:best,phase:Math.round(phase*1000)/1000,confidence,onsets:times.length,automatic:true};
}
