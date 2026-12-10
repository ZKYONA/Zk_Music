import {decodeNativeClip} from "./nativeClip";
import type {StudioTrack} from "./mixClient";
import {clipRange,exportTimelineFrames} from "./clips";
export async function exportStem(track:StudioTrack,totalSeconds:number):Promise<Blob>{
 if(!Number.isFinite(totalSeconds)||totalSeconds<=0||totalSeconds>300.0001||track.blob.size>128*1024*1024)throw new Error("Proyecto demasiado grande.");
 let take=await decodeNativeClip(track.blob,track);
 if(!take){
  const ctx=new OfflineAudioContext(2,1,48000),b=await ctx.decodeAudioData(await track.blob.arrayBuffer());
  if(b.length*b.numberOfChannels*4>128*1024*1024)throw new Error("Audio decodificado demasiado grande.");
  const range=clipRange(track,b.duration,b.sampleRate);
  take={sampleRate:b.sampleRate,channels:Array.from({length:Math.min(2,b.numberOfChannels)},(_,c)=>b.getChannelData(c).slice(range.first,range.last))};
 }
 const offset=Math.round(track.offset*48000),total=exportTimelineFrames(totalSeconds),channels=take.channels;
 if(offset+channels[0].length>total)throw new Error("La duración del audio no coincide con el proyecto.");
 const worker=new Worker(new URL("./stem.worker.ts",import.meta.url),{type:"module"});
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>finish(new Error("Exportación de pista excedió el tiempo límite.")),60000);
  function finish(error?:Error,blob?:Blob){clearTimeout(timer);worker.terminate();if(error)reject(error);else resolve(blob!);}
  worker.onmessage=e=>{if(!e.data?.ok||!(e.data.wav instanceof ArrayBuffer)){finish(new Error(e.data?.error??"Respuesta inválida."));return;}finish(undefined,new Blob([e.data.wav],{type:"audio/wav"}));};
  worker.onerror=()=>finish(new Error("No se pudo exportar la pista."));
  worker.onmessageerror=()=>finish(new Error("Falló la comunicación de exportación."));
  try{worker.postMessage({take,offset,total,fadeIn:track.fadeIn,fadeOut:track.fadeOut},channels.map(c=>c.buffer));}
  catch(e){finish(e instanceof Error?e:new Error(String(e)));}
 });
}
