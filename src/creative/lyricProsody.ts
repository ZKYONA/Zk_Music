/** Approximate Spanish written prosody; pronunciation, dialect, sinalefa
 * and artistic delivery can change the result. No audio alignment. */
const vowels=/[aeiouáéíóúü]/;
const strong=/[aeoáéóíú]/;
const strip=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"");
export interface WordProsody{syllables:number;consonant:string;assonant:string;finalStress:"aguda"|"llana"|"esdrujula"}
export function wordProsody(input:string):WordProsody|null{
 const word=input.toLowerCase().normalize("NFC").replace(/[^a-zñáéíóúü]/g,"");
 if(!word||word.length>80)return null;
 // Silent u in que/qui/gue/gui, and h between vowels.
 const w=word.replace(/([qg])u(?=[eiéí])/g,"$1").replace(/h/g,"").replace(/y$/,"i");
 const groups:{start:number;end:number;stress:number}[]=[];
 for(let i=0;i<w.length;i++){
  const v=w[i];if(!vowels.test(v))continue;
  const last=groups.at(-1),accentWeak=/[íú]/.test(v),previous=last?w[last.end]:"";
  if(last&&last.end===i-1&&!accentWeak&&!/[íú]/.test(previous)&&!(strong.test(previous)&&strong.test(v))){
   last.end=i;if(strong.test(v)||!strong.test(w[last.stress]))last.stress=i;
  }else groups.push({start:i,end:i,stress:i});
 }
 if(!groups.length)return null;
 const explicit=groups.findIndex(g=>/[áéíóú]/.test(w.slice(g.start,g.end+1)));
 const stressed=explicit>=0?explicit:Math.max(0,groups.length-(/[aeiouáéíóúüns]$/.test(word)?2:1));
 const suffix=strip(w.slice(groups[stressed].stress));
 const consonant=suffix.replace(/c(?=[ei])/g,"s").replace(/z/g,"s").replace(/v/g,"b").replace(/ll/g,"y");
 const assonant=groups.slice(stressed).map(g=>strip(w[g.stress])).join("");
 const after=groups.length-1-stressed;
 return {syllables:groups.length,consonant,assonant,finalStress:after===0?"aguda":after===1?"llana":"esdrujula"};
}
export interface MeterLine{line:number;text:string;section:string;syllables:number;poeticSyllables:number;rhyme:string;assonance:string;syllablesPerBeat:number;dense:boolean}
export function analyzeLyricMeter(text:string,bpm:number,barsPerLine:1|2,delivery:"melodic"|"rap"):MeterLine[]{
 if(text.length>12000||!Number.isFinite(bpm)||bpm<60||bpm>200||![1,2].includes(barsPerLine)||!["melodic","rap"].includes(delivery))throw Error("Ajustes de métrica inválidos.");
 let section="Sin sección";
 const lines:MeterLine[]=[];
 for(const [i,raw] of text.split(/\r?\n/).entries()){
  const line=raw.trim();if(!line)continue;
  if(/^\[[^\]]+\]$/.test(line)){section=line.slice(1,-1);continue;}
  const words=line.match(/[a-zñáéíóúü]+/gi)??[],parsed=words.map(wordProsody).filter((p):p is WordProsody=>p!==null);
  if(!parsed.length)continue;
  const syllables=parsed.reduce((n,p)=>n+p.syllables,0),last=parsed.at(-1)!;
  const poeticSyllables=Math.max(1,syllables+(last.finalStress==="aguda"?1:last.finalStress==="esdrujula"?-1:0));
  const syllablesPerBeat=syllables/(barsPerLine*4);
  const dense=syllables*bpm/(barsPerLine*240)>(delivery==="rap"?6:4.5);
  lines.push({line:i+1,text:line,section,syllables,poeticSyllables,rhyme:last.consonant,assonance:last.assonant,syllablesPerBeat,dense});
 }
 return lines;
}
