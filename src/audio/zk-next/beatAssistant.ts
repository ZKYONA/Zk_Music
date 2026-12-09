import type {Pattern,Drum,MelodyVoice,RecordedInstrument,DrumKit,SongSection} from "./sequencer";
export const BEAT_GENRES=["trap","reggaeton","drill","lofi","boom-bap","rnb","afrobeat","dancehall","house","pop","reggaeton-classic","dembow","latin-trap","latin-guitar"] as const;
export type BeatGenre=typeof BEAT_GENRES[number];
export const BEAT_GENRE_NAMES:Record<BeatGenre,string>={trap:"Trap",reggaeton:"Reggaetón",drill:"Drill",lofi:"Lo-fi","boom-bap":"Boom bap",rnb:"R&B",afrobeat:"Afrobeat / Afrobeats",dancehall:"Dancehall",house:"House",pop:"Pop","reggaeton-classic":"Reggaetón clásico",dembow:"Dembow","latin-trap":"Trap latino","latin-guitar":"Fusión urbana con guitarra"};
export const BEAT_MOODS=["auto","dark","romantic","energetic","relaxed","cinematic"] as const;
export type BeatMood=typeof BEAT_MOODS[number];
export const BEAT_MOOD_NAMES:Record<BeatMood,string>={auto:"Según género",dark:"Oscuro",romantic:"Romántico",energetic:"Enérgico",relaxed:"Relajado",cinematic:"Cinemático"};
export const BEAT_TEMPOS:Record<BeatGenre,number>={trap:140,reggaeton:94,drill:144,lofi:82,"boom-bap":90,rnb:76,afrobeat:108,dancehall:100,house:124,pop:112,"reggaeton-classic":92,dembow:112,"latin-trap":142,"latin-guitar":102};
const instrumentPairs:Record<BeatGenre,[RecordedInstrument,RecordedInstrument]>={trap:["piano","harp"],reggaeton:["guitar","flute"],drill:["piano","flute"],lofi:["piano","guitar"],"boom-bap":["piano","guitar"],rnb:["piano","harp"],afrobeat:["guitar","flute"],dancehall:["guitar","piano"],house:["piano","harp"],pop:["guitar","piano"],"reggaeton-classic":["piano","guitar"],dembow:["trumpet","piano"],"latin-trap":["harp","guitar-electric"],"latin-guitar":["guitar","guitar-electric"]};
export function beatPalette(genre:BeatGenre,mood:BeatMood):{instrument:RecordedInstrument;layer:RecordedInstrument;drumKit:DrumKit;humanize:number}{
 const pairs:Partial<Record<BeatMood,[RecordedInstrument,RecordedInstrument]>>={romantic:["guitar","harp"],cinematic:["piano","harp"],relaxed:["guitar","flute"],dark:["piano","flute"]};
 const signature=["reggaeton-classic","dembow","latin-trap","latin-guitar"].includes(genre);
 const [instrument,layer]=signature?instrumentPairs[genre]:pairs[mood]??instrumentPairs[genre];
 return {instrument,layer,drumKit:["lofi","boom-bap","rnb","afrobeat","pop","latin-guitar"].includes(genre)||mood==="relaxed"?"acoustic":"808",humanize:mood==="relaxed"?60:genre==="dembow"||genre==="reggaeton-classic"?12:genre==="latin-guitar"?45:mood==="energetic"?20:35};
}
export function suggestedArrangement(genre:BeatGenre):SongSection[]{
 if(genre==="house")return [{role:"intro",bars:4},{role:"verse",bars:8},{role:"chorus",bars:8},{role:"bridge",bars:4},{role:"chorus",bars:4},{role:"outro",bars:4}];
 if(genre==="lofi"||genre==="rnb")return [{role:"intro",bars:4},{role:"verse",bars:8},{role:"chorus",bars:8},{role:"bridge",bars:4},{role:"outro",bars:4}];
 return [{role:"intro",bars:2},{role:"verse",bars:8},{role:"chorus",bars:8},{role:"bridge",bars:4},{role:"chorus",bars:8},{role:"outro",bars:2}];
}
const rhythms:Record<BeatGenre,{kick:number[];snare:number[];hat:number[];clap:number[];swing:number;voice:MelodyVoice}> = {
 trap:{kick:[0,6,8,14],snare:[4,12],hat:[0,2,4,6,8,10,12,14],clap:[12],swing:8,voice:"pluck"},
 reggaeton:{kick:[0,4,8,12],snare:[3,7,11,15],hat:[2,6,10,14],clap:[3,11],swing:4,voice:"keys"},
 drill:{kick:[0,5,10,14],snare:[6,12],hat:[0,3,6,8,11,14],clap:[12],swing:12,voice:"soft"},
 lofi:{kick:[0,7,8,10],snare:[4,12],hat:[2,6,10,14],clap:[],swing:28,voice:"keys"},
 "boom-bap":{kick:[0,3,8,10],snare:[4,12],hat:[0,2,4,6,8,10,12,14],clap:[],swing:24,voice:"keys"},
 rnb:{kick:[0,6,10],snare:[4,12],hat:[2,6,10,14],clap:[12],swing:16,voice:"soft"},
 afrobeat:{kick:[0,6,10,12],snare:[4,11],hat:[0,3,6,8,10,14],clap:[7,15],swing:10,voice:"pluck"},
 dancehall:{kick:[0,7,8,14],snare:[3,11],hat:[2,5,10,13],clap:[7,15],swing:9,voice:"pluck"},
 house:{kick:[0,4,8,12],snare:[4,12],hat:[2,6,10,14],clap:[4,12],swing:4,voice:"keys"},
 pop:{kick:[0,4,8,10],snare:[4,12],hat:[0,2,4,6,8,10,12,14],clap:[4,12],swing:5,voice:"keys"},
 "reggaeton-classic":{kick:[0,4,8,12],snare:[3,6,11,14],hat:[2,6,10,14],clap:[6,14],swing:2,voice:"pluck"},
 dembow:{kick:[0,3,4,8,11,12],snare:[3,7,11,15],hat:[0,2,4,6,8,10,12,14],clap:[7,15],swing:3,voice:"pluck"},
 "latin-trap":{kick:[0,3,7,10,14],snare:[8],hat:[0,2,4,6,8,10,12,14,15],clap:[8],swing:10,voice:"soft"},
 "latin-guitar":{kick:[0,6,10],snare:[4,12],hat:[2,7,10,15],clap:[],swing:16,voice:"pluck"}
};
export function suggestBeat(genre:BeatGenre,root:number,seed:number,bpm=BEAT_TEMPOS[genre],mood:BeatMood="auto"):Pattern{
 if(!BEAT_MOODS.includes(mood)||!BEAT_GENRES.includes(genre)||!Number.isInteger(root)||root<0||root>11||!Number.isInteger(seed)||!Number.isFinite(bpm)||bpm<60||bpm>200)throw new Error("Parámetros de beat inválidos.");
 let state=seed>>>0;function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}
 const style=rhythms[genre],drums={} as Record<Drum,boolean[]>;
 for(const d of ["kick","snare","hat","clap"] as Drum[])drums[d]=Array.from({length:16},(_,i)=>style[d].includes(i));
 for(const i of [1,3,7,9,11,15])if(random()<.34)drums.hat[i]=true;
 for(const i of [2,9,13,15])if(random()<.18&&genre!=="house")drums.kick[i]=true;
 const major=mood==="energetic"||mood==="romantic"||(mood==="auto"&&["lofi","afrobeat","house","pop"].includes(genre));
 const scale=major?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10];
 const progression=mood==="romantic"?[0,5,3,4]:mood==="energetic"?[0,4,5,3]:mood==="cinematic"?[0,5,2,6]:mood==="dark"?[0,6,5,4]:mood==="relaxed"?[0,3,5,4]:genre==="rnb"?[1,4,0,5]:["lofi","afrobeat","house","pop"].includes(genre)?[0,4,5,3]:[0,5,3,4];
 if(mood==="relaxed"){for(const i of [1,3,7,9,11,15])drums.hat[i]=false;for(const i of [2,9,13,15])drums.kick[i]=false;}
 if(mood==="energetic"){for(const i of [1,7,9,15])drums.hat[i]=true;drums.clap[12]=true;}
 if(mood==="cinematic"){drums.hat[1]=false;drums.hat[9]=false;drums.clap[15]=true;}
 const bass=Array.from({length:16},(_,i)=>(genre==="latin-guitar"?[0,6,8,14].includes(i):genre==="latin-trap"?drums.kick[i]:i%4===0||drums.kick[i])?36+root+scale[progression[Math.floor(i/4)]]:null);
 const steps=Array.from({length:16},(_,i)=>{const degree=progression[Math.floor(i/4)],note=(d:number)=>48+root+scale[d%7]+12*Math.floor(d/7);
  if(i%4===0)return mood==="romantic"||mood==="cinematic"||genre==="rnb"?[note(degree),note(degree+2),note(degree+4),note(degree+6)]:[note(degree),note(degree+2),note(degree+4)];
  if(random()<(mood==="relaxed"?.18:mood==="energetic"?.60:.38))return [note(degree+Math.floor(random()*3)*2+2)];
  return [];
 });
 return {bpm:Math.round(bpm),bars:4,drumGroove:mood==="relaxed"?"organic":["trap","latin-trap","drill"].includes(genre)?"urban":["reggaeton","reggaeton-classic","dembow","dancehall","house"].includes(genre)?"club":"organic",swing:mood==="relaxed"?Math.max(24,style.swing):mood==="energetic"?Math.min(8,style.swing):style.swing,drums,notes:bass,bass:true,bassMotion:["trap","latin-trap","drill"].includes(genre)&&mood!=="relaxed",bassStyle:["trap","latin-trap","drill"].includes(genre)?"808":["latin-guitar","pop","boom-bap","lofi"].includes(genre)?"pluck":"sub",melody:{enabled:true,voice:style.voice,length:mood==="energetic"?1:mood==="relaxed"||mood==="cinematic"||genre==="lofi"||genre==="rnb"?4:2,volume:55,steps}};
}
