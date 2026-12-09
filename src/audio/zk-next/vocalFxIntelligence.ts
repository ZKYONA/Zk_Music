import type {PcmTake} from "./pcm";
import {analyzeReference} from "./referenceMatch.ts";
import type {TrackEq} from "./trackEq";
import {DEFAULT_FX,type TrackFx} from "./track-fx.worklet.js";
import type {TrackCompressor} from "./track-compressor.worklet.js";
import type {BeatGenre,BeatMood} from "./beatAssistant";
import type {VocalDelivery} from "./vocalTiming";
export interface VocalFxPlan{eq:TrackEq;fx:TrackFx;compressor?:TrackCompressor;profile:"dry"|"urban"|"ambient"|"balanced";measured:boolean;activePercent:number}
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
/** Choose bounded, editable settings on the already cleaned vocal.
 * A loud excerpt is a proxy for timbre, not a voice classification. */
export function planVocalFx(take:PcmTake,genre:BeatGenre,mood:BeatMood,bpm:number,delivery:VocalDelivery,lead:boolean):VocalFxPlan{
 const sr=take.sampleRate,n=take.channels[0]?.length??0;
 if(sr!==48000||n<12000||n>sr*180||take.channels.length!==1||!Number.isFinite(bpm)||bpm<60||bpm>200)throw Error("Análisis FX inválido.");
 const channel=take.channels[0],hop=960,powers:number[]=[];
 for(let start=0;start<n;start+=hop){let sum=0;const end=Math.min(n,start+hop);for(let i=start;i<end;i++){const x=channel[i];if(!Number.isFinite(x)||Math.abs(x)>1.1)throw Error("PCM vocal inválido.");sum+=x*x;}powers.push(sum/(end-start));}
 const ordered=[...powers].sort((a,b)=>a-b),high=ordered[Math.floor((ordered.length-1)*.85)],threshold=Math.max(1e-6,high*.1),activePercent=high>1e-6?Math.round(100*powers.filter(x=>x>=threshold).length/powers.length):0;
 // Analyze at most 4 seconds, selecting the highest-energy contiguous excerpt.
 const count=Math.min(powers.length,200);let best=0,at=0,sum=0;
 for(let i=0;i<powers.length;i++){sum+=powers[i];if(i>=count)sum-=powers[i-count];if(i>=count-1&&sum>best){best=sum;at=(i-count+1)*hop;}}
 const length=Math.min(n-at,4*sr);
 const m=length>=sr*.4&&high>1e-6?analyzeReference({sampleRate:sr,channels:[channel.subarray(at,at+length)]}):null;
 const bands=m?.bands,measured=!!bands&&activePercent>=10;
 const eq:TrackEq={low:0,mid:0,high:0,highpass:0,lowHz:250,midHz:2800,highHz:7200,lowQ:.75,midQ:.8,highQ:.8};
 // Mild cuts rather than boosts of an absent band; avoid adding harshness.
 if(measured&&bands){if(bands[0]+bands[1]>78)eq.low=-1.5;else if(bands[1]>58)eq.low=-.75;
 if(bands[3]>32)eq.mid=-1;else if(bands[3]>=3&&bands[3]<12&&bands[4]<12)eq.mid=.75;
 if(bands[4]>12)eq.high=-1.5;}
 const fast=["dembow","drill","house"].includes(genre)||bpm>=145,ambient=["lofi","rnb","latin-guitar"].includes(genre)||mood==="cinematic"||mood==="relaxed";
 const dense=activePercent>=72;
 const profile=delivery==="rap"&&(fast||dense)?"dry":ambient&&delivery==="melodic"?"ambient":["trap","latin-trap","reggaeton","reggaeton-classic","drill","dembow"].includes(genre)?"urban":"balanced";
 const fx:TrackFx={...DEFAULT_FX,reverb:profile==="dry"?.035:profile==="ambient"?.13:profile==="urban"?.075:.085,roomMs:profile==="dry"?120:profile==="ambient"?340:210,echo:profile==="dry"?.018:profile==="ambient"?.07:.04,delayMs:Math.round(clamp(60000/bpm*(profile==="ambient"?.75:.5),40,800)),feedback:profile==="ambient"?.27:.18,saturation:delivery==="rap"&&profile==="urban"?.035:0};
 if(dense){fx.reverb*=.7;fx.echo*=.65;}if(!lead){fx.reverb=Math.min(.18,fx.reverb*1.25);fx.echo*=.65;}
 fx.wetDuck=measured&&lead?(delivery==="rap"?.8:.6):0;
 fx.phraseEcho=measured&&lead&&activePercent>=10&&activePercent<72&&profile!=="dry"?(profile==="ambient"?.24:profile==="urban"?.18:.12):0;
 fx.wetTone=measured?(lead?(profile==="ambient"?.45:profile==="dry"?.75:.6):.55):0;
 if(!measured){fx.reverb=0;fx.echo=0;fx.saturation=0;}
 // The existing vocal enhancer already compresses: only add a gentle
 // peak compressor when the cleaned voice still has high crest and peaks.
 const compressor=m&&measured&&m.crestDb!==null&&m.crestDb>17&&m.peakDb!==null&&m.peakDb>-9?{threshold:clamp(m.peakDb-5,-18,-6),ratio:1.5,attack:12,release:100,makeup:0}:undefined;
 return {eq,fx,...(compressor?{compressor}:{}),profile,measured,activePercent};
}
