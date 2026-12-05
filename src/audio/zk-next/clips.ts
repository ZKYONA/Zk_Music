export interface ClipTiming {duration:number;offset:number;trimStart?:number;trimEnd?:number}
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
 return [{...clip,trimEnd:cut},{...clip,id:newId,name:clip.name+" · B",trimStart:cut,offset:at}];
}
