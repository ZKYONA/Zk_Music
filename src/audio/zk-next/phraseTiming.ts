import {MAX_PRODUCTION_SECONDS,PRODUCTION_RATE} from "./productionLimits.ts";
import type {PcmTake} from "./pcm";
import type {RhythmEstimate} from "./vocalTiming";
export interface PhraseShift{start:number;end:number;shift:number}
export interface PhraseTimingReport{moved:number;maxShiftMs:number}
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
/** Detect separated activity islands and move only complete phrases within quiet gaps.
 * No resampling, pitch change or forced syllable segmentation. Positions in sample frames. */
export function planPhraseTiming(take:PcmTake,offset:number,rhythm:RhythmEstimate,strength:number):PhraseShift[]{
 const sr=take.sampleRate,n=take.channels[0]?.length??0;
 if(sr!==PRODUCTION_RATE||!n||n>sr*MAX_PRODUCTION_SECONDS||take.channels.length!==1||!Number.isFinite(offset)||offset<0||offset>MAX_PRODUCTION_SECONDS||!Number.isFinite(strength)||strength<0||strength>100||!Number.isInteger(rhythm.bpm)||rhythm.bpm<60||rhythm.bpm>200||!Number.isFinite(rhythm.phase)||rhythm.phase<0||rhythm.phase>30/rhythm.bpm+.001||!Number.isFinite(rhythm.confidence))throw Error("Ajuste de timing inválido.");
 if(!rhythm.automatic||rhythm.confidence<.67||strength===0)return [];
 const x=take.channels[0],hop=480,levels:number[]=[];let peak=0;
 for(let i=0;i<n;i+=hop){let sum=0;const end=Math.min(n,i+hop);for(let j=i;j<end;j++){const v=Number.isFinite(x[j])?x[j]:0;sum+=v*v;}const rms=Math.sqrt(sum/(end-i));levels.push(rms);peak=Math.max(peak,rms);}
 if(peak<.003)return [];
 // A quiet gap must exceed 160 ms; keep consonants and breaths near the phrase.
 const threshold=Math.max(.0025,peak*.045),regions:{first:number;last:number}[]=[];
 let first=-1,last=-1;
 for(let i=0;i<levels.length;i++)if(levels[i]>=threshold){if(first<0||i-last>16){if(first>=0)regions.push({first:first*hop,last:Math.min(n,(last+1)*hop)});first=i;}last=i;}
 if(first>=0)regions.push({first:first*hop,last:Math.min(n,(last+1)*hop)});
 const padding=Math.round(.03*sr),limit=Math.round(.045*sr),step=30/rhythm.bpm,shifts:PhraseShift[]=[];
 for(let i=0;i<regions.length;i++){
  const r=regions[i];if(r.last-r.first<sr*.06)continue;
  const start=Math.max(0,r.first-padding),end=Math.min(n,r.last+padding),time=r.first/sr+offset;
  const nearest=rhythm.phase+Math.round((time-rhythm.phase)/step)*step;
  const delta=(nearest-time)*sr;
  // A phrase far away from the grid may be intentional syncopation. Do not force it.
  if(Math.abs(delta)>limit)continue;
  const shift=Math.round(clamp(delta*strength/100,-limit,limit));
  if(Math.abs(shift)<sr*.004||start+shift<0||end+shift>n)continue;
  if(i>0&&start+shift<regions[i-1].last+padding+limit)continue;
  if(i+1<regions.length&&end+shift>regions[i+1].first-padding-limit)continue;
  shifts.push({start,end,shift});
 }
 return shifts;
}
export function applyPhraseTiming(take:PcmTake,offset:number,rhythm:RhythmEstimate,strength:number):{take:PcmTake;report:PhraseTimingReport}{
 const shifts=planPhraseTiming(take,offset,rhythm,strength),source=take.channels[0],out=source.slice(),fade=Math.round(take.sampleRate*.01);
 for(const {start,end,shift} of shifts){
  for(let i=start;i<end;i++){const w=Math.min(1,(i-start)/fade,(end-1-i)/fade),v=Number.isFinite(source[i])?source[i]:0;out[i]-=v*w;out[i+shift]+=v*w;}
 }
 for(let i=0;i<out.length;i++)out[i]=clamp(Number.isFinite(out[i])?out[i]:0,-1,1);
 return {take:{sampleRate:take.sampleRate,channels:[out]},report:{moved:shifts.length,maxShiftMs:shifts.reduce((m,s)=>Math.max(m,Math.abs(s.shift)*1000/take.sampleRate),0)}};
}
