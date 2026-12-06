import {draftLyrics,rhymeIdeas,type LyricMood,type LyricStyle} from "./lyrics.ts";
import type {BeatGenre,BeatMood} from "../audio/zk-next/beatAssistant";
export const LYRIC_GENRE:Record<BeatGenre,LyricStyle>={trap:"Trap",reggaeton:"Reggaetón",drill:"Drill",lofi:"Lo-fi","boom-bap":"Rap",rnb:"R&B",afrobeat:"Afrobeat",dancehall:"Dancehall",house:"House",pop:"Pop","reggaeton-classic":"Reggaetón clásico",dembow:"Dembow","latin-trap":"Trap latino","latin-guitar":"Fusión urbana con guitarra"};
export const LYRIC_EMOTION:Record<BeatMood,LyricMood>={auto:"Superación",dark:"Melancólico",romantic:"Romántico",energetic:"Fiesta",relaxed:"Reflexivo",cinematic:"Superación"};
export function lastLyricLine(text:string){return text.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith("[")).at(-1)??"";}
export function suggestWriting(text:string,genre:BeatGenre,mood:BeatMood,topic:string,seed:number){
 const line=lastLyricLine(text),last=line.match(/[\p{L}]+(?=[^\p{L}]*$)/u)?.[0]??"",rhymes=rhymeIdeas(last);
 const draft=draftLyrics(topic.trim()||last||"Mi historia",LYRIC_GENRE[genre],LYRIC_EMOTION[mood],seed);
 const used=new Set(text.split(/\r?\n/).map(x=>x.trim().toLowerCase()));
 const lines=[...new Set(draft.split(/\r?\n/).filter(x=>x.trim()&&!x.startsWith("[")&&!used.has(x.trim().toLowerCase())))];
 const normalized=(x:string)=>x.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const suffix=normalized(last).slice(-3);
 lines.sort((a,b)=>Number(!!suffix&&normalized(b).endsWith(suffix))-Number(!!suffix&&normalized(a).endsWith(suffix)));
 const words=line.match(/[\p{L}]+/gu)??[];
 const syllables=words.reduce((n,w)=>n+Math.max(1,(w.toLowerCase().match(/[aeiouáéíóúü]+/g)??[]).length),0);
 return {last,rhymes,lines:lines.slice(0,4),syllables};
}
