import {REFERENCE_SECONDS,type ReferenceMetrics} from "./referenceMatch";
export async function measureReference(blob:Blob,start:number,reference=false):Promise<ReferenceMetrics>{
 if(!Number.isFinite(start)||start<0||start>300||!blob.size||blob.size>(reference?64:128)*1024*1024)throw Error("Archivo o posición inválida (referencia máx. 64 MiB).");
 const context=new OfflineAudioContext(2,1,48000),b=await context.decodeAudioData(await blob.arrayBuffer());
 if(b.numberOfChannels<1||b.numberOfChannels>2||b.duration>300.001||b.length*b.numberOfChannels*4>128*1024*1024)throw Error("Audio mono/estéreo de hasta 5 minutos y 128 MiB PCM.");
 const first=Math.round(start*48000),last=Math.min(b.length,first+REFERENCE_SECONDS*48000);
 if(last-first<19200)throw Error("Elige una posición con al menos 0,4 segundos de audio.");
 const channels=Array.from({length:b.numberOfChannels},(_,c)=>b.getChannelData(c).slice(first,last));
 const worker=new Worker(new URL("./reference.worker.ts",import.meta.url),{type:"module"});
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>finish(Error("Tiempo de análisis excedido.")),45000);function finish(err?:Error,value?:ReferenceMetrics){clearTimeout(timer);worker.terminate();if(err)reject(err);else resolve(value!);}
 worker.onmessage=e=>e.data?.ok?finish(undefined,e.data.metrics):finish(Error(e.data?.error??"Análisis fallido."));worker.onerror=()=>finish(Error("Falló el analizador."));worker.onmessageerror=()=>finish(Error("Falló la comunicación del analizador."));try{worker.postMessage({sampleRate:48000,channels},channels.map(c=>c.buffer));}catch(e){finish(e instanceof Error?e:Error(String(e)));}});
}
