import type {PcmTake} from "./pcm";
export const DRUMS=["kick","snare","hat","clap"] as const;
export type Drum=typeof DRUMS[number];
export type MelodyVoice="keys"|"pluck"|"soft";
export interface Melody {enabled:boolean;voice:MelodyVoice;length:1|2|4;volume:number;steps:number[][]}
export const DEFAULT_MELODY:Melody={enabled:false,voice:"keys",length:2,volume:65,steps:Array.from({length:16},()=>[])};
export interface Pattern {bpm:number;bars:number;swing:number;drums:Record<Drum,boolean[]>;notes:(number|null)[];bass:boolean;melody?:Melody}
export const DEFAULT_PATTERN:Pattern={bpm:140,bars:4,swing:0,drums:{kick:[true,false,false,false,false,false,true,false,true,false,false,false,false,false,true,false],snare:[false,false,false,false,true,false,false,false,false,false,false,false,true,false,false,false],hat:Array.from({length:16},(_,i)=>i%2===0),clap:Array(16).fill(false)},notes:[36,null,null,null,36,null,null,39,41,null,null,null,39,null,34,null],bass:false};
export function renderPattern(p:Pattern):PcmTake{
 if(!Number.isFinite(p.bpm)||p.bpm<60||p.bpm>200||![1,2,4,8,16].includes(p.bars)||!Number.isFinite(p.swing)||p.swing<0||p.swing>50||!DRUMS.every(d=>Array.isArray(p.drums[d])&&p.drums[d].length===16&&p.drums[d].every(v=>typeof v==="boolean"))||p.notes.length!==16||p.notes.some(n=>n!==null&&(!Number.isInteger(n)||n<24||n>84)))throw new Error("Patrón inválido.");
 const melody=p.melody;
 if(melody&&(!["keys","pluck","soft"].includes(melody.voice)||![1,2,4].includes(melody.length)||typeof melody.enabled!=="boolean"||!Number.isFinite(melody.volume)||melody.volume<0||melody.volume>100||!Array.isArray(melody.steps)||melody.steps.length!==16||!melody.steps.every(row=>Array.isArray(row)&&row.length<=4&&new Set(row).size===row.length&&row.every(n=>Number.isInteger(n)&&n>=48&&n<=83))))throw new Error("Melodía inválida.");
 const sampleRate=48000,step=60/p.bpm/4,length=Math.round(step*16*p.bars*sampleRate);
 const left=new Float32Array(length),right=new Float32Array(length);
 let seed=23123;
 function noise(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;}
 function hit(kind:Drum,at:number){
  const seconds=kind==="kick"?.38:kind==="snare"?.23:kind==="hat"?.075:.20;
  let phase=0,last=0;
  for(let i=0;i<Math.round(seconds*sampleRate);i++){
   const t=i/sampleRate,n=noise(),high=n-last;last=n;
   let x=0;
   if(kind==="kick"){phase+=2*Math.PI*(48+110*Math.exp(-t*42))/sampleRate;x=.78*Math.sin(phase)*Math.exp(-t*13)+.045*n*Math.exp(-t*140);}
   else if(kind==="snare"){x=(.25*high+.19*Math.sin(2*Math.PI*180*t))*Math.exp(-t*22);}
   else if(kind==="hat"){x=.13*high*Math.exp(-t*65);}
   else{x=.19*high*(Math.exp(-t*42)+(t>.012?Math.exp(-(t-.012)*60):0)+(t>.024?Math.exp(-(t-.024)*55):0));}
   const index=(at+i)%length,fade=Math.min(1,i/32);
   left[index]+=x*fade*(kind==="hat"?.75:1);right[index]+=x*fade*(kind==="hat"?1:.95);
  }
 }
 function bass(at:number,midi:number){
   const f=440*2**((midi-69)/12),n=Math.round(step*.92*sampleRate);
   for(let i=0;i<n;i++){const t=i/sampleRate,env=Math.min(1,i/96,(n-1-i)/384),phase=2*Math.PI*f*t;
    const x=.25*(Math.sin(phase)+.15*Math.sin(phase*2))*Math.max(0,env);const index=(at+i)%length;left[index]+=x;right[index]+=x;}
 }
 function note(at:number,midi:number,voice:MelodyVoice,gate:number,volume:number){
   const f=440*2**((midi-69)/12),n=Math.round((gate+.06)*sampleRate),gain=.17*volume/100;
   const pan=Math.max(-.22,Math.min(.22,(midi-65)*.012));
   const angle=2*Math.PI*f/sampleRate;
   for(let i=0;i<n;i++){
     const t=i/sampleRate,attack=Math.min(1,t/(voice==="soft"?.025:.004)),release=Math.max(0,Math.min(1,(gate+.06-t)/.06));
     const phase=angle*i;
     let x=0;
     if(voice==="keys")x=Math.sin(phase)*Math.exp(-t*1.8)+.31*Math.sin(phase*2)*Math.exp(-t*5)+.14*Math.sin(phase*3)*Math.exp(-t*8)+.06*Math.sin(phase*4)*Math.exp(-t*11);
     else if(voice==="pluck")x=(Math.sin(phase)+.32*Math.sin(phase*2)+.18*Math.sin(phase*3))*Math.exp(-t*7);
     else x=(Math.sin(phase)+.16*Math.sin(phase*2))*Math.exp(-t*.4);
     x*=gain*attack*release;
     const index=(at+i)%length;left[index]+=x*(1-Math.max(0,pan));right[index]+=x*(1+Math.min(0,pan));
   }
 }
 for(let bar=0;bar<p.bars;bar++)for(let s=0;s<16;s++){
   const at=Math.round((bar*16+s+(s%2?p.swing/100:0))*step*sampleRate);
   for(const d of DRUMS)if(p.drums[d][s])hit(d,at);
   const bassNote=p.notes[s];if(p.bass&&bassNote!==null)bass(at,bassNote);
   if(melody?.enabled&&melody.volume>0)for(const midi of melody.steps[s])note(at,midi,melody.voice,step*melody.length*.9,melody.volume);
 }
 let peak=0;for(const c of [left,right])for(const x of c)peak=Math.max(peak,Math.abs(x));
 const gain=peak>.88?.88/peak:1;
 if(gain<1)for(const c of [left,right])for(let i=0;i<c.length;i++)c[i]*=gain;
 return {sampleRate,channels:[left,right]};
}
