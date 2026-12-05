import {wavBlob,attenuatePeak,analyzePcm,type PcmTake} from "./pcm";
export interface CaptureExport {blob:Blob;analysis:{duration:number;peaks:number[]}}
/** Keep PCM in the caller until encoding succeeds; a worker failure cannot destroy the take. */
export async function exportCapture(take:PcmTake,dry:boolean):Promise<CaptureExport>{
 // Avoid a second full PCM copy for long takes on memory-constrained devices.
 const fallback=()=>{const normalized=dry?take:attenuatePeak(take,-1);return {blob:wavBlob(normalized),analysis:analyzePcm(normalized)};};
 const bytes=take.channels.reduce((sum,c)=>sum+c.byteLength,0);
 if(bytes>48*1024*1024)return fallback();
 try{
  return await new Promise<CaptureExport>((resolve,reject)=>{
   const worker=new Worker(new URL("./capture-export.worker.ts",import.meta.url),{type:"module"});
   const timer=setTimeout(()=>finish(new Error("Tiempo de exportación excedido.")),45000);
   function finish(error?:Error,result?:CaptureExport){clearTimeout(timer);worker.terminate();if(error)reject(error);else resolve(result!);}
   worker.onmessage=e=>{try{if(!e.data?.ok||!(e.data.wav instanceof ArrayBuffer)||!Number.isFinite(e.data.analysis?.duration)||!Array.isArray(e.data.analysis?.peaks))throw new Error(e.data?.error??"Respuesta del codificador inválida.");finish(undefined,{blob:new Blob([e.data.wav],{type:"audio/wav"}),analysis:e.data.analysis});}catch(error){finish(error instanceof Error?error:new Error(String(error)));}};
   worker.onerror=()=>finish(new Error("Falló el codificador."));
   worker.onmessageerror=()=>finish(new Error("Falló la comunicación del codificador."));
   // Structured clone, not transfer: fallback retains the input if the worker fails.
   try{worker.postMessage({take,dry});}catch(e){finish(e instanceof Error?e:new Error(String(e)));}
  });
 }catch{return fallback();}
}
