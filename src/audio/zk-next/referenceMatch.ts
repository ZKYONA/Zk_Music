import {integratedLufs} from "./mastering.ts";
import type {PcmTake} from "./pcm";
export const REFERENCE_SECONDS=30;
export const REFERENCE_BANDS=[{name:"Subgraves",min:20,max:120},{name:"Graves",min:120,max:500},{name:"Medios",min:500,max:2000},{name:"Presencia",min:2000,max:6000},{name:"Agudos",min:6000,max:20000}] as const;
export interface ReferenceMetrics{duration:number;lufs:number|null;peakDb:number|null;rmsDb:number|null;crestDb:number|null;correlation:number|null;sidePercent:number|null;bands:number[]|null}
const db=(x:number)=>20*Math.log10(Math.max(x,1e-12));
const finite=(x:number)=>Number.isFinite(x)?x:0;
const N=4096;
function fft(re:Float64Array,im:Float64Array){
 for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const a=re[i];re[i]=re[j];re[j]=a;}}
 for(let len=2;len<=N;len*=2){const half=len/2;for(let j=0;j<half;j++){const a=-2*Math.PI*j/len,c=Math.cos(a),s=Math.sin(a);for(let i=j;i<N;i+=len){const k=i+half,r=re[k]*c-im[k]*s,m=re[k]*s+im[k]*c;re[k]=re[i]-r;im[k]=im[i]-m;re[i]+=r;im[i]+=m;}}}
}
/** Bounded, deterministic excerpt analysis. Stereo channel powers are summed,
 * not downmixed, to avoid cancellation. Band shares are relative spectral energy. */
export function analyzeReference(take:PcmTake):ReferenceMetrics{
 const sr=take.sampleRate,n=take.channels[0]?.length??0;
 if(sr!==48000||take.channels.length<1||take.channels.length>2||n<sr*.4||n>sr*REFERENCE_SECONDS||take.channels.some(c=>c.length!==n))throw Error("El fragmento debe durar entre 0,4 y 30 segundos a 48 kHz.");
 const l=take.channels[0],r=take.channels[1]??l;let ll=0,rr=0,lr=0,peak=0;
 for(let i=0;i<n;i++){const a=finite(l[i]),b=finite(r[i]);ll+=a*a;rr+=b*b;lr+=a*b;peak=Math.max(peak,Math.abs(a),Math.abs(b));}
 const rms=Math.sqrt((ll+rr)/(2*n)),audible=rms>1e-7,stereo=take.channels.length===2&&audible;
 const power=REFERENCE_BANDS.map(()=>0),re=new Float64Array(N),im=new Float64Array(N),win=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(N-1)));
 const count=Math.min(180,Math.max(1,Math.floor((n-N)/(N/2))+1));
 if(audible)for(let w=0;w<count;w++){const at=count===1?0:Math.round(w*(n-N)/(count-1));for(const channel of take.channels){
  im.fill(0);for(let i=0;i<N;i++)re[i]=finite(channel[at+i]??0)*win[i];fft(re,im);
  for(let k=1;k<N/2;k++){const f=k*sr/N;const band=REFERENCE_BANDS.findIndex(b=>f>=b.min&&f<b.max);if(band>=0)power[band]+=re[k]*re[k]+im[k]*im[k];}
 }}
 const total=power.reduce((a,b)=>a+b,0);
 return {duration:n/sr,lufs:integratedLufs(take),peakDb:audible?db(peak):null,rmsDb:audible?db(rms):null,crestDb:audible?db(peak/rms):null,correlation:stereo&&ll>1e-12&&rr>1e-12?Math.max(-1,Math.min(1,lr/Math.sqrt(ll*rr))):null,sidePercent:stereo?Math.max(0,Math.min(100,50*(ll+rr-2*lr)/(ll+rr))):null,bands:total>1e-12?power.map(p=>100*p/total):null};
}
export function referenceNotes(mix:ReferenceMetrics,ref:ReferenceMetrics):string[]{
 const notes:string[]=[];
 if(mix.lufs===null||ref.lufs===null)notes.push("Una muestra no tiene sonoridad integrada medible. Elige un fragmento más activo.");
 else if(Math.abs(mix.lufs-ref.lufs)>2)notes.push("La sonoridad difiere en "+Math.abs(mix.lufs-ref.lufs).toFixed(1)+" LU. Compara a volumen equivalente; no subas el master solo para igualarlo.");
 if(mix.bands&&ref.bands){const deltas=mix.bands.map((x,i)=>x-ref.bands![i]);const rank=deltas.map((d,i)=>({d,i})).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d));for(const {d,i} of rank.slice(0,2))if(Math.abs(d)>=5)notes.push(REFERENCE_BANDS[i].name+": tu mezcla tiene "+Math.abs(d).toFixed(1)+" puntos porcentuales "+(d>0?"más":"menos")+" de energía relativa. Revisa el balance por pistas antes de ecualizar el master.");}
 if(mix.correlation!==null&&mix.correlation<-.1)notes.push("Correlación estéreo negativa: comprueba compatibilidad mono.");
 if(mix.crestDb!==null&&ref.crestDb!==null&&Math.abs(mix.crestDb-ref.crestDb)>3)notes.push("La dinámica de picos difiere. Revisa transitorios y compresión; no es necesariamente un defecto.");
 if(!notes.length)notes.push("No se detectaron diferencias grandes con estos umbrales. La comparación auditiva sigue siendo necesaria.");
 return notes;
}
