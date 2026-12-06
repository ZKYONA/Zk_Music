import type {Pattern,Drum,MelodyVoice} from "./sequencer";
export type BeatGenre="trap"|"reggaeton"|"drill"|"lofi";
export const BEAT_GENRES:BeatGenre[]=["trap","reggaeton","drill","lofi"];
export const BEAT_MOODS=["auto","dark","romantic","energetic","relaxed","cinematic"] as const;
export type BeatMood=typeof BEAT_MOODS[number];
export const BEAT_MOOD_NAMES:Record<BeatMood,string>={auto:"Según género",dark:"Oscuro",romantic:"Romántico",energetic:"Enérgico",relaxed:"Relajado",cinematic:"Cinemático"};
export const BEAT_TEMPOS:Record<BeatGenre,number>={trap:140,reggaeton:94,drill:144,lofi:82};
const rhythms:Record<BeatGenre,{kick:number[];snare:number[];hat:number[];clap:number[];swing:number;voice:MelodyVoice}> = {
 trap:{kick:[0,6,8,14],snare:[4,12],hat:[0,2,4,6,8,10,12,14],clap:[12],swing:8,voice:"pluck"},
 reggaeton:{kick:[0,4,8,12],snare:[3,7,11,15],hat:[2,6,10,14],clap:[3,11],swing:4,voice:"keys"},
 drill:{kick:[0,5,10,14],snare:[6,12],hat:[0,3,6,8,11,14],clap:[12],swing:12,voice:"soft"},
 lofi:{kick:[0,7,8,10],snare:[4,12],hat:[2,6,10,14],clap:[],swing:28,voice:"keys"}
};
export function suggestBeat(genre:BeatGenre,root:number,seed:number,bpm=BEAT_TEMPOS[genre],mood:BeatMood="auto"):Pattern{
 if(!BEAT_MOODS.includes(mood)||!BEAT_GENRES.includes(genre)||!Number.isInteger(root)||root<0||root>11||!Number.isInteger(seed)||!Number.isFinite(bpm)||bpm<60||bpm>200)throw new Error("Parámetros de beat inválidos.");
 let state=seed>>>0;function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}
 const style=rhythms[genre],drums={} as Record<Drum,boolean[]>;
 for(const d of ["kick","snare","hat","clap"] as Drum[])drums[d]=Array.from({length:16},(_,i)=>style[d].includes(i));
 for(const i of [1,3,7,9,11,15])if(random()<.34)drums.hat[i]=true;
 for(const i of [2,9,13,15])if(random()<.18)drums.kick[i]=true;
 const major=mood==="energetic"||mood==="romantic"||(mood==="auto"&&genre==="lofi");
 const scale=major?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10];
 const progression=mood==="romantic"?[0,5,3,4]:mood==="energetic"?[0,4,5,3]:mood==="cinematic"?[0,5,2,6]:mood==="dark"?[0,6,5,4]:mood==="relaxed"?[0,3,5,4]:genre==="lofi"?[0,4,5,3]:[0,5,3,4];
 if(mood==="relaxed"){for(const i of [1,3,7,9,11,15])drums.hat[i]=false;for(const i of [2,9,13,15])drums.kick[i]=false;}
 if(mood==="energetic"){for(const i of [1,7,9,15])drums.hat[i]=true;drums.clap[12]=true;}
 if(mood==="cinematic"){drums.hat[1]=false;drums.hat[9]=false;drums.clap[15]=true;}
 const bass=Array.from({length:16},(_,i)=>i%4===0||drums.kick[i]?36+root+scale[progression[Math.floor(i/4)]]:null);
 const steps=Array.from({length:16},(_,i)=>{const degree=progression[Math.floor(i/4)],note=(d:number)=>48+root+scale[d%7]+12*Math.floor(d/7);
  if(i%4===0)return mood==="romantic"||mood==="cinematic"?[note(degree),note(degree+2),note(degree+4),note(degree+6)]:[note(degree),note(degree+2),note(degree+4)];
  if(random()<(mood==="relaxed"?.18:mood==="energetic"?.60:.38))return [note(degree+Math.floor(random()*3)*2+2)];
  return [];
 });
 return {bpm:Math.round(bpm),bars:4,swing:mood==="relaxed"?Math.max(24,style.swing):mood==="energetic"?Math.min(8,style.swing):style.swing,drums,notes:bass,bass:true,melody:{enabled:true,voice:style.voice,length:mood==="energetic"?1:mood==="relaxed"||mood==="cinematic"||genre==="lofi"?4:2,volume:55,steps}};
}
