import type {PcmTake} from "./pcm";
export interface CompSegment{source:number;start:number;end:number}
export interface CompResult{take:PcmTake;overlaps:number[];attenuationDb:number}
export const COMP_MAX_SEGMENTS=8,COMP_MAX_SECONDS=180,COMP_MAX_SOURCE_BYTES=96*1024*1024;
/** Sequential mono comp with short complementary raised-cosine overlaps.
 * No time stretching, alignment, pitch correction or source mutation. */
export function renderVocalComp(sources:PcmTake[],segments:CompSegment[],fadeMs=12):CompResult{
 if(!Array.isArray(sources)||sources.length<2||sources.length>8||!Array.isArray(segments)||segments.length<2||segments.length>COMP_MAX_SEGMENTS||!Number.isFinite(fadeMs)||fadeMs<2||fadeMs>40)throw Error("Ajustes de comping inválidos.");
 const sr=sources[0].sampleRate;
 if(!Number.isInteger(sr)||sr<8000||sr>96000||sources.some(s=>s.sampleRate!==sr||s.channels.length!==1||!(s.channels[0] instanceof Float32Array)||!s.channels[0].length||s.channels[0].length>sr*180+1)||sources.reduce((n,s)=>n+s.channels[0].byteLength,0)>COMP_MAX_SOURCE_BYTES)throw Error("Selecciona tomas mono de igual frecuencia y dentro del límite de memoria.");
 const spans=segments.map(s=>{
  if(!Number.isInteger(s.source)||s.source<0||s.source>=sources.length||!Number.isFinite(s.start)||!Number.isFinite(s.end)||s.start<0||s.end<=s.start)throw Error("Fragmento inválido.");
  const first=Math.round(s.start*sr),last=Math.round(s.end*sr),data=sources[s.source].channels[0];
  if(last>data.length||last-first<Math.round(sr*.08))throw Error("Fragmento fuera de la toma o inferior a 80 ms.");
  return {data,first,last,length:last-first};
 });
 if(new Set(segments.map(s=>s.source)).size<2)throw Error("Selecciona fragmentos de al menos dos tomas.");
 const fade=Math.max(2,Math.round(sr*fadeMs/1000));
 const overlaps=spans.slice(1).map((s,i)=>Math.min(fade,Math.floor(s.length/4),Math.floor(spans[i].length/4)));
 const frames=spans.reduce((n,s)=>n+s.length,0)-overlaps.reduce((a,b)=>a+b,0);
 if(frames>sr*COMP_MAX_SECONDS||frames*4>64*1024*1024)throw Error("La toma compuesta supera el límite de duración o memoria.");
 const output=new Float32Array(frames);let at=0;
 for(let j=0;j<spans.length;j++){
  const s=spans[j],overlap=j?overlaps[j-1]:0;at-=overlap;
  for(let i=0;i<s.length;i++){
   const x=s.data[s.first+i];if(!Number.isFinite(x))throw Error("Audio no válido en un fragmento.");
   if(i<overlap){const f=.5-.5*Math.cos(Math.PI*i/Math.max(1,overlap-1));output[at+i]=output[at+i]*(1-f)+x*f;}
   else output[at+i]=x;
  }
  at+=s.length;
 }
 const edge=Math.min(Math.round(sr*.004),Math.floor(frames/2));
 for(let i=0;i<edge;i++){const g=i/Math.max(1,edge-1);output[i]*=g;output[frames-1-i]*=g;}
 // Canonical positive zero at both fade endpoints (also for negative PCM).
 if(edge){output[0]=0;output[frames-1]=0;}
 let peak=0;for(const x of output)peak=Math.max(peak,Math.abs(x));
 const ceiling=10**(-1/20),gain=peak>ceiling?ceiling/peak:1;
 if(gain<1)for(let i=0;i<frames;i++)output[i]*=gain;
 return {take:{sampleRate:sr,channels:[output]},overlaps,attenuationDb:20*Math.log10(gain)};
}
