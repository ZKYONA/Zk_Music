import type {PcmTake} from "./pcm";
import type {GainPoint} from "./automation";
export interface VocalRidePlan{points:GainPoint[];phrases:number;adjusted:number;maxAdjustmentDb:number}
/** Ride separated energy islands, not individual words or musical intent.
 * Attenuation only; preserve quieter phrases and avoid raising room noise.
 * Bounded by the editor's 32-point limit. */
export function planVocalRide(take:PcmTake):VocalRidePlan{
 const sr=take.sampleRate,n=take.channels[0]?.length??0;
 if(sr!==48000||!n||n>sr*180||take.channels.length!==1||!(take.channels[0] instanceof Float32Array))throw Error("Voz incompatible.");
 const neutral:VocalRidePlan={points:[{position:0,gain:1},{position:1,gain:1}],phrases:0,adjusted:0,maxAdjustmentDb:0};
 const hop=2400,x=take.channels[0],levels:number[]=[];
 for(let i=0;i<n;i+=hop){let sum=0;const end=Math.min(n,i+hop);for(let j=i;j<end;j++){if(!Number.isFinite(x[j]))return neutral;sum+=x[j]*x[j];}levels.push(Math.sqrt(sum/(end-i)));}
 const peak=Math.max(...levels);if(peak<.012)return neutral;
 const threshold=Math.max(.0025,peak*.06),regions:{start:number;end:number;db:number;cut:number}[]=[];
 let first=-1,last=-1;
 const finish=()=>{
  if(first<0||last-first<5)return;
  const active=levels.slice(first,last+1).filter(v=>v>=threshold).sort((a,b)=>a-b);
  if(active.length<5)return;
  regions.push({start:first*hop,end:Math.min(n,(last+1)*hop),db:20*Math.log10(active[Math.floor((active.length-1)*.6)]),cut:0});
 };
 for(let i=0;i<levels.length;i++)if(levels[i]>=threshold){if(first<0||i-last>4){finish();first=i;}last=i;}
 finish();
 neutral.phrases=regions.length;if(regions.length<3)return neutral;
 const dbs=regions.map(r=>r.db).sort((a,b)=>a-b),ref=dbs[Math.floor((dbs.length-1)*.5)];
 if(ref< -45)return neutral;
 for(const r of regions)r.cut=Math.min(3,Math.max(0,(r.db-ref-3)*.55));
 const selected=regions.filter(r=>r.cut>=.5).sort((a,b)=>b.cut-a.cut||a.start-b.start).slice(0,7).sort((a,b)=>a.start-b.start);
 if(!selected.length)return neutral;
 const points:GainPoint[]=[{position:0,gain:1}],ramp=3840;
 const add=(frame:number,gain:number)=>{
  const position=frame/n,last=points[points.length-1];
  if(position===last.position){last.gain=gain;return;}
  if(position>last.position)points.push({position,gain});
 };
 for(const r of selected){
  const gain=10**(-r.cut/20),start=Math.max(0,r.start-ramp),end=Math.min(n,r.end+ramp);
  add(start,1);add(r.start,gain);add(r.end,gain);if(end>r.end)add(end,1);
 }
 if(points.at(-1)!.position<1)add(n,1);
 return {points,phrases:regions.length,adjusted:selected.length,maxAdjustmentDb:Math.max(...selected.map(r=>r.cut))};
}
