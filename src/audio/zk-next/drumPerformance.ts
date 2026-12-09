import type {Drum} from "./sequencer";
export const DRUM_GROOVES=["urban","club","organic","straight"] as const;
export type DrumGroove=typeof DRUM_GROOVES[number];
export interface DrumGesture{offsetSteps:number;gain:number}
/** Preserve existing score attacks. Add a bounded, quiet hat subdivision
 * on occasional phrase endings; no extra kick, snare or clap events. */
export function drumGestures(groove:DrumGroove|undefined,kind:Drum,step:number,bar:number,human:number,nextHat:boolean):DrumGesture[]{
 if(!groove||groove==="straight"||!Number.isFinite(human)||human<=0)return [{offsetSteps:0,gain:1}];
 const h=Math.min(1,human),strong=step%4===0,off=step%2===1;
 let accent=1;
 if(kind==="hat")accent=strong?1:off?.68:.87;
 else if(kind==="kick")accent=strong?1:.9;
 else if(kind==="clap")accent=.91;
 else if(kind==="snare")accent=step%4===0?1:.93;
 if(groove==="organic"&&kind==="hat"&&!strong)accent*=.92;
 const first={offsetSteps:0,gain:1-(1-accent)*h};
 if(kind!=="hat"||nextHat||groove!=="urban"||h<.25||step!==14||bar%4!==3)return [first];
 return [first,{offsetSteps:.5,gain:.36*h}];
}
