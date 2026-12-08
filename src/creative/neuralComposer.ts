import {validatePattern,type Pattern,type MelodyBar} from "../audio/zk-next/sequencer.ts";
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
 const {arrangement:_,melodyBars:__,...pattern}=base;
 return validatePattern({...pattern,bars:4,notes:base.notes.map(n=>n===null?null:36+root),melody:{...base.melody,enabled:true,...bars[0]},melodyBars:{"1":bars[1],"2":bars[2],"3":bars[3]}});
}
