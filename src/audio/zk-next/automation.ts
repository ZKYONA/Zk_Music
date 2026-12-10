/** Clip-relative linear amplitude automation. Position 0..1; gain 0..1.5. */
export interface GainPoint {position:number;gain:number}
export const FLAT_AUTOMATION:GainPoint[]=[{position:0,gain:1},{position:1,gain:1}];
export function validateAutomation(points:unknown):points is GainPoint[]{
 if(!Array.isArray(points)||points.length<2||points.length>32)return false;
 let previous=-1;
 for(const p of points){if(!p||typeof p!=="object"||!Number.isFinite(p.position)||!Number.isFinite(p.gain)||p.position<0||p.position>1||p.position<=previous||p.gain<0||p.gain>1.5)return false;previous=p.position;}
 return points[0].position===0&&points[points.length-1].position===1;
}
export function automationAt(points:GainPoint[],position:number):number{
 if(position<=0)return points[0].gain;
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];if(position<=b.position)return a.gain+(b.gain-a.gain)*(position-a.position)/(b.position-a.position);}
 return points[points.length-1].gain;
}
export function applyAutomation(channels:Float32Array[],points:GainPoint[]|undefined):void{
 if(!points)return;
 if(!validateAutomation(points))throw new Error("Automatización inválida.");
 const length=channels[0]?.length??0;
 for(let i=0,segment=1;i<length;i++){
  const position=i/length;
  while(segment<points.length-1&&position>points[segment].position)segment++;
  const a=points[segment-1],b=points[segment],gain=a.gain+(b.gain-a.gain)*(position-a.position)/(b.position-a.position);
  for(const c of channels)c[i]*=gain;
 }
}
export function sliceAutomation(points:GainPoint[],start:number,end:number):GainPoint[]{
 if(!validateAutomation(points)||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>1||end<=start)throw new Error("Intervalo de automatización inválido.");
 return [{position:0,gain:automationAt(points,start)},...points.filter(p=>p.position>start&&p.position<end).map(p=>({position:(p.position-start)/(end-start),gain:p.gain})),{position:1,gain:automationAt(points,end)}];
}
export function insertAutomationPoint(points:GainPoint[]):GainPoint[]{
 if(!validateAutomation(points)||points.length>=32)return points;
 let index=1;for(let i=2;i<points.length;i++)if(points[i].position-points[i-1].position>points[index].position-points[index-1].position)index=i;
 const position=(points[index-1].position+points[index].position)/2;
 if(position===points[index-1].position||position===points[index].position)return points;
 return [...points.slice(0,index),{position,gain:automationAt(points,position)},...points.slice(index)];
}
