export const GRID_MODES=["seconds","beat","half","quarter","bar","free"] as const;
export type GridMode=typeof GRID_MODES[number];
export function validTempo(bpm:unknown):bpm is number{return typeof bpm==="number"&&Number.isInteger(bpm)&&bpm>=60&&bpm<=200;}
export function gridSeconds(mode:GridMode,bpm:number):number{
 if(!validTempo(bpm)||!GRID_MODES.includes(mode))throw new Error("Cuadrícula inválida.");
 const beat=60/bpm;return mode==="seconds"?.1:mode==="free"?.01:mode==="bar"?4*beat:mode==="half"?beat/2:mode==="quarter"?beat/4:beat;
}
export function snapOffset(seconds:number,mode:GridMode,bpm:number,max:number):number{
 if(!Number.isFinite(seconds)||!Number.isFinite(max)||max<0)throw new Error("Posición inválida.");
 const step=gridSeconds(mode,bpm);return Math.max(0,Math.min(max,Math.round(seconds/step)*step));
}
export function musicalPosition(seconds:number,bpm:number):string{
 if(!Number.isFinite(seconds)||seconds<0||!validTempo(bpm))throw new Error("Posición musical inválida.");
 const ticks=Math.floor(seconds*bpm/60*4+1e-8),bar=Math.floor(ticks/16)+1,beat=Math.floor(ticks%16/4)+1,sixteenth=ticks%4+1;
 return bar+"."+beat+"."+sixteenth;
}
export function timelineTicks(span:number,bpm:number):{seconds:number;label:string}[]{
 if(!Number.isFinite(span)||span<=0||!validTempo(bpm))throw new Error("Regla inválida.");
 const bar=240/bpm,count=Math.floor(span/bar+1e-8),stride=Math.max(1,Math.ceil((count+1)/8)),ticks=[];
 for(let i=0;i<=count;i+=stride)ticks.push({seconds:i*bar,label:String(i+1)});
 return ticks;
}
