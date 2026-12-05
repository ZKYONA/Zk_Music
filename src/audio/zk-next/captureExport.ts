import {wavBlob,attenuatePeak,analyzePcm,type PcmTake} from "./pcm";
export interface CaptureExport {blob:Blob;analysis:{duration:number;peaks:number[]}}
/** Keep PCM in the caller until encoding succeeds; a worker failure cannot destroy the take. */
export async function exportCapture(take:PcmTake,dry:boolean):Promise<CaptureExport>{
 const fallback=()=>{const normalized=dry?take:attenuatePeak(take,-1);return {blob:wavBlob(normalized),analysis:analyzePcm(normalized)};};
 try{
  return await new Promise<CaptureExport>((resolve,reject)=>{
   const worker=new Worker(new URL("./capture-export.worker.ts",import.meta.url),{type:"module"});
   const timer=setTimeout(()=>finish(new Error("Tiempo de exportación excedido.")),45000);
   function finish(error?:Error,result?:CaptureExport){clearTimeout(timer);worker.terminate();if(error)reject(error);else resolve(result!);}
   worker.onmessage=e=>{if(!e.data.ok){finish(new Error(e.data.error));return;}finish(undefined,{blob:new Blob([e.data.wav],{type:"audio/wav"}),analysis:e.data.analysis});};
   worker.onerror=()=>finish(new Error("Falló el codificador."));
   worker.onmessageerror=()=>finish(new Error("Falló la comunicación del codificador."));
   // Structured clone, not transfer: fallback retains the input if the worker fails.
   try{worker.postMessage({take,dry});}catch(e){finish(e instanceof Error?e:new Error(String(e)));}
  });
 }catch{return fallback();}
}
