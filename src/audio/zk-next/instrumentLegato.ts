import type {Melody} from "./sequencer";
export interface LegatoLink{incoming:boolean;outgoing:boolean;nextInterval?:number}
/** Conservative intra-bar phrase detection: only monophonic, adjacent pitches
 * with nearly connected nominal gates. Chords, repeated notes, leaps and
 * deliberate pauses keep their independent articulations. */
export function planLegato(m:Melody|undefined,bpm:number,swing:number):Record<number,LegatoLink>{
 const result:Record<number,LegatoLink>={};
 if(!m?.enabled||!m.legato||m.steps.some(row=>row.length>1)||!Number.isFinite(bpm)||bpm<60||bpm>200)return result;
 const step=60/bpm/4,at=(s:number)=>(s+(s%2?swing/100:0))*step;
 const events=m.steps.flatMap((row,s)=>row.length?[{s,n:row[0],duration:(m.durations?.[s+":"+row[0]]??m.length*.9)*step}]:[]);
 for(let i=0;i+1<events.length;i++){
  const a=events[i],b=events[i+1],interval=at(b.s)-at(a.s),gap=interval-a.duration,delta=Math.abs(a.n-b.n);
  if(delta<1||delta>7||interval>.65||interval<.07||gap>.045||gap<-.08||a.duration<.07)continue;
  result[a.s]={...result[a.s],incoming:result[a.s]?.incoming??false,outgoing:true,nextInterval:interval};
  result[b.s]={...result[b.s],incoming:true,outgoing:result[b.s]?.outgoing??false};
 }
 return result;
}
/** Preserve attacks on phrase starts. Shorten release into a linked note,
 * slightly bridge small gaps, and reduce envelope attack on continuation.
 * No pitch glide or recorded interval-transition sample is implied. */
export function legatoEnvelope(gate:number,attack:number,release:number,link?:LegatoLink){
 if(!link)return {gate,attack,release};
 return {gate:link.outgoing&&link.nextInterval!==undefined?Math.min(gate+.025,link.nextInterval):gate,
  attack:link.incoming?Math.min(attack,.012):attack,
  release:link.outgoing?Math.min(release,.040):release};
}
