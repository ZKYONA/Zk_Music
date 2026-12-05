export interface ClipTiming {duration:number;offset:number;trimStart?:number;trimEnd?:number;fadeIn?:number;fadeOut?:number}
export function clipLength(clip:ClipTiming):number{return Math.max(0,(clip.trimEnd??clip.duration)-(clip.trimStart??0));}
export function clipRange(clip:ClipTiming,actualDuration:number,sampleRate:number){
 const first=Math.max(0,Math.min(Math.round(actualDuration*sampleRate),Math.round((clip.trimStart??0)*sampleRate)));
 const last=Math.max(first,Math.min(Math.round(actualDuration*sampleRate),Math.round((clip.trimEnd??actualDuration)*sampleRate)));
 if(last<=first)throw new Error("El recorte de la pista está vacío.");
 return {first,last,length:(last-first)/sampleRate};
}
export function splitClip<T extends ClipTiming & {id:string;name:string}>(clip:T,at:number,newId:string):[T,T]{
 const relative=at-clip.offset,start=clip.trimStart??0,end=clip.trimEnd??clip.duration;
 if(!Number.isFinite(at)||relative<.01||relative>end-start-.01)throw new Error("Sitúa el cursor dentro del clip (mínimo 10 ms a cada lado).");
 const cut=start+relative;
 return [{...clip,trimEnd:cut,...(clip.fadeOut===undefined?{}:{fadeOut:0})},{...clip,id:newId,name:clip.name+" · B",trimStart:cut,offset:at,...(clip.fadeIn===undefined?{}:{fadeIn:0})}];
}

/** Linear amplitude ramps. If fades overlap, proportionally shorten both to fit. */
export function fadeEnvelope(length:number,fadeIn=0,fadeOut=0):{time:number;value:number}[]{
 if(!Number.isFinite(length)||length<=0||![fadeIn,fadeOut].every(x=>Number.isFinite(x)&&x>=0&&x<=5))throw new Error("Fundido inválido.");
 const scale=Math.min(1,length/Math.max(length,fadeIn+fadeOut)),a=fadeIn*scale,b=fadeOut*scale;
 const points=[{time:0,value:a>0?0:1}];
 if(a>0)points.push({time:a,value:1});
 if(b>0&&length-b>a)points.push({time:length-b,value:1});
 if(length>points[points.length-1].time)points.push({time:length,value:b>0?0:1});
 return points;
}
export function envelopeAt(points:{time:number;value:number}[],time:number):number{
 if(time<=0)return points[0].value;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  if(time<=b.time)return a.value+(b.value-a.value)*(time-a.time)/(b.time-a.time);
 }
 return points[points.length-1].value;
}
export function applyClipFades(channels:Float32Array[],sampleRate:number,fadeIn=0,fadeOut=0):void{
 if(!fadeIn&&!fadeOut)return;
 const points=fadeEnvelope(channels[0].length/sampleRate,fadeIn,fadeOut);
 for(const channel of channels)for(let i=0;i<channel.length;i++)channel[i]*=envelopeAt(points,i/sampleRate);
}

/** Shared export length, including silent tracks and one frame of rounding headroom. */
export function exportTimelineFrames(seconds:number,sampleRate=48000):number{
 if(!Number.isFinite(seconds)||seconds<=0||seconds>300+1e-9||!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000)throw new Error("Duración de exportación inválida.");
 return Math.ceil(Math.min(300,seconds)*sampleRate)+1;
}
