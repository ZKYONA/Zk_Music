export const BASS_STYLES=["808","sub","pluck"] as const;
export type BassStyle=typeof BASS_STYLES[number];
/** A bounded, monophonic gate. The old pattern format keeps its original gate.
 * Account for swing and reserve space for the renderer's humanized attacks. */
export function bassGateSteps(notes:(number|null)[],step:number,swing:number,style?:BassStyle,humanize=0):number{
 if(!style)return .92;
 const next=notes.findIndex((n,i)=>i>step&&n!==null),end=next<0?16:next;
 const position=(i:number)=>i+(i%2?swing/100:0);
 const spacing=position(end)-position(step);
 const cap=style==="808"?6:style==="sub"?3.5:1.25;
 const reserve=.08+.32*humanize/100;
 return Math.max(.15,Math.min(cap,spacing-reserve));
}
export function bassVelocity(step:number,style?:BassStyle):number{
 return !style?100:step%4===0?112:step%2===0?97:86;
}
/** Synthesized bass profiles, not recorded 808 samples or bass guitar. */
export function bassSample(style:BassStyle,phase:number,t:number,duration:number,velocity:number):number{
 const attack=style==="808"?.006:style==="sub"?.012:.003;
 const release=Math.min(duration*.4,style==="808"?.06:style==="sub"?.035:.025);
 const envelope=Math.max(0,Math.min(1,t/attack,(duration-t)/release));
 const decay=style==="808"?Math.exp(-t*1.1):style==="pluck"?Math.exp(-t*8):1;
 const harmonic=style==="808"?Math.tanh(1.65*Math.sin(phase)+.18*Math.sin(phase*2))/.95:style==="sub"?Math.sin(phase)+.08*Math.sin(phase*2):Math.sin(phase)+.35*Math.sin(phase*2)*Math.exp(-t*11)+.13*Math.sin(phase*3)*Math.exp(-t*18);
 return .25*harmonic*envelope*decay*velocity;
}

export interface BassGlide{fromHz:number;toHz:number;seconds:number}
const hz=(midi:number)=>440*2**((midi-69)/12);
/** A short portamento into a written note, never a new note or a changed gate.
 * Only link nearby attacks within the same bar. */
export function planBassGlide(notes:(number|null)[],step:number,swing:number,stepSeconds:number,gateSeconds:number):BassGlide|null{
 const target=notes[step];if(target==null||!Number.isFinite(stepSeconds)||stepSeconds<=0||!Number.isFinite(gateSeconds)||gateSeconds<.09)return null;
 let previous=step-1;while(previous>=0&&notes[previous]===null)previous--;
 if(previous<0)return null;
 const from=notes[previous];if(from==null)return null;
 const delta=Math.abs(target-from),position=(s:number)=>s+(s%2?swing/100:0);
 if(delta<1||delta>12||position(step)-position(previous)>2.5)return null;
 return {fromHz:hz(from),toHz:hz(target),seconds:Math.min(.085,gateSeconds*.32,stepSeconds*.7)};
}
/** Integrate a linear frequency ramp to keep oscillator phase continuous. */
export function bassGlidePhase(glide:BassGlide,t:number):number{
 const {fromHz,toHz,seconds}=glide,u=Math.min(t,seconds);
 return 2*Math.PI*(fromHz*u+(toHz-fromHz)*u*u/(2*seconds)+toHz*Math.max(0,t-seconds));
}
/** Grid-based kick clearance: bounded smooth attenuation around a kick.
 * This is not an audio-envelope sidechain compressor. */
export function kickClearance(t:number,kicks:readonly number[]):number{
 let gain=1;
 for(const at of kicks){
  const delta=t-at;
  if(delta<-.012||delta>.115)continue;
  const x=delta<0?(delta+.012)/.012:1-delta/.115;
  const smooth=x*x*(3-2*x);
  gain=Math.min(gain,1-.38*smooth);
 }
 return gain;
}
