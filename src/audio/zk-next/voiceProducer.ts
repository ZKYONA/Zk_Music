import {MAX_PRODUCTION_SECONDS} from "./productionLimits.ts";
import type {PitchRegion} from "./vocalPitch";
import type {Pattern} from "./sequencer";
import {suggestBeat,beatPalette,type BeatGenre,type BeatMood} from "./beatAssistant.ts";
export const COMPOSITION_STYLES=["classic","melodic","rhythmic"] as const;
export type CompositionStyle=typeof COMPOSITION_STYLES[number];
export const COMPOSITION_NAMES:Record<CompositionStyle,string>={classic:"Clásica",melodic:"Melódica",rhythmic:"Rítmica"};
export const COMPOSITION_COMPARE_SECONDS=30;
export const COMPOSITION_PROGRESSIONS:Record<CompositionStyle,number[]>={classic:[0,5,3,4],melodic:[0,3,5,4],rhythmic:[0,6,0,4]};
/** Distinct accompaniment voicings, independent of tempo and vocal alignment. */
export function varyAccompaniment(steps:number[][],chord:number[],style:CompositionStyle,bar:number):number[][]{
 const next=steps.map(s=>[...s]);if(style==="classic")return next;
 const [a,b,c]=chord;
 if(style==="melodic"){
  for(let i=1;i<16;i++)if(i%4===0&&next[i].length>1)next[i]=[next[i].at(-1)!];
  for(const [i,n] of [[2,b],[5,c],[10,b],[14,bar%2?a:c]])if(!next[i].length)next[i]=[n];
 }else{
  for(const i of [2,4,8,12,14])if(i!==8)next[i]=[];
  next[3]=[b,c];next[7]=[a];next[11]=[b,c];next[15]=bar%2?[c]:[];
 }
 return next;
}

export type VocalKey={root:number;scale:"major"|"minor";coverage:number};
const scales={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10]};
const pc=(n:number)=>(Math.round(n)%12+12)%12;
function weights(notes:PitchRegion[],start=0,end=Infinity){const h=Array(12).fill(0) as number[];for(const n of notes){const overlap=Math.max(0,Math.min(end,n.end)-Math.max(start,n.start));if(Number.isFinite(n.midi)&&Number.isFinite(n.confidence)&&overlap>0)h[pc(n.midi)]+=overlap*n.confidence;}return h;}
export function inferVocalKey(notes:PitchRegion[]):VocalKey{
 const h=weights(notes),total=h.reduce((a,b)=>a+b,0);if(total<=0)throw Error("No se detectaron notas claras. Usa una voz aislada cantada.");
 let best:VocalKey={root:0,scale:"minor",coverage:0},score=-Infinity;
 for(const scale of ["minor","major"] as const)for(let root=0;root<12;root++){const coverage=scales[scale].reduce((n,i)=>n+h[(root+i)%12],0)/total;const value=coverage+.12*h[root]/total+.05*h[(root+7)%12]/total;if(value>score){score=value;best={root,scale,coverage};}}return best;
}
export interface VocalHarmonyReport{supportedBars:number;fallbackBars:number;chordChanges:number;matchedPercent:number|null}
export interface VocalHarmonyPlan{degrees:number[];report:VocalHarmonyReport}
/** Plan the entire timeline using confident note-duration evidence and soft
 * chord-transition costs. No voice rewriting; no claim of semantic understanding. */
