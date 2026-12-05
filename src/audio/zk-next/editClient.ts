import {type EditOptions} from "./pcm";
export interface EditedAudio { blob:Blob; analysis:{duration:number;peaks:number[]}; stats:{peakDb:number;rmsDb:number;duration:number} }
export async function editAudio(blob:Blob, options:EditOptions):Promise<EditedAudio>{
  if(blob.size>128*1024*1024)throw new Error("El archivo supera los 128 MiB.");
  // Read the original WAV sample rate rather than resampling it at the hardware rate.
  const header=new DataView(await blob.slice(0,44).arrayBuffer());
  const isWav=header.byteLength>=44&&header.getUint32(0)===0x52494646&&header.getUint32(8)===0x57415645&&header.getUint32(12)===0x666d7420;
  const rate=isWav?header.getUint32(24,true):48000;
  const context=new OfflineAudioContext(1,1,Math.max(8000,Math.min(96000,rate)));
  const buffer=await context.decodeAudioData(await blob.arrayBuffer());
  const count=Math.min(2,buffer.numberOfChannels);
  if(buffer.length*count*4>128*1024*1024)throw new Error("El audio decodificado supera los 128 MiB.");
  const channels=Array.from({length:count},(_,c)=>new Float32Array(buffer.getChannelData(c)));
  const worker=new Worker(new URL("./editor.worker.ts",import.meta.url),{type:"module"});
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>finish(new Error("La edición excedió el tiempo límite.")),60000);
    function finish(error?:Error,result?:EditedAudio){clearTimeout(timeout);worker.terminate();if(error)reject(error);else resolve(result!);}
    worker.onmessage=event=>{
      const d=event.data;
      if(!d.ok){finish(new Error(d.error));return;}
      finish(undefined,{blob:new Blob([d.wav],{type:"audio/wav"}),analysis:d.analysis,stats:d.stats});
    };
    worker.onerror=()=>finish(new Error("No se pudo procesar la edición."));
    try{worker.postMessage({take:{sampleRate:buffer.sampleRate,channels},options},channels.map(c=>c.buffer));}
    catch(error){finish(error instanceof Error?error:new Error(String(error)));}
  });
}
