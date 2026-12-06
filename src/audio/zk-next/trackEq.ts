export interface TrackEq {low:number;mid:number;high:number;highpass:number;lowHz?:number;midHz?:number;highHz?:number;lowQ?:number;midQ?:number;highQ?:number}
export const EQ_BANDS=["low","mid","high"] as const;
export type EqBand=typeof EQ_BANDS[number];
export const EQ_CENTERS:Record<EqBand,number>={low:150,mid:1000,high:6000};
export const EQ_LABELS:Record<EqBand,string>={low:"Graves",mid:"Medios",high:"Agudos"};
export function bandHz(eq:TrackEq,band:EqBand){return eq[`${band}Hz`]??EQ_CENTERS[band];}
export function bandQ(eq:TrackEq,band:EqBand){return eq[`${band}Q`]??.8;}
export const FLAT_EQ:TrackEq={low:0,mid:0,high:0,highpass:0};
export interface Biquad {b:number[];a:number[]}
export function validEq(value:unknown):value is TrackEq{
 if(!value||typeof value!=="object")return false;
 const e=value as TrackEq;
 return [e.low,e.mid,e.high].every(v=>Number.isFinite(v)&&Math.abs(v)<=12)&&Number.isFinite(e.highpass)&&(e.highpass===0||e.highpass>=20&&e.highpass<=250)&&EQ_BANDS.every(b=>{const f=e[`${b}Hz`],q=e[`${b}Q`];return (f===undefined||Number.isFinite(f)&&f>=20&&f<=20000)&&(q===undefined||Number.isFinite(q)&&q>=.2&&q<=12);});
}
/** Three adjustable parametric bell bands plus optional rumble filter. Shared coefficients for live and offline DSP. */
export function eqCoefficients(eq:TrackEq|undefined,sr:number):Biquad[]{
 if(!eq)return [];
 if(!validEq(eq)||!Number.isFinite(sr)||sr<8000||sr>192000)throw new Error("Ecualizador inválido.");
 const result:Biquad[]=[];
 const w=(f:number)=>2*Math.PI*Math.min(f,sr*.42)/sr;
 function append(b:number[],a:number[]){const a0=a[0];result.push({b:b.map(v=>v/a0),a:a.map(v=>v/a0)});}
 if(eq.highpass){
  const angle=w(eq.highpass),c=Math.cos(angle),alpha=Math.sin(angle)/Math.SQRT2;
  append([(1+c)/2,-(1+c),(1+c)/2],[1+alpha,-2*c,1-alpha]);
 }
 for(const band of EQ_BANDS){
  const g=eq[band];if(!g)continue;
  const angle=w(bandHz(eq,band)),c=Math.cos(angle),alpha=Math.sin(angle)/(2*bandQ(eq,band)),A=10**(g/40);
  append([1+alpha*A,-2*c,1-alpha*A],[1+alpha/A,-2*c,1-alpha/A]);
 }
 return result;
}
export function applyTrackEq(channels:Float32Array[],sr:number,eq:TrackEq|undefined):void{
 const filters=eqCoefficients(eq,sr);
 for(const channel of channels)for(const {a,b} of filters){
  let z1=0,z2=0;
  for(let i=0;i<channel.length;i++){
   const x=Number.isFinite(channel[i])?channel[i]:0,y=b[0]*x+z1;
   z1=b[1]*x-a[1]*y+z2;z2=b[2]*x-a[2]*y;
   channel[i]=y;
  }
 }
}

/** Magnitude of the actual cascaded filters at one frequency, in dB. */
export function eqResponseDb(filters:Biquad[],hz:number,sr:number):number{
 if(!Number.isFinite(hz)||hz<0||hz>sr/2||!Number.isFinite(sr)||sr<=0)throw new Error("Frecuencia inválida.");
 const w=2*Math.PI*hz/sr,c=Math.cos(w),s=Math.sin(w),c2=Math.cos(2*w),s2=Math.sin(2*w);
 let db=0;
 for(const {a,b} of filters){const power=(v:number[])=>Math.pow(v[0]+v[1]*c+v[2]*c2,2)+Math.pow(v[1]*s+v[2]*s2,2);db+=10*Math.log10(Math.max(1e-16,power(b))/Math.max(1e-16,power(a)));}
 return Math.max(-120,db);
}
