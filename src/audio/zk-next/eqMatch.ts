import {audibleTracks,type GroupMixer} from "./groupMixer.ts";
import {FLAT_EQ,type TrackEq} from "./trackEq.ts";
import type {StudioTrack,RenderedMix} from "./mixClient";
import type {ReferenceMetrics} from "./referenceMatch";
export const EQ_MATCH_MAX_SECONDS=120;
export interface EqMatchPlan{tracks:StudioTrack[];changed:string[];eq:TrackEq}
export interface EqMatchCandidate{source:Blob;originalLufs:number;sourceTracks:StudioTrack[];projectId:string;tracks:StudioTrack[];render:RenderedMix;before:number;after:number;changed:string[];eq:TrackEq}
export interface EqMatchTrial{candidate:EqMatchCandidate|null;message:string}
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
function validBands(a:number[]|null):a is number[]{return !!a&&a.length===5&&a.every(x=>Number.isFinite(x)&&x>=0&&x<=100)&&Math.abs(a.reduce((n,x)=>n+x,0)-100)<.1;}
/** Total variation distance in percentage points. Not a musical quality score. */
export function spectralDistance(a:ReferenceMetrics,b:ReferenceMetrics):number|null{
 return validBands(a.bands)&&validBands(b.bands)?a.bands.reduce((sum,x,i)=>sum+Math.abs(x-b.bands![i]),0)/2:null;
}
function comparable(a:ReferenceMetrics,b:ReferenceMetrics){return a.duration>=2&&b.duration>=2&&Math.min(a.duration,b.duration)/Math.max(a.duration,b.duration)>=.8&&a.lufs!==null&&b.lufs!==null;}
export function planEqMatch(tracks:StudioTrack[],a:ReferenceMetrics,b:ReferenceMetrics,groups:GroupMixer={}):EqMatchPlan|null{
 const gap=spectralDistance(a,b);
 if(!comparable(a,b)||gap===null||gap<3||!validBands(a.bands)||!validBands(b.bands))return null;
 const aggregate=(x:number[])=>[x[0]+x[1],x[2]+x[3],x[4]];
 const actual=aggregate(a.bands),target=aggregate(b.bands);
 // Small, broad bells. Do not boost a largely missing band or alter a custom EQ.
 const gain=(i:number)=>Math.round(clamp(.6*10*Math.log10((target[i]+2)/(actual[i]+2)),-1.5,actual[i]<2?0:1.5)*10)/10;
 const eq:TrackEq={...FLAT_EQ,low:gain(0),mid:gain(1),high:gain(2),lowHz:160,midHz:1500,highHz:8500,lowQ:.5,midQ:.5,highQ:.5};
 if(Math.max(Math.abs(eq.low),Math.abs(eq.mid),Math.abs(eq.high))<.3)return null;
 const active=new Set(audibleTracks(tracks,groups).filter(t=>t.group==="instruments"&&(!t.eq||t.eq.low===0&&t.eq.mid===0&&t.eq.high===0&&!t.eq.highpass&&t.eq.lowHz===undefined&&t.eq.midHz===undefined&&t.eq.highHz===undefined&&t.eq.lowQ===undefined&&t.eq.midQ===undefined&&t.eq.highQ===undefined)).map(t=>t.id));
 if(!active.size)return null;
 const changed:string[]=[];const next=tracks.map(t=>{if(!active.has(t.id))return t;changed.push(t.name);return {...t,eq:{...eq}};});
 return {tracks:next,changed,eq};
}
export function acceptEqMatch(original:ReferenceMetrics,candidate:ReferenceMetrics,reference:ReferenceMetrics,before:RenderedMix,after:RenderedMix):boolean{
 const x=spectralDistance(original,reference),y=spectralDistance(candidate,reference),a=before.master,b=after.master;
 if(!comparable(original,reference)||!comparable(candidate,reference)||x===null||y===null||x-y<Math.max(1,x*.08)||!a||!b||a.outputLufs===null||b.outputLufs===null||a.targetLufs!==b.targetLufs)return false;
 const numbers=[original.lufs,candidate.lufs,original.crestDb,candidate.crestDb,a.outputLufs,b.outputLufs,a.estimatedPeakDbtp,b.estimatedPeakDbtp,a.limiterReductionDb,b.limiterReductionDb,before.stats.duration,after.stats.duration,before.stats.peakDb,before.stats.rmsDb,after.stats.peakDb,after.stats.rmsDb];
 if(!numbers.every(v=>typeof v==="number"&&Number.isFinite(v)))return false;
 return Math.abs(original.duration-candidate.duration)<.001&&Math.abs(original.lufs!-candidate.lufs!)<=1&&Math.abs(a.outputLufs-b.outputLufs)<=1&&b.estimatedPeakDbtp<=-.99&&b.limiterReductionDb<=a.limiterReductionDb+.5&&candidate.crestDb!>=original.crestDb!-1.5&&(after.stats.peakDb-after.stats.rmsDb)>=(before.stats.peakDb-before.stats.rmsDb)-1.5&&Math.abs(before.stats.duration-after.stats.duration)<.001&&(candidate.correlation===null||original.correlation===null||candidate.correlation>=Math.max(-.1,original.correlation-.1)||original.correlation<-.1&&candidate.correlation>=original.correlation);
}
