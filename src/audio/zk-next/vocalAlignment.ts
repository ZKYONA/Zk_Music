import type {PcmTake} from "./pcm";
import type {CompCandidate} from "./compComparison";
export interface AlignmentReport{status:"suggested"|"aligned"|"uncertain";offsetMs:number|null;correlation:number|null;reason:string}
/** Match short-time amplitude contours, not waveform phase or words.
 * Positive offset means the second phrase occurs later; move its selection
 * start/end later by that amount. Fixed 10 ms grid, +/- 150 ms search. */
export function estimateVocalAlignment(sources:[PcmTake,PcmTake],ranges:[CompCandidate,CompCandidate]):AlignmentReport{
 const sr=sources[0].sampleRate;
 if(!Number.isInteger(sr)||sr<8000||sr>96000||sources.some(s=>s.sampleRate!==sr||s.channels.length!==1||!(s.channels[0] instanceof Float32Array)||s.channels[0].length>sr*180+1))throw Error("Alineación requiere WAV mono de igual frecuencia.");
 const hop=Math.round(sr*.01),limit=15;
 const uncertain=(reason:string,correlation:number|null=null):AlignmentReport=>({status:"uncertain",offsetMs:null,correlation,reason});
 const envelopes=sources.map((s,i)=>{
  const r=ranges[i],first=Math.round(r.start*sr),end=Math.round(r.end*sr);
  if(!Number.isFinite(r.start)||!Number.isFinite(r.end)||first<0||end> s.channels[0].length||end-first<sr*.5||end-first>sr*30)throw Error("Selecciona intervalos de 0,5 a 30 segundos.");
  const out:number[]=[];
  for(let at=first;at+hop<=end;at+=hop){
   let sum=0;for(let k=at;k<at+hop;k++){const x=s.channels[0][k];if(!Number.isFinite(x))throw Error("Muestra inválida.");sum+=x*x;}
   out.push(Math.sqrt(sum/hop));
  }
  const peak=Math.max(...out);
  if(peak<.005)return [];
  // Compress amplitude differences while retaining pauses and attacks.
  return out.map(x=>Math.sqrt(x/peak));
 });
 const [a,b]=envelopes,n=Math.min(a.length,b.length);
 if(n<120||Math.abs(a.length-b.length)>10)return uncertain("Se requiere al menos 1,2 s de señal y duraciones similares.");
 const correlation=(lag:number,from:number,to:number)=>{
  let sx=0,sy=0,xx=0,yy=0,xy=0;const count=to-from;
  for(let i=from;i<to;i++){const x=a[i],y=b[i+lag];sx+=x;sy+=y;xx+=x*x;yy+=y*y;xy+=x*y;}
  const vx=xx-sx*sx/count,vy=yy-sy*sy/count;
  return vx/count<.012||vy/count<.012?null:Math.max(-1,Math.min(1,(xy-sx*sy/count)/Math.sqrt(vx*vy)));
 };
 const rank=(from:number,to:number)=>Array.from({length:31},(_,i)=>({lag:i-limit,score:correlation(i-limit,from,to)})).filter((x):x is {lag:number;score:number}=>x.score!==null).sort((x,y)=>y.score-x.score||Math.abs(x.lag)-Math.abs(y.lag));
 const scores=rank(limit,n-limit),best=scores[0];
 if(!best||best.score<.78)return uncertain("Los contornos de energía no coinciden con suficiente claridad.",best?.score??null);
 if(Math.abs(best.lag)===limit)return uncertain("El mejor resultado está en el límite de búsqueda. Revisa los intervalos.",best.score);
 const rival=scores.find(s=>Math.abs(s.lag-best.lag)>=4);
 if(rival&&best.score-rival.score<.08)return uncertain("Hay varios desfases plausibles. No se recomienda un ajuste.",best.score);
 const mid=Math.floor(n/2),first=rank(limit,mid)[0],last=rank(mid,n-limit)[0];
 if(!first||!last||first.score<.65||last.score<.65||Math.abs(first.lag-best.lag)>2||Math.abs(last.lag-best.lag)>2)return uncertain("El desfase no es estable a lo largo de la frase.",best.score);
 const offsetMs=best.lag*hop/sr*1000;
 return {status:Math.abs(offsetMs)<=10?"aligned":"suggested",offsetMs,correlation:best.score,reason:Math.abs(offsetMs)<=10?"No se observa un desfase global relevante.":"Desfase global estimado por actividad. Revisa la escucha antes de aplicar."};
}
