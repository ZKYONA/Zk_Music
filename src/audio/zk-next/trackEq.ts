export interface TrackEq {low:number;mid:number;high:number;highpass:number}
export const FLAT_EQ:TrackEq={low:0,mid:0,high:0,highpass:0};
export interface Biquad {b:number[];a:number[]}
export function validEq(value:unknown):value is TrackEq{
 if(!value||typeof value!=="object")return false;
 const e=value as TrackEq;
 return [e.low,e.mid,e.high].every(v=>Number.isFinite(v)&&Math.abs(v)<=12)&&Number.isFinite(e.highpass)&&(e.highpass===0||e.highpass>=20&&e.highpass<=250);
}
/** Three fixed-center bell bands plus optional rumble filter. Shared coefficients for live and offline DSP. */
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
 for(const [f,g] of [[150,eq.low],[1000,eq.mid],[6000,eq.high]]){
  if(!g)continue;
  const angle=w(f),c=Math.cos(angle),alpha=Math.sin(angle)/(2*.8),A=10**(g/40);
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
