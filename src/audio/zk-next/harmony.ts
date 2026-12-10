import type {PcmTake} from "./pcm";
export interface HarmonyOptions {semitones:number;mix:number;double:boolean}
/** Offline dual-window granular transposition. Fixed length, no formant preservation.
 * Designed for a secondary voice, not replacement of the original vocal.
 */
export function harmonize(take:PcmTake,options:HarmonyOptions):PcmTake{
 const {sampleRate:sr,channels}=take,n=channels[0]?.length??0;
 if(!Number.isInteger(sr)||sr<8000||sr>96000||!n||channels.length<1||channels.length>2||!channels.every(c=>c instanceof Float32Array&&c.length===n))throw new Error("Audio incompatible.");
 const {semitones,mix,double}=options;
 if(!Number.isInteger(semitones)||semitones< -12||semitones>12||!Number.isFinite(mix)||mix<0||mix>100||typeof double!=="boolean")throw new Error("Armonía inválida.");
 if(n/sr>180||n*channels.length*4>64*1024*1024)throw new Error("La armonía admite hasta 3 minutos y 64 MiB PCM.");
 if(mix===0)return {sampleRate:sr,channels:channels.map(c=>c.slice())};
 const ratio=2**(semitones/12),span=Math.round(sr*.04),increment=(1-ratio)/span;
 const wet=mix/100,delay=Math.round(sr*.024),out=channels.map(()=>new Float32Array(n));
 function read(c:Float32Array,index:number){
  const i=Math.floor(index),f=index-i;
  const a=c[i]??0,b=c[i+1]??0;
  return (Number.isFinite(a)?a:0)*(1-f)+(Number.isFinite(b)?b:0)*f;
 }
 let phase=.25;
 for(let i=0;i<n;i++){
  const q=(phase+.5)%1,w=.5-.5*Math.cos(2*Math.PI*phase);
  // Centered read positions avoid introducing a fixed offset to the transposed voice.
  const a=i+span*(.5-phase),b=i+span*(.5-q);
  const edge=Math.min(1,i/Math.max(1,sr*.006),(n-1-i)/Math.max(1,sr*.006));
  for(let c=0;c<channels.length;c++){
   const input=channels[c],dry=read(input,i);
   let voice=semitones===0?dry:read(input,a)*w+read(input,b)*(1-w);
   if(double){
    const mod=Math.sin(2*Math.PI*i/sr*.73)*sr*.0015;
    voice=.65*voice+.35*read(input,i-delay+mod);
   }
   const blend=wet*Math.max(0,edge);
   out[c][i]=dry*(1-blend)+voice*blend;
  }
  phase+=increment;phase-=Math.floor(phase);
 }
 return {sampleRate:sr,channels:out};
}
