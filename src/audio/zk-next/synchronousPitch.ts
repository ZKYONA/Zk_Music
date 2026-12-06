import type {PcmTake} from "./pcm";
/** Pitch-synchronous overlap-add for stable voiced regions. Grains retain their
 * original sample spacing, unlike resampled grains. Returns false on weak
 * periodicity; caller may use its conservative granular fallback. */
export function synchronousPitchRegion(take:PcmTake,out:Float32Array[],first:number,last:number,sourceMidi:number,semitones:number):boolean{
 const sr=take.sampleRate,n=last-first,nominal=sr/(440*2**((sourceMidi-69)/12)),ratio=2**(semitones/12);
 if(!Number.isFinite(nominal)||nominal<8||n<nominal*5||!Number.isFinite(ratio)||ratio<.7||ratio>1.5)return false;
 const mono=(i:number)=>{let x=0;for(const c of take.channels)x+=Number.isFinite(c[i])?c[i]:0;return x/take.channels.length;};
 const radius=Math.max(3,Math.round(nominal*.36)),stride=Math.max(1,Math.floor(radius/12));
 let anchor=first+Math.round(nominal*.65),amplitude=0;
 for(let i=first+radius;i<Math.min(last-radius,first+Math.round(nominal*1.7));i++){const v=Math.abs(mono(i));if(v>amplitude){amplitude=v;anchor=i;}}
 if(amplitude<.003)return false;
 const marks=[anchor];let period=nominal,weak=0,attempts=0;
 function corr(a:number,b:number){let dot=0,aa=0,bb=0;for(let j=-radius;j<=radius;j+=stride){const x=mono(a+j),y=mono(b+j);dot+=x*y;aa+=x*x;bb+=y*y;}return aa>1e-7&&bb>1e-7?dot/Math.sqrt(aa*bb):-1;}
 while(anchor+period+radius<last){
  const expected=anchor+period,span=Math.max(2,Math.round(nominal*.16)),lo=Math.max(anchor+Math.round(nominal*.68),Math.round(expected)-span),hi=Math.min(last-radius-1,Math.round(expected)+span),step=Math.max(1,Math.floor(span/7));
  if(lo>hi)break;
  let best=Math.max(lo,Math.min(hi,Math.round(expected))),bestScore=-Infinity,bestCorr=-1;
  const evaluate=(i:number)=>{const c=corr(anchor,i),score=c-.055*Math.abs(i-expected)/span;if(score>bestScore){bestScore=score;bestCorr=c;best=i;}};
  for(let i=lo;i<=hi;i+=step)evaluate(i);
  const coarse=best;for(let i=Math.max(lo,coarse-step);i<=Math.min(hi,coarse+step);i++)evaluate(i);
  attempts++;if(bestCorr<.65)weak++;
  period=Math.max(nominal*.78,Math.min(nominal*1.22,.75*period+.25*(best-anchor)));
  marks.push(best);anchor=best;
 }
 if(marks.length<4||weak>Math.max(1,attempts*.16))return false;
 // Reuse output channels as accumulation; one region-sized normalization buffer.
 // No source PCM is modified; both stereo channels use identical marks and gain.
 const weights=new Float32Array(n);
 for(const c of out)c.fill(0,first,last);
 let mark=0,center=marks[0];
 while(center<last+nominal){
  while(mark+1<marks.length&&Math.abs(marks[mark+1]-center)<Math.abs(marks[mark]-center))mark++;
  const src=marks[mark],local=mark+1<marks.length?marks[mark+1]-src:src-marks[Math.max(0,mark-1)],grain=Math.max(4,Math.round(Math.max(local,local/ratio)*1.12)),dst=Math.round(center);
  for(let j=-grain;j<=grain;j++){const at=dst+j,from=src+j;if(at<first||at>=last||from<first||from>=last)continue;const w=.5+.5*Math.cos(Math.PI*j/grain);weights[at-first]+=w;for(let c=0;c<out.length;c++){const x=take.channels[c][from];out[c][at]+=(Number.isFinite(x)?x:0)*w;}}
  center+=local/ratio;
 }
 const fade=Math.max(1,Math.min(Math.round(sr*.016),Math.floor(n/2)));
 for(let i=first;i<last;i++){const w=weights[i-first],edge=Math.min(1,(i-first)/fade,(last-1-i)/fade);for(let c=0;c<out.length;c++){const raw=take.channels[c][i],x=w>.05?out[c][i]/w:raw;out[c][i]=raw+(x-raw)*edge;}}
 return true;
}
