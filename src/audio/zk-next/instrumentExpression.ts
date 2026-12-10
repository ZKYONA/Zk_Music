import type {InstrumentSample,RecordedInstrument} from "./sequencer";
const profiles:Record<RecordedInstrument,{attack:number;release:number;softHz:number;hardHz:number;curve:number}>={
 piano:{attack:.004,release:.42,softHz:1700,hardHz:18000,curve:1.3},
 guitar:{attack:.002,release:.28,softHz:2200,hardHz:18000,curve:1.15},
 flute:{attack:.026,release:.14,softHz:3000,hardHz:16000,curve:1.2},
 harp:{attack:.003,release:.55,softHz:1800,hardHz:18000,curve:1.25},
 "guitar-electric":{attack:.003,release:.32,softHz:1900,hardHz:18000,curve:1.15},
 violin:{attack:.045,release:.20,softHz:2200,hardHz:16000,curve:1.25},
 saxophone:{attack:.025,release:.16,softHz:1700,hardHz:16000,curve:1.3},
 trumpet:{attack:.018,release:.12,softHz:2000,hardHz:18000,curve:1.35},
 custom:{attack:.005,release:.30,softHz:18000,hardHz:18000,curve:1}
};
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
/** Model dynamics from one recorded velocity layer. Not actual recorded
 * articulations or multi-velocity sample sets. Full velocity retains raw spectrum. */
export function instrumentExpression(id:RecordedInstrument,velocity:number){
 const p=profiles[id];if(!p||!Number.isFinite(velocity))throw Error("Expresión instrumental inválida.");
 const v=clamp(velocity,0,1),soft=1-v,custom=id==="custom";
 return {gain:v**p.curve,attack:p.attack*(custom?1:1+soft*.8),release:p.release*(custom?1:.75+.25*v),cutoff:p.softHz*(p.hardHz/p.softHz)**v,blend:custom?0:soft};
}
/** A matched one-pole lowpass in parallel with the original signal. */
export function expressionFilter(cutoff:number,sampleRate:number){return 1-Math.exp(-2*Math.PI*Math.min(cutoff,sampleRate*.45)/sampleRate);}

/** Genuine recorded dynamics already contain natural level and spectral variation.
 * Do not apply the synthetic soft-note lowpass or a second strong velocity curve. */
export function sampleExpression(id:RecordedInstrument,velocity:number,sample?:InstrumentSample){const e=instrumentExpression(id,velocity);return sample?.nativeDynamics?{...e,gain:.8+.2*clamp(velocity,0,1),blend:0}:e;}

export interface ChordGesture{delaySeconds:number;velocityScale:number}
/** Bounded performance approximation using existing samples, not a physical
 * string/fret model. Zero humanization leaves the written score unchanged. */
export function chordGesture(id:RecordedInstrument,notes:readonly number[],midi:number,step:number,bar:number,stepSeconds:number,human:number):ChordGesture{
 const flat={delaySeconds:0,velocityScale:1};
 if(!Number.isFinite(human)||human<=0||!Number.isFinite(stepSeconds)||stepSeconds<=0||!Number.isInteger(step)||step<0||step>15||!Number.isSafeInteger(bar)||bar<0||notes.length<2||notes.length>4||!notes.includes(midi))return flat;
 const h=clamp(human,0,1),ordered=[...notes].sort((a,b)=>a-b),rank=ordered.indexOf(midi),last=ordered.length-1;
 if(id==="guitar"||id==="guitar-electric"||id==="harp"){
  // Upstrokes on offbeats, with a smaller spread than downstrokes.
  const up=id!=="harp"&&(step%4!==0||bar%2===1&&step%8===4),position=up?last-rank:rank;
  const spread=Math.min(stepSeconds*.32,id==="harp"?.045:id==="guitar-electric"?(up?.019:.027):(up?.024:.036))*h;
  return {delaySeconds:spread*position/last,velocityScale:1-h*(position/last)*(id==="harp"?.10:.16)};
 }
 if(id==="piano"){
  // Retain a simultaneous chord; bring out the top voice without boosting
  // an already strong MIDI velocity beyond its valid range.
  return {delaySeconds:0,velocityScale:1-h*(rank===last?0:rank===0?.045:.12)};
 }
 return flat;
}

interface SustainProfile{bloom:number;taper:number;motion:number;hz:number;cents:number}
const sustainProfiles:Partial<Record<RecordedInstrument,SustainProfile>>={
 flute:{bloom:.065,taper:.12,motion:.022,hz:5.1,cents:5},
 violin:{bloom:.11,taper:.075,motion:.025,hz:5.6,cents:8},
 saxophone:{bloom:.075,taper:.10,motion:.018,hz:4.8,cents:5},
 trumpet:{bloom:.04,taper:.14,motion:.012,hz:5.2,cents:3}
};
const smooth=(x:number)=>{const v=clamp(x,0,1);return v*v*(3-2*v);};
export interface SustainGesture{gain:number;sourceOffset:number}
const neutralSustain:SustainGesture={gain:1,sourceOffset:0};
/** Subtle within-note dynamics for long winds and bowed strings.
 * Pitch modulation is restricted to synthetic loop continuation, never the
 * original recorded attack/body or a custom sample. This is not a physical
 * breath model or a detector of vibrato already present in the recording. */
export function planSustainGesture(id:RecordedInstrument,gate:number,human:number,rate:number,loopAfter:number|null,phase:number,linked=false):(t:number)=>SustainGesture{
 const p=sustainProfiles[id];
 if(!p||!Number.isFinite(gate)||gate<.40||!Number.isFinite(human)||human<=0||!Number.isFinite(rate)||rate<=0||!Number.isFinite(phase))return ()=>neutralSustain;
 const h=clamp(human,0,1),amount=h*smooth((gate-.4)/.45),omega=2*Math.PI*p.hz;
 const loopStart=loopAfter!==null&&Number.isFinite(loopAfter)&&loopAfter>=0?Math.max(loopAfter,.24):Infinity;
 const depth=rate*48000*(2**(p.cents/1200)-1)/omega;
 return (t:number)=>{
  if(!Number.isFinite(t)||t<=0)return neutralSustain;
  const body=smooth((t-.065)/.18),position=clamp(t/gate,0,1),bloom=Math.sin(Math.PI*position);
  const taper=linked?0:smooth((position-.72)/.28);
  const gain=1+amount*body*(p.bloom*bloom-p.taper*taper+p.motion*Math.sin(omega*t+phase)*bloom);
  const elapsed=t-loopStart;
  const sourceOffset=elapsed>0?amount*depth*smooth(elapsed/.22)*Math.sin(omega*elapsed+phase):0;
  return {gain,sourceOffset};
 };
}
