import type {PcmTake} from "./pcm";
export interface VoicedSpan{first:number;last:number}
/** A conservative pitch-period check inside a proposed note. This is not a
 * phoneme recognizer. Aperiodic, silent and ambiguous blocks stay untouched. */
export function voicedSpans(take:PcmTake,first:number,last:number,sourceMidi:number):VoicedSpan[]{
 const sr=take.sampleRate,period=sr/(440*2**((sourceMidi-69)/12)),hop=Math.max(1,Math.round(sr*.02)),stride=Math.max(1,Math.floor(sr/8000));
 if(!Number.isFinite(period)||period<4||last-first<Math.max(3*period,sr*.055))return [];
 const read=(i:number)=>{let sum=0;for(const c of take.channels){const x=c[i];sum+=Number.isFinite(x)?x:0;}return sum/take.channels.length;};
 const lagStep=Math.max(1,Math.round(period*.025)),lags:number[]=[];
 for(let lag=Math.max(1,Math.round(period*.88));lag<=Math.round(period*1.12);lag+=lagStep)lags.push(lag);
 lags.push(Math.round(period));
 const maxLag=Math.max(...lags),radius=Math.max(hop,Math.ceil(period*1.6)),out:VoicedSpan[]=[];
 let run=-1;
 function finish(end:number){if(run>=0&&end-run>=Math.max(sr*.055,period*4))out.push({first:run,last:end});run=-1;}
 for(let start=first;start<last;start+=hop){
  const end=Math.min(last,start+hop),mid=Math.round((start+end)/2),lo=Math.max(first,mid-radius),hi=Math.min(last-maxLag,mid+radius-maxLag);
  let voiced=false;
  if(hi-lo>=period*1.25){
   // Centered correlation discounts DC. Require both pitch evidence and energy.
   for(const lag of lags){let x=0,y=0,xx=0,yy=0,xy=0,n=0;
    for(let i=lo;i<hi;i+=stride){const a=read(i),b=read(i+lag);x+=a;y+=b;xx+=a*a;yy+=b*b;xy+=a*b;n++;}
    const va=xx-x*x/n,vb=yy-y*y/n,cov=xy-x*y/n;
    if(va/n>=.000025&&vb/n>=.000025&&cov/Math.sqrt(va*vb)>=.86){voiced=true;break;}
   }
  }
  if(voiced){if(run<0)run=start;}else finish(start);
 }
 finish(last);return out;
}
