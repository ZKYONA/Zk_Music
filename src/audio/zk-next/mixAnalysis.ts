export const ANALYSIS_FLOOR=-90;
export const BAND_COUNT=32;
const db=(x:number)=>Math.max(ANALYSIS_FLOOR,20*Math.log10(Math.max(10**(ANALYSIS_FLOOR/20),x)));
export interface MixAnalysis{peak:[number,number];rms:[number,number];correlation:number|null;bands:number[];maxHz:number}
export function stereoMetrics(left:Float32Array,right:Float32Array):Pick<MixAnalysis,"peak"|"rms"|"correlation">{
 if(!left.length||left.length!==right.length)throw new Error("Canales de análisis inválidos.");
 let lp=0,rp=0,le=0,re=0,cross=0;
 for(let i=0;i<left.length;i++){const l=Number.isFinite(left[i])?left[i]:0,r=Number.isFinite(right[i])?right[i]:0;lp=Math.max(lp,Math.abs(l));rp=Math.max(rp,Math.abs(r));le+=l*l;re+=r*r;cross+=l*r;}
 return {peak:[db(lp),db(rp)],rms:[db(Math.sqrt(le/left.length)),db(Math.sqrt(re/right.length))],correlation:le>1e-12&&re>1e-12?Math.max(-1,Math.min(1,cross/Math.sqrt(le*re))):null};
}
/** Max FFT magnitude per logarithmic band, not calibrated band energy. */
export function logSpectrum(left:Float32Array,right:Float32Array,sampleRate:number):{bands:number[];maxHz:number}{
 if(left.length!==right.length||!left.length||!Number.isFinite(sampleRate)||sampleRate<8000)throw new Error("Espectro inválido.");
 const maxHz=Math.min(20000,sampleRate/2),width=sampleRate/(2*left.length),ratio=maxHz/20;
 const bands=Array.from({length:BAND_COUNT},(_,i)=>{
  const start=Math.max(1,Math.min(left.length-1,Math.ceil(20*ratio**(i/BAND_COUNT)/width))),end=Math.min(left.length,Math.max(start+1,Math.ceil(20*ratio**((i+1)/BAND_COUNT)/width)));
  let peak=ANALYSIS_FLOOR;
  for(let j=start;j<end;j++){const l=left[j],r=right[j];if(Number.isFinite(l))peak=Math.max(peak,l);if(Number.isFinite(r))peak=Math.max(peak,r);}
  return Math.min(0,peak);
 });return {bands,maxHz};
}
