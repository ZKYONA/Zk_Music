import {harmonyEvents} from "./harmonyEngine.ts";
import {bassGateSteps,bassVelocity} from "./bassExpression.ts";
import {DRUMS,validatePattern,songBars,scoreBar,noteDurationSteps,type Pattern,type Drum} from "./sequencer.js";
const PPQ=480,STEP=PPQ/4;
type Event={tick:number;order:number;bytes:number[]};
type Note={tick:number;end:number;pitch:number;velocity:number};
const drumNotes:Record<Drum,number>={kick:36,snare:38,hat:42,clap:39};
function vlq(value:number):number[]{
 if(!Number.isInteger(value)||value<0||value>0x0fffffff)throw new Error("Tiempo MIDI inválido.");
 const result=[value&127];while((value>>=7)>0)result.unshift((value&127)|128);return result;
}
const be32=(n:number)=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
const ascii=(s:string)=>Array.from(s,c=>c.charCodeAt(0));
const meta=(type:number,bytes:number[])=>[255,type,...vlq(bytes.length),...bytes];
function chunk(name:string,data:number[]){return [...ascii(name),...be32(data.length),...data];}
function track(name:string,events:Event[],end:number){
 const all:Event[]=[{tick:0,order:-2,bytes:meta(3,ascii(name))},...events,{tick:end,order:3,bytes:meta(47,[])}];
 all.sort((a,b)=>a.tick-b.tick||a.order-b.order);
 let last=0;const data:number[]=[];
 for(const e of all){data.push(...vlq(e.tick-last),...e.bytes);last=e.tick;}
 return chunk("MTrk",data);
}
function noteEvents(notes:Note[],channel:number):Event[]{
 const sorted=[...notes].sort((a,b)=>a.tick-b.tick),previous=new Map<number,Note>();
 for(const note of sorted){
  const old=previous.get(note.pitch);if(old&&old.end>note.tick)old.end=note.tick;
  previous.set(note.pitch,note);
 }
 return sorted.flatMap(n=>[{tick:n.tick,order:1,bytes:[0x90|channel,n.pitch,n.velocity]},{tick:n.end,order:0,bytes:[0x80|channel,n.pitch,0]}]);
}
/** Standard MIDI File format 1. Separate percussion, bass and melody channels.
 * General MIDI programs are approximate choices, not replicas of the synthesizer.
 */
export function exportMidi(input:Pattern):Uint8Array{
 const p=validatePattern(input),end=songBars(p)*16*STEP,tempo=Math.round(60_000_000/p.bpm);
 const drums:Note[]=[],bass:Note[]=[],melody:Note[]=[],layerNotes:Note[]=[],harmony:Note[]=[];
 const add=(dest:Note[],tick:number,duration:number,pitch:number,velocity:number)=>dest.push({tick,end:Math.min(end,tick+duration),pitch,velocity});
 for(let b=0;b<songBars(p);b++){const current=scoreBar(p,b);for(let s=0;s<16;s++){
  const tick=Math.round((b*16+s+(s%2?p.swing/100:0))*STEP);
  for(const d of DRUMS)if(current.drums[d][s]&&(p.drumLevels?.[d]??100)>0)add(drums,tick,Math.round(STEP*.4),drumNotes[d],Math.max(1,Math.round((d==="hat"?75:105)*(p.drumLevels?.[d]??100)/100)));
  const n=current.notes[s];if(current.bass&&n!==null)add(bass,tick,Math.round(STEP*bassGateSteps(current.notes,s,current.swing,current.bassStyle,current.humanize)),n,bassVelocity(s,current.bassStyle));
  const m=current.melody;if(m?.enabled&&m.volume>0)for(const pitch of m.steps[s]){add(melody,tick,Math.round(STEP*noteDurationSteps(m,s,pitch)),pitch,Math.max(1,Math.round(m.volume*(m.velocities?.[s+":"+pitch]??127)/100)));if(m.layer&&(m.layerVolume??35)>0)add(layerNotes,tick,Math.round(STEP*noteDurationSteps(m,s,pitch)),pitch,Math.max(1,Math.round(m.volume*(m.velocities?.[s+":"+pitch]??127)/100*(m.layerVolume??35)/100)));}
 }}
 if(p.harmony?.enabled)for(let b=0;b<songBars(p);b++)for(const n of harmonyEvents(p,b))add(harmony,(b*16+n.step)*STEP,Math.round(n.length*STEP),n.pitch,Math.max(1,Math.round(n.velocity*p.harmony.volume/100)));
 const conductor=track("ZK Music tempo",[{tick:0,order:0,bytes:meta(81,[(tempo>>16)&255,(tempo>>8)&255,tempo&255])},{tick:0,order:1,bytes:meta(88,[4,2,24,8])}],end);
 const parts=[conductor,track("Drums",noteEvents(drums,9),end)];
 if(p.bass)parts.push(track("Bass",[{tick:0,order:-1,bytes:[0xc0,38]},...noteEvents(bass,0)],end));
 if(p.melody?.enabled){const programs={piano:0,guitar:24,flute:73,harp:46,"guitar-electric":27,violin:40,saxophone:65,trumpet:56,custom:0};const program=p.melody.instrument?programs[p.melody.instrument]:p.melody.voice==="keys"?0:p.melody.voice==="pluck"?24:89;parts.push(track("Melody",[{tick:0,order:-1,bytes:[0xc1,program]},...noteEvents(melody.map(n=>({...n})),1)],end));if(p.melody.layer&&(p.melody.layerVolume??35)>0){const layer=layerNotes;parts.push(track("Melody layer",[{tick:0,order:-1,bytes:[0xc2,programs[p.melody.layer]]},...noteEvents(layer,2)],end));}}
 if(p.harmony?.enabled&&p.harmony.volume>0){const program=p.harmony.instrument==="piano"?0:p.harmony.instrument==="guitar"?25:89;parts.push(track("Harmony",[{tick:0,order:-1,bytes:[0xc3,program]},...noteEvents(harmony,3)],end));}
 return Uint8Array.from([...chunk("MThd",[0,1,0,parts.length,PPQ>>8,PPQ&255]),...parts.flat()]);
}
