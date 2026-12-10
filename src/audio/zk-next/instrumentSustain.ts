import type {InstrumentSample,RecordedInstrument} from "./sequencer";
export interface SustainLoop{start:number;end:number;fade:number}
const SR=48000;
const cache=new WeakMap<InstrumentSample,SustainLoop|null>();
export function sustainedInstrument(id:RecordedInstrument){return id==="flute"||id==="violin"||id==="saxophone"||id==="trumpet";}
const finite=(x:number)=>Number.isFinite(x)?x:0;
/** Find phase-compatible, energetic sustain windows after the initial attack.
 * Reject weak or decaying material. Never apply to plucked/custom samples. */
export function findSustainLoop(sample:InstrumentSample):SustainLoop|null{
 if(cache.has(sample))return cache.get(sample)!;
 const found=search(sample);cache.set(sample,found);return found;
}
function search({root,channels}:InstrumentSample):SustainLoop|null{
 const n=channels[0]?.length??0;
 if(!Number.isInteger(root)||root<24||root>96||n<SR*.30||channels.length<1||channels.length>2||channels.some(c=>c.length!==n))return null;
 const period=SR/(440*2**((root-69)/12)),fade=Math.max(480,Math.round(period*4)),stride=Math.max(1,Math.floor(period/20));
 const first=Math.round(SR*.10),last=Math.min(n-fade-3,SR*3),minLoop=Math.max(fade*2,Math.round(SR*.085)),maxLoop=Math.round(SR*.28);
 let peak=0;for(const c of channels)for(let i=0;i<n;i+=8)peak=Math.max(peak,Math.abs(finite(c[i])));
 if(peak<.01)return null;
 let best:SustainLoop|null=null,bestScore=-Infinity;
 // Search a bounded number of anchors, near whole pitch periods.
 for(let start=first;start<Math.min(last-minLoop,first+SR*.65);start+=Math.round(SR*.055)){
  for(let cycles=Math.ceil(minLoop/period);cycles<=Math.floor(maxLoop/period);cycles+=Math.max(1,Math.round(.012*SR/period))){
   const nominal=start+Math.round(cycles*period);
   for(let shift=-Math.round(period*.14);shift<=Math.round(period*.14);shift+=Math.max(1,Math.round(period*.045))){
    const join=nominal+shift,end=join+fade;if(join-start<minLoop||end>last)continue;
    let score=1,energy=0,valid=true;
    for(const c of channels){let aa=0,bb=0,ab=0,count=0;
     for(let i=0;i<fade;i+=stride){const a=finite(c[start+i]),b=finite(c[join+i]);aa+=a*a;bb+=b*b;ab+=a*b;count++;}
     if(Math.min(aa,bb)/count<peak*peak*.008||bb/aa<.65||bb/aa>1.5){valid=false;break;}
     score=Math.min(score,ab/Math.sqrt(aa*bb));energy+=Math.sqrt(Math.min(aa,bb)/count);
    }
    // Check intermediate sustain energy so a brief transient cannot qualify.
    if(!valid||score<.94)continue;
    for(const c of channels){let low=Infinity,high=0;
     for(let a=start;a<join;a+=fade){let sum=0,count=0;for(let k=a;k<Math.min(a+fade,join);k+=stride){const x=finite(c[k]);sum+=x*x;count++;}if(count<fade/stride*.5)continue;const rms=Math.sqrt(sum/count);low=Math.min(low,rms);high=Math.max(high,rms);}
     if(low<peak*.055||low<high*.48){valid=false;break;}
    }
    const quality=score-.03*Math.abs(Math.log((join-start)/(SR*.18)))+.02*energy;
    if(valid&&quality>bestScore){bestScore=quality;best={start,end,fade};}
   }
  }
 }
 return best;
}
export function cubicSample(channel:Float32Array,pos:number):number{
 const j=Math.floor(pos),f=pos-j,a=finite(channel[Math.max(0,j-1)]),b=finite(channel[j]),c=finite(channel[Math.min(channel.length-1,j+1)]),d=finite(channel[Math.min(channel.length-1,j+2)]);
 return Math.max(-1,Math.min(1,b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)))));
}
/** Read the original attack once, then repeat only the matched sustain
 * region. Linear crossfade is unity-gain for matching waveforms. */
export function sustainSample(channel:Float32Array,pos:number,loop:SustainLoop):number{
 const {start,end,fade}=loop,period=end-start-fade;
 const p=pos<end?pos:start+fade+(pos-end)%period;
 if(p<end-fade)return cubicSample(channel,p);
 const blend=(p-(end-fade))/fade;
 return cubicSample(channel,p)*(1-blend)+cubicSample(channel,start+p-(end-fade))*blend;
}
