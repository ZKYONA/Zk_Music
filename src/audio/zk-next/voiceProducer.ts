import {MAX_PRODUCTION_SECONDS} from "./productionLimits.ts";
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
export function vocalBarPatterns(notes:PitchRegion[],key:VocalKey,genre:BeatGenre,mood:BeatMood,bpm:number,duration:number,seed:number,arranged=false):Pattern[]{
 if(!Number.isFinite(duration)||duration<.25||duration>MAX_PRODUCTION_SECONDS||!Number.isInteger(bpm)||bpm<60||bpm>200||!Number.isInteger(key.root)||key.root<0||key.root>11||!["major","minor"].includes(key.scale))throw Error("Ajustes de producción inválidos (voz de hasta 3 minutos).");
 const palette=beatPalette(genre,mood),barSeconds=240/bpm,count=Math.ceil(duration/barSeconds);
 const scale=scales[key.scale],chords=scale.map((_,i)=>[0,2,4].map(j=>{const d=i+j;return key.root+scale[d%7]+12*Math.floor(d/7);}));
 let previous=0;
 return Array.from({length:count},(_,bar)=>{const h=weights(notes,bar*barSeconds,(bar+1)*barSeconds),total=h.reduce((a,b)=>a+b,0);
  const chosen=total?chords.reduce((best,notes,i)=>{const rank=(c:number[],j:number)=>c.reduce((n,p)=>n+h[pc(p)],0)+.06*h[pc(c[0])]+(j===previous?.03*total:0);return rank(notes,i)>rank(chords[best],best)?i:best;},previous):notes.length?previous:[0,5,3,4][bar%4];previous=chosen;
  const chord=chords[chosen].map(n=>48+n),p=suggestBeat(genre,key.root,seed+bar,bpm,mood);
  const steps=Array.from({length:16},(_,i)=>i%8===0?chord:i%8===4?[chord[1],chord[2]]:[]);
  p.bars=1;p.humanize=palette.humanize;p.drumKit=palette.drumKit;p.notes=p.notes.map(n=>n===null?null:36+pc(chord[0]));p.melody={...p.melody!,instrument:palette.instrument,layer:palette.layer,layerVolume:16,volume:45,steps,length:4};
  if(arranged&&!notes.length){const section=automaticSection(bar,count);if(section==="intro"||section==="outro"){p.drums.kick.fill(false);p.drums.snare.fill(false);p.drums.clap.fill(false);p.bass=false;p.melody.layer=undefined;p.melody.volume=section==="intro"?38:30;}else if(section==="verse"){p.drums.clap.fill(false);p.melody.layer=undefined;p.melody.volume=40;}else if(section==="bridge"){p.drums.kick.fill(false);p.drums.clap.fill(false);p.notes=p.notes.map((n,i)=>i%8===0?n:null);p.melody.steps=p.melody.steps.map((n,i)=>i%8===0?n:[]);p.melody.volume=36;p.melody.layerVolume=12;}else{p.melody.volume=52;p.melody.layerVolume=24;if(bar+1<count&&automaticSection(bar+1,count)!=="chorus")p.drums.hat[15]=true;}}
  return p;
 });
}

export type ProductionMode="voice"|"instrumental"|"existing";
export type VocalRole="lead"|"backing";
export function productionDuration(voices:{duration:number;offset:number}[],instrumentalDuration?:number):number{
 if(!Array.isArray(voices)||voices.length>3||voices.some(v=>!Number.isFinite(v.duration)||v.duration<.25||v.duration>MAX_PRODUCTION_SECONDS||!Number.isFinite(v.offset)||v.offset<0||v.offset>MAX_PRODUCTION_SECONDS-.25)||instrumentalDuration!==undefined&&(!Number.isFinite(instrumentalDuration)||instrumentalDuration<.25||instrumentalDuration>MAX_PRODUCTION_SECONDS))throw Error("Duración de producción inválida.");
 const duration=Math.max(instrumentalDuration??0,...voices.map(v=>v.duration+v.offset));if(duration<.25||duration>MAX_PRODUCTION_SECONDS+.000001)throw Error("La producción completa debe durar como máximo 180 segundos.");return duration;
}

export function automaticSection(bar:number,count:number):"intro"|"verse"|"chorus"|"bridge"|"outro"{
 if(count<4)return "chorus";
 if(count<24){if(bar===0)return "intro";if(bar===count-1)return "outro";return bar<Math.ceil(count*.48)?"verse":"chorus";}
 const edge=count>=48?4:2,body=count-2*edge;
 if(bar<edge)return "intro";if(bar>=count-edge)return "outro";
 const at=(bar-edge)/body;
 if(at<.26)return "verse";if(at<.48)return "chorus";if(at<.70)return "verse";if(at<.79)return "bridge";return "chorus";
}
