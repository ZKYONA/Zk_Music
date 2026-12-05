import type {PcmTake} from "./pcm";
export type VocalMode="natural"|"clean"|"punch";
export interface VocalReport {inputPeakDb:number;inputRmsDb:number;outputPeakDb:number;outputRmsDb:number;quietDb:number;gateActive:boolean;compressionDb:number;makeupDb:number}
const db=(x:number)=>20*Math.log10(Math.max(x,1e-9));
const amp=(x:number)=>10**(x/20);
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
/** Adaptive deterministic vocal processing, not a trained neural network. Stereo-linked gain. */
export function enhanceVoice(take:PcmTake,mode:VocalMode):{take:PcmTake;report:VocalReport}{
 const {sampleRate:sr,channels}=take,n=channels[0]?.length??0;
 if(!["natural","clean","punch"].includes(mode)||!Number.isInteger(sr)||sr<8000||sr>192000||!n||channels.length<1||channels.length>2||channels.some(c=>c.length!==n)||n*channels.length*4>64*1024*1024)throw new Error("Audio vocal o modo inválido (máximo 64 MiB PCM).");
 const window=Math.max(1,Math.round(sr*.02)),levels:number[]=[];
 let inPeak=0,inSum=0;
 for(let start=0;start<n;start+=window){let sum=0;const end=Math.min(n,start+window);for(const c of channels)for(let i=start;i<end;i++){const x=Number.isFinite(c[i])?c[i]:0;inPeak=Math.max(inPeak,Math.abs(x));sum+=x*x;}inSum+=sum;levels.push(db(Math.sqrt(sum/((end-start)*channels.length))));}
 const sorted=[...levels].sort((a,b)=>a-b),quiet=sorted[Math.floor((sorted.length-1)*.2)],loud=sorted[Math.floor((sorted.length-1)*.85)];
 const gateActive=levels.length>=10&&loud-quiet>=18&&quiet<-39&&loud>-55;
 const gateThreshold=clamp(quiet+9,-65,-38);
 const maxReduction=mode==="clean"?18:mode==="punch"?10:6;
 const ratio=mode==="punch"?3.5:mode==="clean"?2.6:2;
 const threshold=clamp(loud-7,-27,-15),cutoff=mode==="clean"?95:70;
 const alpha=Math.exp(-2*Math.PI*cutoff/sr),attack=Math.exp(-1/(sr*.008)),release=Math.exp(-1/(sr*.10));
 const output=channels.map(()=>new Float32Array(n)),prevIn=channels.map(()=>0),prevOut=channels.map(()=>0);
 let smoothing=1,detector=0,gate=1,outPeak=0,outSum=0,maxCompression=0;
 for(let i=0;i<n;i++){
  let peak=0;
  for(let c=0;c<channels.length;c++){const x=Number.isFinite(channels[c][i])?channels[c][i]:0;const y=alpha*(prevOut[c]+x-prevIn[c]);prevIn[c]=x;prevOut[c]=y;output[c][i]=y;peak=Math.max(peak,Math.abs(y));}
  detector=(peak>detector?attack:release)*detector+(1-(peak>detector?attack:release))*peak;
  const reduction=Math.max(0,db(detector)-threshold)*(1-1/ratio);maxCompression=Math.max(maxCompression,reduction);
  const gain=amp(-reduction),smooth= gain<smoothing?attack:release;smoothing=smooth*smoothing+(1-smooth)*gain;
  const energy=levels[Math.min(levels.length-1,Math.floor(i/window))];
  const target=gateActive?amp(-Math.min(maxReduction,Math.max(0,(gateThreshold-energy)*1.1))):1;
  const a=target>gate?attack:release;gate=a*gate+(1-a)*target;
  for(const c of output){c[i]*=smoothing*gate;outPeak=Math.max(outPeak,Math.abs(c[i]));outSum+=c[i]*c[i];}
 }
 const rms=db(Math.sqrt(outSum/(n*channels.length)));
 // Never amplify silence or push noise aggressively. Limit to 6 dB makeup and -1 dBFS.
 const makeup=outPeak>1e-5&&loud>-65?clamp(-20-rms,0,6):0;
 const scale=Math.min(amp(makeup),amp(-1)/Math.max(outPeak,1e-9));
 for(const c of output)for(let i=0;i<n;i++)c[i]*=scale;
 return {take:{sampleRate:sr,channels:output},report:{inputPeakDb:db(inPeak),inputRmsDb:db(Math.sqrt(inSum/(n*channels.length))),outputPeakDb:db(outPeak*scale),outputRmsDb:rms+db(scale),quietDb:quiet,gateActive,compressionDb:maxCompression,makeupDb:db(scale)}};
}
