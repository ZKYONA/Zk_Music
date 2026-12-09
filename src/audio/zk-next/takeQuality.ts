import type {PcmTake} from "./pcm";
export interface TakeQuality{peakDb:number;activeRmsDb:number|null;nearClipSamples:number;invalidSamples:number;activePercent:number;leadingQuietSeconds:number;trailingQuietSeconds:number;levelSpreadDb:number|null;status:"review"|"usable"|"insufficient"}
const db=(x:number)=>20*Math.log10(Math.max(1e-6,x));
/** Analyze direct mono capture in 50ms windows, before WAV quantization.
 * Activity is an energy proxy, not voice, breath or phrase recognition. */
export function analyzeTakeQuality(take:PcmTake):TakeQuality{
 const sr=take.sampleRate,c=take.channels[0];
 if(!Number.isInteger(sr)||sr<8000||sr>192000||take.channels.length!==1||!(c instanceof Float32Array)||!c.length||c.length>sr*180+1)throw Error("Toma directa inválida.");
 const hop=Math.round(sr*.05),blocks:{rms:number;n:number}[]=[];
 let peak=0,nearClipSamples=0,invalidSamples=0;
 for(let start=0;start<c.length;start+=hop){
  const end=Math.min(c.length,start+hop);let sum=0;
  for(let i=start;i<end;i++){const x=c[i];if(!Number.isFinite(x)){invalidSamples++;continue;}const a=Math.abs(x);peak=Math.max(peak,a);if(a>=.985)nearClipSamples++;sum+=x*x;}
  blocks.push({rms:Math.sqrt(sum/(end-start)),n:end-start});
 }
 const sorted=blocks.map(b=>b.rms).sort((a,b)=>a-b),high=sorted[Math.floor((sorted.length-1)*.9)],threshold=Math.max(.001,high*.12,sorted.at(-1)!*.035);
 const active=blocks.filter(b=>b.rms>=threshold),activeFrames=active.reduce((s,b)=>s+b.n,0);
 const first=blocks.findIndex(b=>b.rms>=threshold);let last=blocks.length-1;while(last>=0&&blocks[last].rms<threshold)last--;
 const values=active.map(b=>db(b.rms)).sort((a,b)=>a-b),spread=values.length>=6?values[Math.floor((values.length-1)*.9)]-values[Math.floor((values.length-1)*.1)]:null;
 const duration=c.length/sr,leading=first<0?duration:first*hop/sr,trailing=last<0?duration:Math.max(0,(c.length-(last+1)*hop)/sr);
 const activeRmsDb=activeFrames?db(Math.sqrt(active.reduce((s,b)=>s+b.rms*b.rms*b.n,0)/activeFrames)):null;
 const status=nearClipSamples||invalidSamples?"review":activeFrames<sr*.15?"insufficient":peak<.035||leading>=1||trailing>=1||(spread??0)>18?"review":"usable";
 return {peakDb:db(peak),activeRmsDb,nearClipSamples,invalidSamples,activePercent:100*activeFrames/c.length,leadingQuietSeconds:leading,trailingQuietSeconds:trailing,levelSpreadDb:spread,status};
}
export function validTakeQuality(value:unknown):value is TakeQuality{
 if(!value||typeof value!=="object")return false;
 const q=value as TakeQuality;
 return ["review","usable","insufficient"].includes(q.status)&&Number.isFinite(q.peakDb)&&[q.activeRmsDb,q.levelSpreadDb].every(x=>x===null||Number.isFinite(x))&&[q.nearClipSamples,q.invalidSamples].every(x=>Number.isSafeInteger(x)&&x>=0)&&Number.isFinite(q.activePercent)&&q.activePercent>=0&&q.activePercent<=100&&[q.leadingQuietSeconds,q.trailingQuietSeconds].every(x=>Number.isFinite(x)&&x>=0&&x<=180.001);
}
