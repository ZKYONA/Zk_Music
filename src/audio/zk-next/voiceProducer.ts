import type {PitchRegion} from "./vocalPitch";
import type {Pattern} from "./sequencer";
import {suggestBeat,beatPalette,type BeatGenre,type BeatMood} from "./beatAssistant.ts";
export type VocalKey={root:number;scale:"major"|"minor";coverage:number};
const scales={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10]};
const pc=(n:number)=>(Math.round(n)%12+12)%12;
function weights(notes:PitchRegion[],start=0,end=Infinity){const h=Array(12).fill(0) as number[];for(const n of notes){const overlap=Math.max(0,Math.min(end,n.end)-Math.max(start,n.start));if(Number.isFinite(n.midi)&&Number.isFinite(n.confidence)&&overlap>0)h[pc(n.midi)]+=overlap*n.confidence;}return h;}
export function inferVocalKey(notes:PitchRegion[]):VocalKey{
 const h=weights(notes),total=h.reduce((a,b)=>a+b,0);if(total<=0)throw Error("No se detectaron notas claras. Usa una voz aislada cantada.");
 let best:VocalKey={root:0,scale:"minor",coverage:0},score=-Infinity;
 for(const scale of ["minor","major"] as const)for(let root=0;root<12;root++){const coverage=scales[scale].reduce((n,i)=>n+h[(root+i)%12],0)/total;const value=coverage+.12*h[root]/total+.05*h[(root+7)%12]/total;if(value>score){score=value;best={root,scale,coverage};}}return best;
}
export function vocalBarPatterns(notes:PitchRegion[],key:VocalKey,genre:BeatGenre,mood:BeatMood,bpm:number,duration:number,seed:number):Pattern[]{
 if(!Number.isFinite(duration)||duration<.25||duration>60||!Number.isInteger(bpm)||bpm<60||bpm>200||!Number.isInteger(key.root)||key.root<0||key.root>11||!["major","minor"].includes(key.scale))throw Error("Ajustes de producción inválidos (voz de hasta 60 segundos).");
 const palette=beatPalette(genre,mood),barSeconds=240/bpm,count=Math.ceil(duration/barSeconds);
 const scale=scales[key.scale],chords=scale.map((_,i)=>[0,2,4].map(j=>{const d=i+j;return key.root+scale[d%7]+12*Math.floor(d/7);}));
 let previous=0;
 return Array.from({length:count},(_,bar)=>{const h=weights(notes,bar*barSeconds,(bar+1)*barSeconds),total=h.reduce((a,b)=>a+b,0);
  const chosen=total?chords.reduce((best,notes,i)=>{const rank=(c:number[],j:number)=>c.reduce((n,p)=>n+h[pc(p)],0)+.06*h[pc(c[0])]+(j===previous?.03*total:0);return rank(notes,i)>rank(chords[best],best)?i:best;},previous):previous;previous=chosen;
  const chord=chords[chosen].map(n=>48+n),p=suggestBeat(genre,key.root,seed+bar,bpm,mood);
  const steps=Array.from({length:16},(_,i)=>i%8===0?chord:i%8===4?[chord[1],chord[2]]:[]);
  p.bars=1;p.humanize=palette.humanize;p.drumKit=palette.drumKit;p.notes=p.notes.map(n=>n===null?null:36+pc(chord[0]));p.melody={...p.melody!,instrument:palette.instrument,layer:palette.layer,layerVolume:16,volume:45,steps,length:4};
  return p;
 });
}
