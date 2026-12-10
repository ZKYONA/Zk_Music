import {decodeEditAudio,type EditedAudio} from "./editClient";
import {wav24,analyzePcm,pcmStats} from "./pcm";
async function runEmbedded(pcm:Float32Array):Promise<Float32Array>{
 const worker=new Worker(new URL("./neural-voice.worker.ts",import.meta.url),{type:"module"});
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>finish(Error("Tiempo de limpieza neuronal excedido.")),60000);
 function finish(e?:Error,out?:Float32Array){clearTimeout(timer);worker.terminate();if(e)reject(e);else resolve(out!);}
 worker.onmessage=e=>e.data?.ok&&e.data.out instanceof Float32Array?finish(undefined,e.data.out):finish(Error(e.data?.error??"Limpieza neuronal fallida."));
 worker.onerror=()=>finish(Error("No se pudo cargar el modelo integrado."));worker.onmessageerror=()=>finish(Error("Error de comunicación con el modelo."));
 const copy=pcm.slice();try{worker.postMessage(copy,[copy.buffer]);}catch(e){finish(e instanceof Error?e:Error(String(e)));}
 });
}
export async function neuralClean(blob:Blob,engine:"embedded"|"external"="embedded"):Promise<EditedAudio>{
 const take=await decodeEditAudio(blob),n=take.channels[0].length;
 if(take.channels.length!==1||n/take.sampleRate<.25||n/take.sampleRate>30)throw Error("Neural Voice admite voz mono aislada de 0,25 a 30 s.");
 const frames=Math.round(n/take.sampleRate*48000),context=new OfflineAudioContext(1,frames,48000),buffer=context.createBuffer(1,n,take.sampleRate);
 buffer.getChannelData(0).set(take.channels[0]);const node=context.createBufferSource();node.buffer=buffer;node.connect(context.destination);node.start();
 const pcm=(await context.startRendering()).getChannelData(0);
 for(let i=0;i<frames;i++)pcm[i]=Math.max(-1,Math.min(1,Number.isFinite(pcm[i])?pcm[i]:0));
 if(engine==="embedded"){const out=await runEmbedded(pcm);if(out.length!==frames)throw Error("Duración incompatible.");const clean={sampleRate:48000,channels:[out]};return {blob:new Blob([wav24(clean)],{type:"audio/wav"}),analysis:analyzePcm(clean),stats:pcmStats(clean)};}
 const input=new ArrayBuffer(frames*4),view=new DataView(input);
 for(let i=0;i<frames;i++)view.setFloat32(i*4,Math.max(-1,Math.min(1,Number.isFinite(pcm[i])?pcm[i]:0)),true);
 const response=await fetch("/api/neural-voice",{method:"POST",headers:{"Content-Type":"application/octet-stream"},body:input,signal:AbortSignal.timeout(55000)});
 if(!response.ok){let message="Motor neuronal local no disponible.";try{const data=await response.json();if(typeof data.error==="string")message=data.error;}catch{}throw Error(message);}
 const raw=await response.arrayBuffer();if(raw.byteLength!==input.byteLength)throw Error("Duración de salida incompatible.");
 const v=new DataView(raw),out=new Float32Array(frames);
 for(let i=0;i<frames;i++){const x=v.getFloat32(i*4,true);if(!Number.isFinite(x)||Math.abs(x)>1)throw Error("Salida neuronal inválida.");out[i]=x;}
 const clean={sampleRate:48000,channels:[out]};
 return {blob:new Blob([wav24(clean)],{type:"audio/wav"}),analysis:analyzePcm(clean),stats:pcmStats(clean)};
}