export function planVocalHarmony(notes:PitchRegion[],key:VocalKey,bpm:number,count:number,composition:CompositionStyle="classic"):VocalHarmonyPlan{
 if(!Number.isInteger(count)||count<1||count>151||!Number.isInteger(bpm)||bpm<60||bpm>200||!Number.isInteger(key.root)||key.root<0||key.root>11||!["major","minor"].includes(key.scale)||!COMPOSITION_STYLES.includes(composition))throw Error("Plan armónico inválido.");
 const barSeconds=240/bpm,scale=scales[key.scale],chords=scale.map((_,i)=>[0,2,4].map(j=>(key.root+scale[(i+j)%7])%12));
 const clean=notes.filter(n=>Number.isFinite(n.start)&&Number.isFinite(n.end)&&n.end-n.start>=.08&&Number.isFinite(n.midi)&&n.midi>=24&&n.midi<=96&&Number.isFinite(n.confidence)&&n.confidence>=.85&&n.confidence<=1);
 const evidence=Array.from({length:count},(_,bar)=>{const h=weights(clean,bar*barSeconds,(bar+1)*barSeconds),total=h.reduce((a,b)=>a+b,0);return {h,total,supported:total>=.12,preferred:COMPOSITION_PROGRESSIONS[composition][bar%4]};});
 const coverage=(bar:number,d:number)=>chords[d].reduce((n,p)=>n+evidence[bar].h[p],0);
 const emission=(bar:number,d:number)=>{const e=evidence[bar];return (e.supported?coverage(bar,d)/e.total:0)+(d===e.preferred?(e.supported?.025:.28):0);};
 const transition=(a:number,b:number)=>a===b?.018:.018*chords[a].filter(n=>chords[b].includes(n)).length;
 const scores:number[][]=[],parents:number[][]=[];
 for(let bar=0;bar<count;bar++){scores[bar]=[];parents[bar]=[];
  for(let d=0;d<7;d++){let best=0,parent=-1;if(bar){best=-Infinity;for(let a=0;a<7;a++){const score=scores[bar-1][a]+transition(a,d);if(score>best){best=score;parent=a;}}}
   scores[bar][d]=best+emission(bar,d);parents[bar][d]=parent;
  }
 }
 let last=scores[count-1].reduce((best,v,i,a)=>v>a[best]?i:best,0);const degrees:number[]=[];
 for(let bar=count-1;bar>=0;bar--){degrees.unshift(last);last=parents[bar][last];}
 // Avoid trading away more than 1 percentage point of supported-note overlap
 // for smoothness. If needed, choose best local matches, using preference for ties.
 const total=evidence.reduce((n,e)=>n+(e.supported?e.total:0),0);
 const matched=(path:number[])=>path.reduce((n,d,i)=>n+(evidence[i].supported?coverage(i,d):0),0);
 const bestLocal=evidence.map((e,i)=>e.supported?Array.from({length:7},(_,d)=>d).reduce((a,b)=>coverage(i,b)>coverage(i,a)+1e-9?b:Math.abs(coverage(i,b)-coverage(i,a))<=1e-9&&b===e.preferred?b:a,e.preferred):e.preferred);
 const accepted=total>0&&matched(bestLocal)-matched(degrees)>total*.01?bestLocal:degrees;
 const supportedBars=evidence.filter(e=>e.supported).length;
 return {degrees:accepted,report:{supportedBars,fallbackBars:count-supportedBars,chordChanges:accepted.slice(1).filter((d,i)=>d!==accepted[i]).length,matchedPercent:total?Math.round(100*matched(accepted)/total):null}};
}
export function vocalBarPatterns(notes:PitchRegion[],key:VocalKey,genre:BeatGenre,mood:BeatMood,bpm:number,duration:number,seed:number,arranged=false,composition:CompositionStyle="classic",plannedDegrees?:number[]):Pattern[]{
 if(!COMPOSITION_STYLES.includes(composition)||!Number.isFinite(duration)||duration<.25||duration>MAX_PRODUCTION_SECONDS||!Number.isInteger(bpm)||bpm<60||bpm>200||!Number.isInteger(key.root)||key.root<0||key.root>11||!["major","minor"].includes(key.scale))throw Error("Ajustes de producción inválidos (voz de hasta 3 minutos).");
 const palette=beatPalette(genre,mood),barSeconds=240/bpm,count=Math.ceil(duration/barSeconds);
 if(plannedDegrees!==undefined&&(!Array.isArray(plannedDegrees)||plannedDegrees.length!==count||plannedDegrees.some(d=>!Number.isInteger(d)||d<0||d>6)))throw Error("Progresión planificada inválida.");
 const scale=scales[key.scale],chords=scale.map((_,i)=>[0,2,4].map(j=>{const d=i+j;return key.root+scale[d%7]+12*Math.floor(d/7);}));
 let previous=0,previousVoicing:number[]|undefined;
 return Array.from({length:count},(_,bar)=>{const h=weights(notes,bar*barSeconds,(bar+1)*barSeconds),total=h.reduce((a,b)=>a+b,0);
  const preferred=COMPOSITION_PROGRESSIONS[composition][bar%4];
  const chosen=plannedDegrees?.[bar]??(total?chords.reduce((best,notes,i)=>{const rank=(c:number[],j:number)=>c.reduce((n,p)=>n+h[pc(p)],0)+.06*h[pc(c[0])]+(j===previous?.03*total:0)+(composition!=="classic"&&j===preferred?.025*total:0);return rank(notes,i)>rank(chords[best],best)?i:best;},previous):notes.length?previous:preferred);previous=chosen;
  const chord=chords[chosen].map(n=>48+n),p=suggestBeat(genre,key.root,seed+bar,bpm,mood);
  const voicing=voiceChord(chord,previousVoicing);previousVoicing=voicing;
  const steps=varyAccompaniment(accompanimentSteps(voicing,genre,mood,bar),voicing,composition,bar);
  p.bars=1;p.humanize=palette.humanize;p.drumKit=palette.drumKit;p.notes=p.notes.map(n=>n===null?null:36+pc(chord[0]));p.melody={...p.melody!,instrument:palette.instrument,layer:palette.layer,layerVolume:16,volume:45,steps,length:4,legato:composition!=="rhythmic"};
  if(composition==="melodic"){p.melody.length=2;p.humanize=Math.min(70,palette.humanize+8);}
  if(composition==="rhythmic"){p.melody.length=1;p.drums.hat[7]=true;p.drums.hat[15]=true;p.humanize=Math.max(10,palette.humanize-8);}
  if(arranged&&!notes.length){const section=automaticSection(bar,count);if(section==="intro"||section==="outro"){p.drums.kick.fill(false);p.drums.snare.fill(false);p.drums.clap.fill(false);p.bass=false;p.melody.layer=undefined;p.melody.volume=section==="intro"?38:30;}else if(section==="verse"){p.drums.clap.fill(false);p.melody.layer=undefined;p.melody.volume=40;}else if(section==="bridge"){p.drums.kick.fill(false);p.drums.clap.fill(false);p.notes=p.notes.map((n,i)=>i%8===0?n:null);p.melody.steps=p.melody.steps.map((n,i)=>i%8===0?n:[]);p.melody.volume=36;p.melody.layerVolume=12;}else{p.melody.volume=52;p.melody.layerVolume=24;if(bar+1<count&&automaticSection(bar+1,count)!=="chorus")p.drums.hat[15]=true;}}
  // Occasional octave pickup on an existing late 808 attack: preserve the
  // pitch class and primary rhythm rather than introducing new harmony.
  if(p.bass&&p.bassMotion&&bar%4===3&&(!arranged||notes.length||automaticSection(bar,count)==="chorus")){
   const active=p.notes.flatMap((n,i)=>n===null?[]:[i]),last=active.at(-1),prior=active.at(-2);
   if(last!==undefined&&prior!==undefined&&last>=12&&last-prior<=2&&p.notes[last]===p.notes[prior])p.notes[last]=p.notes[last]!+12;
  }
  // Assign meaningful velocities to actual generated notes, after section pruning.
  // Strong beats and top notes carry the phrase; secondary attacks are softer.
  const velocities:Record<string,number>={},durations:Record<string,number>={};
  for(let s=0;s<16;s++){const row=p.melody.steps[s],top=Math.max(...row);for(const n of row){const accent=s%8===0?110:s%4===0?94:77,variation=((Math.imul(seed+bar*31+s*11+n,1664525)>>>18)%13)-6;
   const strength=accent+(n===top?5:-7)+variation+(mood==="energetic"?6:mood==="relaxed"?-8:0);
   velocities[s+":"+n]=Math.max(45,Math.min(127,strength));
   const short=composition==="rhythmic"||genre==="dembow",nextAttack=p.melody.steps.findIndex((notes,i)=>i>s&&notes.length>0),space=nextAttack<0?16-s:nextAttack-s;
   durations[s+":"+n]=Math.max(.25,Math.min(space*.95,p.melody.length*(short?.65:.93)));
  }}
  p.melody.velocities=velocities;p.melody.durations=durations;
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

/** Choose a compact inversion that minimizes voice movement between neighboring chords.
 * Preserve chord pitch classes; bass is still determined from the root. */
export function voiceChord(chord:number[],previous?:number[]):number[]{
 if(chord.length!==3||chord.some(n=>!Number.isInteger(n)||n<48||n>83))throw Error("Acorde inválido.");
 const choices:number[][]=[];
 for(let inversion=0;inversion<3;inversion++){
  const inverted=[...chord.slice(inversion),...chord.slice(0,inversion).map(n=>n+12)];
  for(const octave of [-12,0,12]){const notes=inverted.map(n=>n+octave);if(notes.every(n=>n>=48&&n<=79))choices.push(notes);}
 }
 if(!choices.length)return [...chord];
 const cost=(notes:number[])=>previous&&previous.length===3?notes.reduce((n,p,i)=>n+Math.abs(p-previous[i]),0)+.08*Math.abs(notes[1]-62):Math.abs(notes[1]-62)+.05*(notes[2]-notes[0]);
 return choices.reduce((best,n)=>cost(n)<cost(best)?n:best,choices[0]);
}
export function accompanimentSteps(chord:number[],genre:BeatGenre,mood:BeatMood,bar:number):number[][]{
 const [a,b,c]=chord,steps=Array.from({length:16},()=>[] as number[]);
 const full=(i:number)=>{steps[i]=[a,b,c];},single=(i:number,n:number)=>{steps[i]=[n];},pair=(i:number)=>{steps[i]=[b,c];};
 // Distinct rhythmic voicings, all notes from the selected chord.
 if(mood==="relaxed"||mood==="cinematic"){full(0);pair(8);if(bar%4===3)single(14,c);}
 else if(genre==="latin-guitar"){single(0,a);single(3,b);single(5,c);single(8,a);pair(11);single(14,b);}
 else if(genre==="dembow"){full(0);pair(3);single(7,c);full(8);pair(11);single(15,c);}
 else if(genre==="reggaeton-classic"){full(0);pair(3);pair(6);full(8);pair(11);pair(14);}
 else if(genre==="latin-trap"){full(0);single(6,c);pair(10);if(bar%4===3)single(15,b);}
 else if(genre==="trap"||genre==="drill"){full(0);single(4,c);pair(8);single(12,b);if(bar%4===3)single(15,c);}
 else if(genre==="reggaeton"||genre==="dancehall"||genre==="afrobeat"){full(0);pair(6);full(8);pair(12);if(bar%4===3)single(15,c);}
 else if(genre==="house"){full(0);pair(4);full(8);pair(12);}
 else if(genre==="rnb"||genre==="lofi"){full(0);single(5,c);pair(8);single(13,b);}
 else{full(0);pair(4);full(8);pair(12);if(bar%4===3)single(15,c);}
 return steps;
}
