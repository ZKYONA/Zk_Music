import {estimateVocalAlignment,type AlignmentReport} from "./vocalAlignment";
import {compareVocalFragments,type CompCandidate,type CompComparison} from "./compComparison";
import type {PcmTake} from "./pcm";
import {readPcmWav} from "./wavReader";
import {COMP_MAX_SOURCE_BYTES,COMP_MAX_SEGMENTS,type CompSegment} from "./vocalComp";
import type {CaptureExport} from "./captureExport";
export async function composeVocalTakes(blobs:Blob[],segments:CompSegment[],fadeMs:number):Promise<CaptureExport>{
 if(blobs.length<2||blobs.length>8||segments.length<2||segments.length>COMP_MAX_SEGMENTS||blobs.reduce((n,b)=>n+b.size,0)>COMP_MAX_SOURCE_BYTES*.75)throw Error("Selecciona entre 2 y 8 tomas WAV dentro del límite de memoria.");
 const sources:PcmTake[]=[];let bytes=0;
 for(const b of blobs){
  const pcm=readPcmWav(await b.arrayBuffer());
  if(!pcm||pcm.channels.length!==1)throw Error("Comping requiere grabaciones directas WAV mono.");
  bytes+=pcm.channels[0].byteLength;if(bytes>COMP_MAX_SOURCE_BYTES)throw Error("Las tomas superan el límite de memoria.");
  sources.push(pcm);
 }
 const worker=new Worker(new URL("./vocal-comp.worker.ts",import.meta.url),{type:"module"});
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>finish(Error("Tiempo de comping excedido.")),60000);
  function finish(error?:Error,result?:CaptureExport){clearTimeout(timer);worker.terminate();if(error)reject(error);else resolve(result!);}
  worker.onmessage=e=>{const d=e.data;if(!d?.ok||!(d.wav instanceof ArrayBuffer)){finish(Error(d?.error??"No se pudo componer la toma."));return;}finish(undefined,{blob:new Blob([d.wav],{type:"audio/wav"}),analysis:d.analysis});};
  worker.onerror=()=>finish(Error("Falló el procesador de comping."));worker.onmessageerror=()=>finish(Error("Falló la comunicación de comping."));
  try{worker.postMessage({sources,segments,fadeMs},sources.flatMap(s=>s.channels.map(c=>c.buffer as ArrayBuffer)));}catch(e){finish(e instanceof Error?e:Error(String(e)));}
 });
}

/** Small comparison of two selected phrases; decoding is bounded by the
 * same source budget as comping. No new WAV or project is written. */
async function decodePair(blobs:[Blob,Blob]):Promise<[PcmTake,PcmTake]>{
 if(blobs[0]===blobs[1])throw Error("Elige dos grabaciones distintas.");
 if(blobs.reduce((n,b)=>n+b.size,0)>COMP_MAX_SOURCE_BYTES*.75)throw Error("Las tomas superan el límite de memoria.");
 const sources:PcmTake[]=[];let bytes=0;
 for(const blob of blobs){
  const pcm=readPcmWav(await blob.arrayBuffer());
  if(!pcm||pcm.channels.length!==1)throw Error("La comparación requiere WAV mono.");
  bytes+=pcm.channels[0].byteLength;if(bytes>COMP_MAX_SOURCE_BYTES)throw Error("Las tomas superan el límite de memoria.");
  sources.push(pcm);
 }
 return [sources[0],sources[1]];
}

export async function compareVocalTakes(blobs:[Blob,Blob],ranges:[CompCandidate,CompCandidate]):Promise<CompComparison>{
 return compareVocalFragments(await decodePair(blobs),ranges);
}
export async function alignVocalTakes(blobs:[Blob,Blob],ranges:[CompCandidate,CompCandidate]):Promise<AlignmentReport>{
 return estimateVocalAlignment(await decodePair(blobs),ranges);
}
