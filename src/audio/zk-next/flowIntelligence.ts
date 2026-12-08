import type {PcmTake} from "./pcm";
import type {Pattern} from "./sequencer";
import {validatePattern,noteDurationSteps} from "./sequencer.ts";
export const FLOW_HOP=.02;
export interface FlowReport{activeSeconds:number;softenedNotes:number;removedHats:number;responseHats:number;responseNotes:number}
export interface FlowSource{take:PcmTake;offset:number}
/** Activity envelope, not speech recognition. Use pre-cleanup PCM and union
 * activity across voices, including their timeline offsets. */
export function vocalActivity(sources:FlowSource[],duration:number):Uint8Array{
 if(!Number.isFinite(duration)||duration<=0||duration>180.001||sources.length>3)throw Error("Duración de fraseo inválida.");
 const mask=new Uint8Array(Math.ceil(duration/FLOW_HOP));
 for(const {take,offset} of sources){
  const sr=take.sampleRate,n=take.channels[0]?.length??0;
  if(sr!==48000||!n||n>sr*180||take.channels.length<1||take.channels.length>2||take.channels.some(c=>c.length!==n)||!Number.isFinite(offset)||offset<0||offset>duration)throw Error("Fuente de fraseo inválida.");
  const hop=Math.round(sr*FLOW_HOP),levels:number[]=[];
  for(let i=0;i<n;i+=hop){let power=0;const end=Math.min(n,i+hop);for(const c of take.channels)for(let j=i;j<end;j++){const x=Number.isFinite(c[j])?c[j]:0;power+=x*x;}levels.push(Math.sqrt(power/((end-i)*take.channels.length)));}
  const sorted=[...levels].sort((a,b)=>a-b),peak=sorted.at(-1)??0,p90=sorted[Math.floor((sorted.length-1)*.90)]??0,floor=sorted[Math.floor((sorted.length-1)*.20)]??0;
  if(peak<.004)continue;
  const threshold=Math.max(.0035,Math.max(p90,peak*.3)*.075,Math.min(floor*2.2,Math.max(p90,peak*.3)*.4));
  for(let i=0;i<levels.length;i++){if(levels[i]<threshold)continue;
   // Include one adjacent block for short consonants and boundary uncertainty.
   const first=Math.max(0,Math.floor((offset+(i-1)*FLOW_HOP)/FLOW_HOP)),last=Math.min(mask.length,Math.ceil((offset+(i+2)*FLOW_HOP)/FLOW_HOP));mask.fill(1,first,last);
  }
 }
 return mask;
}
function coverage(mask:Uint8Array,start:number,end:number):number{
 const first=Math.max(0,Math.floor(start/FLOW_HOP)),last=Math.min(mask.length,Math.ceil(end/FLOW_HOP));if(last<=first)return 0;
 let sum=0;for(let i=first;i<last;i++)sum+=mask[i];return sum/(last-first);
}
/** Retain primary drums, bass, pitches, and timing. Reduce only secondary
 * melody note velocities during occupied steps and selected offbeat hats.
 * Add at most one response hat and one quiet chord-tone reply per bar,
 * only in a measured pause after activity. Never invent new chord pitches. */
export function adaptFlow(patterns:Pattern[],mask:Uint8Array,phase:number,duration:number):{patterns:Pattern[];report:FlowReport}{
 if(!Number.isFinite(phase)||phase<0||!Number.isFinite(duration)||duration<=0||duration>180.001||mask.length!==Math.ceil(duration/FLOW_HOP)||mask.some(v=>v!==0&&v!==1)||patterns.length>151)throw Error("Mapa de fraseo inválido.");
 const report:FlowReport={activeSeconds:Math.min(duration,mask.reduce((n,x)=>n+Number(!!x),0)*FLOW_HOP),softenedNotes:0,removedHats:0,responseHats:0,responseNotes:0};
 if(report.activeSeconds<.12)return {patterns,report};
 const next=patterns.map((input,bar)=>{
  const p=validatePattern(input),step=60/p.bpm/4,base=phase+bar*16*step;
  if(p.bars!==1||p.arrangement||p.melodyBars)throw Error("Flow requiere compases independientes.");
  const start=(s:number)=>base+(s+(s%2?p.swing/100:0))*step;
  const occupied=Array.from({length:16},(_,s)=>coverage(mask,start(s),Math.min(duration,start(s+1))));
  const recentPhrase=(s:number)=>coverage(mask,Math.max(0,start(s)-3*step),start(s))>=.20;
  let response=false;
  for(let s=0;s<16;s++){
   const dense=occupied[s]>=.65;
   if(dense&&s%4!==0&&p.melody?.enabled){
    const velocities={...p.melody.velocities};
    for(const midi of p.melody.steps[s]){const key=s+":"+midi,old=velocities[key]??100,v=Math.max(1,Math.round(old*.8));if(v<old){velocities[key]=v;report.softenedNotes++;}}
    p.melody.velocities=velocities;
   }
   if(dense&&s%4===1&&p.drums.hat[s]){p.drums.hat[s]=false;report.removedHats++;}
   // A response needs an actual preceding phrase and two clear steps.
   if(!response&&s>=2&&s<=14&&s%2===1&&!p.drums.hat[s]&&start(s+2)<=duration&&occupied[s]<.1&&occupied[s+1]<.1&&(occupied.slice(Math.max(0,s-3),s).some(v=>v>=.65)||s===1&&recentPhrase(s))){
    p.drums.hat[s]=true;report.responseHats++;response=true;
   }
  }
  // A melodic reply uses only notes already present in this bar's chord.
  // Require three distinct pitches, real preceding activity and a fully
  // available two-step pause. Leave sustained notes and the next attack alone.
  const m=p.melody;
  if(m?.enabled&&m.volume>0){
   const palette=[...new Set(m.steps.flat())].sort((a,b)=>a-b);
   if(palette.length>=3){
    for(let s=1;s<=13;s+=2){
     if(start(s+2)>duration||occupied[s]!==0||occupied[s+1]!==0||!recentPhrase(s)||m.steps[s].length||m.steps[s+1].length)continue;
     const overlaps=m.steps.slice(0,s).some((notes,j)=>notes.some(n=>start(j)+noteDurationSteps(m,j,n)*step>start(s)-.12*step));
     if(overlaps)continue;
     const note=palette[bar%2===0?palette.length-1:Math.max(0,palette.length-2)];
     const key=s+":"+note;
     m.steps[s]=[note];m.velocities={...m.velocities,[key]:64};m.durations={...m.durations,[key]:.65};
     report.responseNotes++;break;
    }
   }
  }
  return validatePattern(p);
 });
 return {patterns:next,report};
}
