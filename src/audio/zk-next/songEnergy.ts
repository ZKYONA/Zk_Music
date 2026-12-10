import type {Pattern} from "./sequencer";
import {validatePattern} from "./sequencer.ts";
import {FLOW_HOP} from "./flowIntelligence.ts";
export type EnergyRole="space"|"verse"|"lift";
export interface SongEnergyReport{status:"adaptive"|"insufficient-contrast";spaceBars:number;verseBars:number;liftBars:number;transitions:number;roles:EnergyRole[]}
/** Activity-driven arrangement, not a chorus or lyric recognizer. Group
 * neighboring bars into two-bar phrases to avoid abrupt per-note changes. */
export function adaptSongEnergy(input:Pattern[],mask:Uint8Array,phase:number,duration:number):{patterns:Pattern[];report:SongEnergyReport}{
 if(!Number.isFinite(phase)||phase<0||!Number.isFinite(duration)||duration<=phase||duration>180.001||mask.length!==Math.ceil(duration/FLOW_HOP)||mask.some(v=>v!==0&&v!==1)||input.length>151)throw Error("Mapa de estructura inválido.");
 const report:SongEnergyReport={status:"insufficient-contrast",spaceBars:0,verseBars:0,liftBars:0,transitions:0,roles:[]};
 if(input.length<4)return {patterns:input,report};
 const bpm=input[0].bpm;
 if(!Number.isFinite(bpm)||bpm<60||bpm>200||input.some(p=>p.bpm!==bpm||p.bars!==1||p.arrangement||p.melodyBars))throw Error("Estructura requiere compases independientes al mismo tempo.");
 const seconds=240/bpm;
 const coverage=(first:number,last:number)=>{
  const a=Math.max(0,Math.floor(first/FLOW_HOP)),b=Math.min(mask.length,Math.ceil(last/FLOW_HOP));if(b<=a)return 0;
  let n=0;for(let i=a;i<b;i++)n+=mask[i];return n/(b-a);
 };
 const density=input.map((_,i)=>coverage(phase+i*seconds,Math.min(duration,phase+(i+1)*seconds)));
 const max=Math.max(...density),min=Math.min(...density);
 // A constant performance or near-silence gives no reliable evidence of
 // sections. Keep the source arrangement rather than guessing a chorus.
 if(max<.35||max-min<.25)return {patterns:input,report};
 const roles:EnergyRole[]=Array(input.length).fill("verse");
 for(let i=0;i<input.length;i+=2){
  const pair=density.slice(i,i+2),average=pair.reduce((a,b)=>a+b,0)/pair.length;
  const role:EnergyRole=pair.every(v=>v<=.08)?"space":average>=Math.max(.5,max*.8)&&pair.every(v=>v>=.35)?"lift":"verse";
  for(let j=i;j<Math.min(i+2,input.length);j++)roles[j]=role;
 }
 if(new Set(roles).size<2)return {patterns:input,report};
 report.status="adaptive";report.roles=roles;report.spaceBars=roles.filter(x=>x==="space").length;report.verseBars=roles.filter(x=>x==="verse").length;report.liftBars=roles.filter(x=>x==="lift").length;report.transitions=roles.slice(1).filter((r,i)=>r!==roles[i]).length;
 const patterns=input.map((source,i)=>{
  const p=validatePattern(source),role=roles[i];
  // Preserve every written bass note, kick, snare, clap and chord.
  // Contrast comes from backing-layer balance and secondary hat density.
  if(p.melody?.enabled&&p.melody.volume>0){
   const m=p.melody;
   m.volume*=role==="space"?.82:role==="lift"?1:.90;
   if(m.layer&&m.layerVolume!==0)m.layerVolume=(m.layerVolume??35)*(role==="space"?.48:role==="verse"?.68:1);
  }
  if(role==="space")for(const s of [1,5,9,13])p.drums.hat[s]=false;
  return validatePattern(p);
 });
 return {patterns,report};
}
