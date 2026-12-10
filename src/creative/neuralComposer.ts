import {harmonize} from "../audio/zk-next/harmonyEngine.ts";
import {validatePattern,type Pattern,type MelodyBar,type SongSection} from "../audio/zk-next/sequencer.ts";
export interface ScoreEvent{step:number;degree:number;length:number;velocity:number}
export interface NeuralScore{scale:"major"|"minor";bars:ScoreEvent[][]}
/** Validate untrusted model output a second time before mapping degrees to MIDI. */
export function validateNeuralScore(value:unknown):NeuralScore{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Partitura inválida.");
 const s=value as NeuralScore;
 if(Object.keys(s).length!==2||!["major","minor"].includes(s.scale)||!Array.isArray(s.bars)||s.bars.length!==4)throw Error("Partitura inválida.");
 const bars=s.bars.map(bar=>{
  if(!Array.isArray(bar)||bar.length<2||bar.length>12)throw Error("Compás inválido.");
  const seen=new Set<string>(),counts=Array<number>(16).fill(0);
  return bar.map(n=>{
   if(!n||typeof n!=="object"||Array.isArray(n)||Object.keys(n).length!==4||!Number.isInteger(n.step)||n.step<0||n.step>15||!Number.isInteger(n.degree)||n.degree<0||n.degree>13||!Number.isInteger(n.length)||n.length<1||n.length>8||n.step+n.length>16||!Number.isInteger(n.velocity)||n.velocity<45||n.velocity>120||seen.has(n.step+":"+n.degree)||++counts[n.step]>4)throw Error("Nota inválida.");
   seen.add(n.step+":"+n.degree);return {step:n.step,degree:n.degree,length:n.length,velocity:n.velocity};
  });
 });
 if(new Set(bars.map(b=>JSON.stringify(b.map(n=>[n.step,n.degree,n.length]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])))).size<2)throw Error("La frase necesita al menos una variación.");
 return {scale:s.scale,bars};
}
export function scorePattern(base:Pattern,root:number,value:unknown):Pattern{
 if(!base.melody||!Number.isInteger(root)||root<0||root>11)throw Error("Configuración musical inválida.");
 const score=validateNeuralScore(value),scale=score.scale==="major"?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10];
 const bars=score.bars.map((bar):MelodyBar=>{
  const steps:number[][]=Array.from({length:16},()=>[]),velocities:Record<string,number>={},durations:Record<string,number>={};
  for(const n of bar){const midi=48+root+scale[n.degree%7]+12*Math.floor(n.degree/7);steps[n.step].push(midi);velocities[n.step+":"+midi]=n.velocity;
   // Nominal duration, bounded by the next same-pitch onset and swing.
   const next=bar.filter(x=>x.degree===n.degree&&x.step>n.step).reduce((min,x)=>Math.min(min,x.step),16),swing=(i:number)=>i+(i%2?base.swing/100:0);
   durations[n.step+":"+midi]=Math.max(.25,Math.min(n.length,swing(next)-swing(n.step)-.05));
  }
  return {steps:steps.map(s=>s.sort((a,b)=>a-b)),velocities,durations};
 });
 const {arrangement:_,melodyBars:__,bassBars:___,harmony:____,...pattern}=base;
 return validatePattern({...pattern,bars:4,notes:base.notes.map(n=>n===null?null:36+root),melody:{...base.melody,enabled:true,...bars[0]},melodyBars:{"1":bars[1],"2":bars[2],"3":bars[3]}});
}

function motifSignature(score:NeuralScore){return JSON.stringify(score.bars.map(bar=>bar.map(n=>[n.step,n.degree,n.length]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])));}
export interface NeuralSong{chorus:NeuralScore;verseRoots:number[];chorusRoots:number[]}
export function validateNeuralSong(verse:NeuralScore,value:unknown):NeuralSong{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Arreglo IA inválido.");
 const song=value as NeuralSong;
 if(Object.keys(song).length!==3)throw Error("Arreglo IA inválido.");
 const chorus=validateNeuralScore(song.chorus);
 if(chorus.scale!==verse.scale||motifSignature(chorus)===motifSignature(verse))throw Error("El coro necesita una frase distinta en la misma escala.");
 const roots=(a:number[])=>{if(!Array.isArray(a)||a.length!==4||a.some(n=>!Number.isInteger(n)||n<0||n>6))throw Error("Progresión inválida.");return [...a];};
 const verseRoots=roots(song.verseRoots),chorusRoots=roots(song.chorusRoots);
 if(new Set([...verseRoots,...chorusRoots]).size<2)throw Error("La progresión requiere movimiento armónico.");
 return {chorus,verseRoots,chorusRoots};
}

export const NEURAL_SONG_SECTIONS:readonly SongSection[]=[{role:"intro",bars:2},{role:"verse",bars:4},{role:"chorus",bars:4},{role:"bridge",bars:2},{role:"chorus",bars:2},{role:"outro",bars:2}];
export function songScorePattern(base:Pattern,root:number,verseValue:unknown,songValue:unknown):Pattern{
 const verse=validateNeuralScore(verseValue),song=validateNeuralSong(verse,songValue);
 const vp=scorePattern(base,root,verse),cp=scorePattern(base,root,song.chorus);
 const bar=(p:Pattern,i:number):MelodyBar=>i===0?{steps:p.melody!.steps,velocities:p.melody!.velocities,durations:p.melody!.durations}:p.melodyBars![String(i)];
 const v=Array.from({length:4},(_,i)=>bar(vp,i)),c=Array.from({length:4},(_,i)=>bar(cp,i));
 const scale=verse.scale==="major"?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10],tonic=48+root;
 const sparse=(n:number,velocity:number):MelodyBar=>({steps:Array.from({length:16},(_,i)=>i===0?[n]:i===8?[n]:[]),velocities:{["0:"+n]:velocity,["8:"+n]:velocity-8},durations:{["0:"+n]:6,["8:"+n]:6}});
 // Original verse and chorus notes are preserved; the local engine supplies a short bridge and tonic resolution.
 const bars=[v[0],v[1],...v,...c,sparse(tonic+7,72),sparse(tonic,68),c[0],c[1],c[2],sparse(tonic,65)];
 const degrees=[song.verseRoots[0],song.verseRoots[1],...song.verseRoots,...song.chorusRoots,4,0,song.chorusRoots[0],song.chorusRoots[1],song.chorusRoots[2],0];
 const bass=degrees.map(d=>base.notes.map(n=>n===null?null:36+((root+scale[d])%12)));
 return validatePattern({...vp,harmony:{enabled:true,instrument:"soft",volume:24,bars:harmonize(root,verse.scale,degrees,bars)},bars:16,arrangement:NEURAL_SONG_SECTIONS.map(s=>({...s})),notes:bass[0],bassBars:Object.fromEntries(bass.slice(1).map((b,i)=>[String(i+1),b])),melody:{...vp.melody!,...bars[0]},melodyBars:Object.fromEntries(bars.slice(1).map((b,i)=>[String(i+1),b]))});
}
