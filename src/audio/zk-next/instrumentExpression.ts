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
