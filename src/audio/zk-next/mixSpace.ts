import type {PcmTake} from "./pcm";
import type {TrackEq} from "./trackEq";
export interface MixSpaceReport{status:"adjusted"|"clear"|"insufficient";activeWindows:number;midOverlap:number;lowOverlap:number;eq:TrackEq}
const flat=():TrackEq=>({low:0,mid:0,high:0,highpass:0});
const SR=48000,HOP=4800;
function length(t:PcmTake){const n=t.channels[0]?.length??0;if(t.sampleRate!==SR||n<1||n>SR*180||t.channels.length<1||t.channels.length>2||t.channels.some(c=>c.length!==n))throw Error("PCM de mezcla inválido.");return n;}
/** Approximate two overlapping frequency bands with cascaded one-pole
 * filters. Compare energy fractions in aligned active vocal windows.
 * This is a masking-risk proxy, not an intelligibility measurement. */
export function planMixSpace(voice:PcmTake,music:PcmTake,offset:number):MixSpaceReport{
 const vn=length(voice),mn=length(music);
 if(!Number.isFinite(offset)||offset<0||offset>180)throw Error("Inicio vocal inválido.");
 const result:MixSpaceReport={status:"insufficient",activeWindows:0,midOverlap:0,lowOverlap:0,eq:flat()};
 const start=Math.round(offset*SR),n=Math.min(vn,mn-start);
 if(n<3*HOP)return result;
 const cutoffs=[180,500,1200,4200],alpha=cutoffs.map(f=>1-Math.exp(-2*Math.PI*f/SR));
 function scanner(t:PcmTake){
  const state=t.channels.map(()=>[0,0,0,0]);
  return (first:number,last:number)=>{
   let total=0,low=0,mid=0;
   for(let c=0;c<t.channels.length;c++){const a=t.channels[c],z=state[c];for(let i=first;i<last;i++){
    const x=a[i];if(!Number.isFinite(x))throw Error("Muestra de mezcla inválida.");
    for(let j=0;j<4;j++)z[j]+=alpha[j]*(x-z[j]);
    total+=x*x;low+=(z[1]-z[0])**2;mid+=(z[3]-z[2])**2;
   }}
   const count=(last-first)*t.channels.length;return {total:total/count,low:low/count,mid:mid/count};
  };
 }
 const scanV=scanner(voice),scanM=scanner(music),windows:{v:ReturnType<typeof scanV>;m:ReturnType<typeof scanM>}[]=[];
 for(let i=0;i+HOP<=n;i+=HOP)windows.push({v:scanV(i,i+HOP),m:scanM(start+i,start+i+HOP)});
 const high=Math.max(...windows.map(w=>w.v.total)),threshold=Math.max(1e-5,high*.08);
 const active=windows.filter(w=>w.v.total>=threshold);
 result.activeWindows=active.length;if(active.length<3)return result;
 const overlap=(band:"mid"|"low")=>active.filter(({v,m})=>m.total>=1e-5&&v[band]/v.total>=.075&&m[band]/m.total>=.075&&m[band]>=v[band]*.12).length/active.length;
 result.midOverlap=overlap("mid");result.lowOverlap=overlap("low");
 const cut=(risk:number)=>risk>=.6?-2:risk>=.35?-1:0;
 result.eq={...flat(),mid:cut(result.midOverlap),midHz:2400,midQ:.8,low:cut(result.lowOverlap)*.75,lowHz:320,lowQ:.8};
 result.status=result.eq.mid||result.eq.low?"adjusted":"clear";
 return result;
}
