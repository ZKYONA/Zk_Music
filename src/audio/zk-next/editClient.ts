import type {VocalReport} from "./vocalAssistant";
import {readPcmWav} from "./wavReader";
import {type EditOptions} from "./pcm";
export interface EditedAudio { blob:Blob; analysis:{duration:number;peaks:number[]}; stats:{peakDb:number;rmsDb:number;duration:number};vocalReport?:VocalReport }
export async function decodeEditAudio(blob:Blob){
  if(blob.size>128*1024*1024)throw new Error("El archivo supera los 128 MiB.");
  const input=await blob.arrayBuffer();
  let take=readPcmWav(input);
  if(!take){
    // Compressed/unsupported sources retain the browser decoder path.
    const header=new DataView(input);
    const isWav=header.byteLength>=44&&header.getUint32(0)===0x52494646&&header.getUint32(8)===0x57415645&&header.getUint32(12)===0x666d7420;
    const rate=isWav?header.getUint32(24,true):48000;
    const context=new OfflineAudioContext(1,1,Math.max(8000,Math.min(96000,rate)));
    const buffer=await context.decodeAudioData(input);
    const count=Math.min(2,buffer.numberOfChannels);
    if(buffer.length*count*4>128*1024*1024)throw new Error("El audio decodificado supera los 128 MiB.");
    take={sampleRate:buffer.sampleRate,channels:Array.from({length:count},(_,c)=>new Float32Array(buffer.getChannelData(c)))};
  }
  return take;
}
export async function editAudio(blob:Blob, options:EditOptions):Promise<EditedAudio>{
  const pcm=await decodeEditAudio(blob);
  const worker=new Worker(new URL("./editor.worker.ts",import.meta.url),{type:"module"});
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>finish(new Error("La edición excedió el tiempo límite.")),60000);
    function finish(error?:Error,result?:EditedAudio){clearTimeout(timeout);worker.terminate();if(error)reject(error);else resolve(result!);}
    worker.onmessage=event=>{
      const d=event.data;
      if(!d.ok){finish(new Error(d.error));return;}
      finish(undefined,{blob:new Blob([d.wav],{type:"audio/wav"}),analysis:d.analysis,stats:d.stats,vocalReport:d.vocalReport});
    };
    worker.onerror=()=>finish(new Error("No se pudo procesar la edición."));
    worker.onmessageerror=()=>finish(new Error("Falló la comunicación con el editor."));
    try{worker.postMessage({take:pcm,options},pcm.channels.map(c=>c.buffer as ArrayBuffer));}
    catch(error){finish(error instanceof Error?error:new Error(String(error)));}
  });
}

export async function analyzeTakePitch(blob:Blob):Promise<import("./vocalPitch").PitchRegion[]>{
 const take=await decodeEditAudio(blob);const worker=new Worker(new URL("./vocal-pitch.worker.ts",import.meta.url),{type:"module"});
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>finish(new Error("Tiempo de análisis excedido.")),60000);function finish(e?:Error,notes?:import("./vocalPitch").PitchRegion[]){clearTimeout(timer);worker.terminate();if(e)reject(e);else resolve(notes!);}
 worker.onmessage=e=>e.data?.ok?finish(undefined,e.data.notes):finish(new Error(e.data?.error??"Análisis fallido."));worker.onerror=()=>finish(new Error("No se pudo analizar la afinación."));worker.onmessageerror=()=>finish(new Error("Falló la comunicación."));try{worker.postMessage(take,take.channels.map(c=>c.buffer as ArrayBuffer));}catch(e){finish(e instanceof Error?e:new Error(String(e)));}});
}
