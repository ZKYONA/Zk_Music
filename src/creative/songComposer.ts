import {wordProsody} from "./lyricProsody.ts";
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
 const target=wordProsody(last),words=line.match(/[\p{L}]+/gu)??[];
 const syllables=words.reduce((n,w)=>n+(wordProsody(w)?.syllables??0),0);
 const rank=(candidate:string)=>{
  const terms=candidate.match(/[\p{L}]+/gu)??[],end=wordProsody(terms.at(-1)??"");
  const count=terms.reduce((n,w)=>n+(wordProsody(w)?.syllables??0),0);
  const rhyme=target&&end?(target.consonant===end.consonant?4:target.assonant===end.assonant?2:0):0;
  return rhyme-(syllables?Math.min(2,Math.abs(count-syllables)*.2):0);
 };
 lines.sort((a,b)=>rank(b)-rank(a));
 return {last,rhymes,lines:lines.slice(0,4),syllables};
}
