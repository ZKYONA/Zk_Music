import type {PcmTake} from "./pcm";
import type {PitchRegion} from "./vocalPitch";
import type {VocalKey} from "./voiceProducer";
import {MAX_PRODUCTION_SECONDS,PRODUCTION_RATE} from "./productionLimits.ts";
export type HarmonyMode="off"|"upper"|"lower";
export interface HarmonyNote{start:number;end:number;sourceMidi:number;targetMidi:number}
const pc=(n:number)=>(n%12+12)%12;
const modes={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10]};
export function planDiatonicHarmony(regions:PitchRegion[],key:VocalKey,mode:HarmonyMode):HarmonyNote[]{
 if(!Number.isInteger(key.root)||key.root<0||key.root>11||!["major","minor"].includes(key.scale)||!["off","upper","lower"].includes(mode))throw Error("Armonía inválida.");
 if(mode==="off")return [];
 const scale=modes[key.scale],inside=(n:number)=>scale.includes(pc(n-key.root));
 return regions.flatMap(n=>{
  if(![n.start,n.end,n.midi,n.confidence].every(Number.isFinite)||n.start<0||n.end-n.start<.12||n.midi<35||n.midi>86||n.confidence<.88)return [];
  let base=Math.round(n.midi);if(!inside(base))base=inside(base-1)?base-1:base+1;
  const direction=mode==="upper"?1:-1;let target=base,count=0;
  while(count<2){target+=direction;if(inside(target))count++;}
  return Math.abs(target-n.midi)<=6&&target>=30&&target<=90?[{start:n.start,end:n.end,sourceMidi:n.midi,targetMidi:target}]:[];
 });
}
/** Period-aligned granular shifting on confident voiced regions only. Unvoiced gaps are silent.
 * No formant model: this is a derived harmony effect, not a new vocal performance. */
export function renderDiatonicHarmony(take:PcmTake,notes:HarmonyNote[]):PcmTake{
 const sr=take.sampleRate,n=take.channels[0]?.length??0;
 if(sr!==PRODUCTION_RATE||take.channels.length!==1||!n||n>sr*MAX_PRODUCTION_SECONDS||notes.length>1000)throw Error("Fuente de armonía inválida.");
 const input=take.channels[0],out=new Float32Array(n);let end=0;
 for(const note of notes){
  if(![note.start,note.end,note.sourceMidi,note.targetMidi].every(Number.isFinite)||note.start<end-1e-7||note.end<=note.start||note.end>n/sr+.0001||note.sourceMidi<35||note.sourceMidi>86||Math.abs(note.targetMidi-note.sourceMidi)>6)throw Error("Región de armonía inválida.");
  end=note.end;
  const first=Math.round(note.start*sr),last=Math.min(n,Math.round(note.end*sr)),len=last-first;if(len<2)continue;
  const f=440*2**((note.sourceMidi-69)/12),ratio=2**((note.targetMidi-note.sourceMidi)/12),span=Math.max(2,2*Math.round(.018*f)*sr/f),increment=(1-ratio)/span,fade=Math.max(1,Math.min(Math.round(sr*.022),Math.floor(len/2)));
  const read=(at:number)=>{const pos=Math.max(first,Math.min(last-1,at)),j=Math.floor(pos),frac=pos-j,a=input[j],b=input[Math.min(j+1,last-1)];return (Number.isFinite(a)?a:0)*(1-frac)+(Number.isFinite(b)?b:0)*frac;};
  let phase=.25;
  for(let i=first;i<last;i++){
   const q=(phase+.5)%1,w=.5-.5*Math.cos(2*Math.PI*phase),a=i+span*(.5-phase),b=i+span*(.5-q),edge=Math.min(1,(i-first)/fade,(last-1-i)/fade);
   out[i]=Math.max(-1,Math.min(1,(read(a)*w+read(b)*(1-w))*edge));
   phase+=increment;phase-=Math.floor(phase);
  }
 }
 return {sampleRate:sr,channels:[out]};
}
