import {voicedSpans} from "./voicedProtection.ts";
import {synchronousPitchRegion} from "./synchronousPitch.ts";
import {findNearestScaleTarget,type TuningSettings} from "../tuning.ts";
import {detectPitchYin} from "./pitch.ts";
import type {PcmTake,PitchEdit} from "./pcm";
export type {PitchEdit} from "./pcm";
export interface PitchRegion{start:number;end:number;midi:number;confidence:number}
const HOP=.04,MAX_REGIONS=1000;
function check(t:PcmTake){const n=t.channels[0]?.length??0;if(!Number.isInteger(t.sampleRate)||t.sampleRate<8000||t.sampleRate>192000||!n||t.channels.length<1||t.channels.length>2||t.channels.some(c=>c.length!==n)||n/t.sampleRate>180.01||n*t.channels.length*4>128*1024*1024)throw Error("El editor de afinación admite hasta 3 minutos y 128 MiB PCM.");return n;}
/** Monophonic analysis, averaged downsampling and confidence-gated note segmentation. */
export function analyzeVocalNotes(take:PcmTake):PitchRegion[]{
 const n=check(take),sr=take.sampleRate,rate=8000,scale=sr/rate,duration=n/sr;
 const mono=new Float32Array(Math.floor(n/scale));
 for(let i=0;i<mono.length;i++){const first=Math.floor(i*scale),last=Math.min(n,Math.floor((i+1)*scale));let sum=0;for(let j=first;j<last;j++)for(const c of take.channels)sum+=Number.isFinite(c[j])?c[j]:0;mono[i]=sum/((last-first)*take.channels.length);}
 const window=new Float32Array(480),out:PitchRegion[]=[];let run:{start:number;end:number;note:number;values:number[];confidence:number}|null=null;
 function flush(){if(run&&run.end-run.start>=.079&&out.length<MAX_REGIONS){const sorted=run.values.sort((a,b)=>a-b);out.push({start:run.start,end:run.end,midi:sorted[Math.floor(sorted.length/2)],confidence:run.confidence/run.values.length});}run=null;}
 for(let start=0;start<duration;start+=HOP){const end=Math.min(duration,start+HOP),center=Math.round((start+HOP/2)*rate),first=center-240;for(let j=0;j<window.length;j++)window[j]=mono[first+j]??0;
  const p=detectPitchYin(window,rate);
  if(!p||p.confidence<.82){flush();continue;}
  const note=p.midi+p.cents/100;
  if(run&&Math.abs(note-run.note)<.85){run.end=end;run.values.push(note);run.confidence+=p.confidence;}
  else{flush();run={start,end,note,values:[note],confidence:p.confidence};}
 }
 flush();return out;
}
export function validatePitchEdits(edits:PitchEdit[],duration:number){if(!Array.isArray(edits)||edits.length>MAX_REGIONS)throw Error("Correcciones inválidas.");let end=0;for(const e of edits){if(!e||![e.start,e.end,e.semitones,e.sourceMidi].every(Number.isFinite)||e.start<end-1e-7||e.end<=e.start||e.end>duration+.0001||Math.abs(e.semitones)>3||e.sourceMidi<35||e.sourceMidi>86)throw Error("Corrección de nota inválida.");end=e.end;}}
/** Pitch-synchronous correction with a conservative granular fallback; same duration and linked stereo timing. */
export function correctVocalNotes(take:PcmTake,edits:PitchEdit[]):PcmTake{return correctVocalNotesWithReport(take,edits).take;}
export function correctVocalNotesWithReport(take:PcmTake,edits:PitchEdit[]):{take:PcmTake;applied:number;protectedSeconds:number}{
 const n=check(take),sr=take.sampleRate;validatePitchEdits(edits,n/sr);
 const channels=take.channels.map(c=>c.slice());let applied=0,protectedFrames=0;
 for(const e of edits){if(Math.abs(e.semitones)<.005)continue;const start=Math.round(e.start*sr),end=Math.min(n,Math.round(e.end*sr));const spans=voicedSpans(take,start,end,e.sourceMidi);protectedFrames+=end-start-spans.reduce((sum,s)=>sum+s.last-s.first,0);if(spans.length)applied++;
  for(const {first,last} of spans){const len=last-first;if(len<2)continue;
  if(synchronousPitchRegion(take,channels,first,last,e.sourceMidi,e.semitones))continue;
  const f=440*2**((e.sourceMidi-69)/12),span=Math.max(2,2*Math.round(.018*f)*sr/f),ratio=2**(e.semitones/12),increment=(1-ratio)/span,fade=Math.max(1,Math.min(Math.round(sr*.012),Math.floor(len/2)));
  let phase=.25;
  for(let i=first;i<last;i++){const q=(phase+.5)%1,w=.5-.5*Math.cos(2*Math.PI*phase),a=i+span*(.5-phase),b=i+span*(.5-q),edge=Math.min(1,(i-first)/fade,(last-1-i)/fade);
   for(let c=0;c<channels.length;c++){const input=take.channels[c],read=(at:number)=>{const pos=Math.max(first,Math.min(last-1,at)),j=Math.floor(pos),f=pos-j;return (input[j]??0)*(1-f)+(input[Math.min(last-1,j+1)]??0)*f;};const raw=input[i],shifted=read(a)*w+read(b)*(1-w);channels[c][i]=raw+(shifted-raw)*edge;}
   phase+=increment;phase-=Math.floor(phase);
  }
  }
 }
 return {take:{sampleRate:sr,channels},applied,protectedSeconds:protectedFrames/sr};
}

/** Apply scale-constrained correction with adjustable strength; keep the vibrato contour within each region. */
export function suggestPitchEdits(regions:PitchRegion[],settings:TuningSettings,strength:number,minConfidence=.82):PitchEdit[]{
 if(!Number.isInteger(settings.root)||settings.root<0||settings.root>11||!["chromatic","major","minor","major-pentatonic","minor-pentatonic"].includes(settings.scale)||!Number.isFinite(strength)||strength<0||strength>100||!Number.isFinite(minConfidence)||minConfidence<0||minConfidence>1)throw Error("Ajustes de afinación inválidos.");
 return regions.filter(n=>n.confidence>=minConfidence).map(n=>{const midi=Math.round(n.midi),target=findNearestScaleTarget({midi,cents:(n.midi-midi)*100,frequency:440*2**((n.midi-69)/12),note:"",octave:Math.floor(midi/12)-1,confidence:n.confidence},settings);return {start:n.start,end:n.end,sourceMidi:n.midi,semitones:Math.max(-3,Math.min(3,((target?.midi??n.midi)-n.midi)*strength/100))};}).filter(e=>Math.abs(e.semitones)>.005);
}
