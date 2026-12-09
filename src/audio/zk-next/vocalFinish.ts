import {MAX_PRODUCTION_SECONDS,PRODUCTION_RATE} from "./productionLimits.ts";
import type {PcmTake} from "./pcm";
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const amp=(db:number)=>10**(db/20);
const finite=(x:number)=>Number.isFinite(x)?x:0;
function frames(t:PcmTake){const n=t.channels[0]?.length??0;if(t.sampleRate!==48000||!n||n>MAX_PRODUCTION_SECONDS*PRODUCTION_RATE||t.channels.length<1||t.channels.length>2||t.channels.some(c=>c.length!==n))throw Error("Audio de producción incompatible.");return n;}
/** Linked high-band dynamic attenuation; original input remains unchanged. */
export function deessVoice(take:PcmTake,maxDb=5):{take:PcmTake;reductionDb:number}{
 const n=frames(take),sr=take.sampleRate;if(!Number.isFinite(maxDb)||maxDb<0||maxDb>9)throw Error("De-esser inválido.");
 const channels=take.channels.map(()=>new Float32Array(n)),low=take.channels.map(()=>0),high=take.channels.map(()=>0);
 const alpha=1-Math.exp(-2*Math.PI*4200/sr),attack=Math.exp(-1/(sr*.003)),release=Math.exp(-1/(sr*.055));
 let total=0,band=0,gain=1,reductionDb=0;
 for(let i=0;i<n;i++){
  let p=0,h=0;for(let c=0;c<channels.length;c++){const x=finite(take.channels[c][i]);low[c]+=alpha*(x-low[c]);high[c]=x-low[c];p=Math.max(p,Math.abs(x));h=Math.max(h,Math.abs(high[c]));}
  const a=p>total?attack:release,b=h>band?attack:release;total=a*total+(1-a)*p;band=b*band+(1-b)*h;
  const reduction=maxDb*clamp((band/Math.max(.001,total)-.30)/.42,0,1)*clamp((band-.012)/.045,0,1),target=amp(-reduction),s=target<gain?attack:release;gain=s*gain+(1-s)*target;
  reductionDb=Math.max(reductionDb,-20*Math.log10(gain));
  for(let c=0;c<channels.length;c++)channels[c][i]=low[c]+high[c]*gain;
 }
 return {take:{sampleRate:sr,channels},reductionDb};
}
/** Envelope-controlled offline backing gain. Offsets are the real vocal timeline offsets. */
export function duckBacking(beat:PcmTake,voices:{take:PcmTake;offset:number}[],maxDb:number):{take:PcmTake;reductionDb:number}{
 const n=frames(beat),sr=beat.sampleRate;if(!Number.isFinite(maxDb)||maxDb<0||maxDb>6||voices.length>3)throw Error("Duck inválido.");
 const sources=voices.map(v=>{const length=frames(v.take);if(!Number.isFinite(v.offset)||v.offset<0||v.offset>MAX_PRODUCTION_SECONDS)throw Error("Inicio vocal inválido.");return {...v,length,start:Math.round(v.offset*sr)};});
 const channels=beat.channels.map(()=>new Float32Array(n)),attack=Math.exp(-1/(sr*.012)),release=Math.exp(-1/(sr*.18));let env=0,gain=1,reductionDb=0;
 for(let i=0;i<n;i++){
  let p=0;for(const v of sources){const j=i-v.start;if(j>=0&&j<v.length)for(const c of v.take.channels)p=Math.max(p,Math.abs(finite(c[j])));}
  const a=p>env?attack:release;env=a*env+(1-a)*p;
  const target=amp(-maxDb*clamp((env-.008)/.07,0,1)),s=target<gain?attack:release;gain=s*gain+(1-s)*target;reductionDb=Math.max(reductionDb,-20*Math.log10(gain));
  for(let c=0;c<channels.length;c++)channels[c][i]=finite(beat.channels[c][i])*gain;
 }
 return {take:{sampleRate:sr,channels},reductionDb};
}
/** Delayed, slowly modulated copy, not a separately sung performance. */
export function stereoDouble(take:PcmTake):PcmTake{
 const n=frames(take),sr=take.sampleRate,out=[new Float32Array(n),new Float32Array(n)],low=[0,0],alpha=1-Math.exp(-2*Math.PI*5200/sr);
 function read(index:number){if(index<0||index>=n-1)return 0;const i=Math.floor(index),f=index-i;return take.channels.reduce((sum,c)=>sum+finite(c[i])*(1-f)+finite(c[i+1])*f,0)/take.channels.length;}
 for(let i=0;i<n;i++)for(let c=0;c<2;c++){const delay=sr*((c===0?.019:.033)+.0024*Math.sin(2*Math.PI*i/sr*(c===0?.63:.81)+c));const x=read(i-delay);low[c]+=alpha*(x-low[c]);out[c][i]=low[c]*Math.min(1,i/240,(n-1-i)/240);}
 // Narrow only the generated double if side energy exceeds mid energy.
 // This preserves the mono fold-down; it cannot repair cancellation
 // against other tracks, which remains a master-level listening check.
 let midPower=0,sidePower=0;
 for(let i=0;i<n;i++){const m=(out[0][i]+out[1][i])*.5,s=(out[0][i]-out[1][i])*.5;midPower+=m*m;sidePower+=s*s;}
 if(sidePower>midPower&&sidePower>1e-12){
  const width=Math.sqrt(midPower/sidePower);
  for(let i=0;i<n;i++){const m=(out[0][i]+out[1][i])*.5,s=(out[0][i]-out[1][i])*.5*width;out[0][i]=m+s;out[1][i]=m-s;}
 }
 return {sampleRate:sr,channels:out};
}
