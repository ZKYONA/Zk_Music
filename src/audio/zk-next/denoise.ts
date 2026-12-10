import type {PcmTake} from "./pcm";
export interface NoiseProfile {start:number;duration:number;reductionDb:number}
/** Radix-2 FFT plan; no allocation inside transforms. */
function plan(n:number){
 const rev=new Uint32Array(n),cos=new Float64Array(n/2),sin=new Float64Array(n/2);
 for(let i=1;i<n;i++)rev[i]=(rev[i>>1]>>1)|((i&1)*(n>>1));
 for(let i=0;i<n/2;i++){cos[i]=Math.cos(2*Math.PI*i/n);sin[i]=Math.sin(2*Math.PI*i/n);}
 return (r:Float64Array,im:Float64Array,inverse=false)=>{
  for(let i=0;i<n;i++){const j=rev[i];if(j>i){const a=r[i],b=im[i];r[i]=r[j];im[i]=im[j];r[j]=a;im[j]=b;}}
  for(let len=2;len<=n;len*=2){const half=len/2,stride=n/len;
   for(let base=0;base<n;base+=len)for(let j=0;j<half;j++){
    const a=base+j,b=a+half,k=j*stride,c=cos[k],s=(inverse?1:-1)*sin[k];
    const x=r[b]*c-im[b]*s,y=r[b]*s+im[b]*c;
    r[b]=r[a]-x;im[b]=im[a]-y;r[a]+=x;im[a]+=y;
   }
  }
  if(inverse)for(let i=0;i<n;i++){r[i]/=n;im[i]/=n;}
 };
}
/** Noise-profile spectral subtraction, shared stereo gain, sqrt-Hann overlap-add.
 * The profile is taken from the original audio (not the selected clip).
 * Only selected audio is processed; original arrays are never modified.
 */
export function reduceNoise(take:PcmTake,start:number,end:number,profile:NoiseProfile):PcmTake{
 const sr=take.sampleRate,ch=take.channels,frames=ch[0]?.length??0;
 if(!Number.isInteger(sr)||sr<8000||sr>96000||ch.length<1||ch.length>2||!ch.every(c=>c instanceof Float32Array&&c.length===frames))throw new Error("PCM incompatible.");
 if(![start,end,profile.start,profile.duration,profile.reductionDb].every(Number.isFinite)||start<0||end<=start||profile.start<0||profile.duration<.2||profile.duration>3||profile.reductionDb<0||profile.reductionDb>24)throw new Error("Perfil de ruido inválido.");
 const first=Math.min(frames,Math.round(start*sr)),last=Math.min(frames,Math.round(end*sr)),length=last-first;
 const p0=Math.round(profile.start*sr),p1=Math.round((profile.start+profile.duration)*sr);
 if(length<1||p1>frames||p0>=p1)throw new Error("La muestra de ruido debe quedar dentro de la toma.");
 if(length*ch.length*4>64*1024*1024||length/sr>180)throw new Error("La limpieza admite hasta 3 minutos y 64 MiB PCM por edición.");
 if(profile.reductionDb===0)return {sampleRate:sr,channels:ch.map(c=>c.slice(first,last))};
 const n=sr>32000?2048:1024,hop=n/2,bins=n/2+1,fft=plan(n);
 const window=Float64Array.from({length:n},(_,i)=>Math.sin(Math.PI*i/n));
 const re=ch.map(()=>new Float64Array(n)),im=ch.map(()=>new Float64Array(n));
 const noise=new Float64Array(bins),power=new Float64Array(bins),gain=new Float64Array(bins),previous=new Float64Array(bins).fill(1);
 const output=ch.map(()=>new Float32Array(length));
 const finite=(x:number)=>Number.isFinite(x)?x:0;
 function analyze(offset:number,low:number,high:number){
  for(let c=0;c<ch.length;c++){
   const r=re[c],q=im[c];q.fill(0);
   for(let i=0;i<n;i++){const index=offset+i;r[i]=index>=low&&index<high?finite(ch[c][index])*window[i]:0;}
   fft(r,q);
  }
 }
 function measure(dest:Float64Array,accumulate:boolean){
  if(!accumulate)dest.fill(0);
  for(let c=0;c<ch.length;c++)for(let k=0;k<bins;k++)dest[k]+=(re[c][k]**2+im[c][k]**2)/ch.length;
 }
 let count=0;
 for(let offset=p0;offset+n<=p1;offset+=hop){analyze(offset,p0,p1);measure(noise,true);count++;}
 if(!count)throw new Error("La muestra de ruido es demasiado corta.");
 for(let k=0;k<bins;k++)noise[k]/=count;
 const floor=10**(-profile.reductionDb/20);
 for(let offset=-hop;offset<length;offset+=hop){
  analyze(first+offset,first,last);measure(power,false);
  for(let k=0;k<bins;k++)gain[k]=Math.sqrt(Math.max(floor*floor,1-1.4*noise[k]/Math.max(1e-20,power[k])));
  for(let k=0;k<bins;k++){
   const smooth=.15*gain[Math.max(0,k-1)]+.7*gain[k]+.15*gain[Math.min(bins-1,k+1)];
   const value=.25*previous[k]+.75*smooth;previous[k]=value;
   for(let c=0;c<ch.length;c++){re[c][k]*=value;im[c][k]*=value;if(k>0&&k<n/2){re[c][n-k]*=value;im[c][n-k]*=value;}}
  }
  for(let c=0;c<ch.length;c++){
   fft(re[c],im[c],true);
   for(let i=0;i<n;i++){const index=offset+i;if(index>=0&&index<length)output[c][index]+=re[c][i]*window[i];}
  }
 }
 return {sampleRate:sr,channels:output};
}
