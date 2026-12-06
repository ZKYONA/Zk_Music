import {decodeEditAudio} from "./editClient";
import {loadInstruments} from "./instrumentLoader";
import {loadDrums} from "./drumLoader";
import {beatPalette,type BeatGenre,type BeatMood} from "./beatAssistant";
import type {VocalKey} from "./voiceProducer";
import type {EditedAudio} from "./editClient";
export interface VoiceProduction{key:VocalKey;estimated:VocalKey;regions:number;corrected:number;voice:EditedAudio;beat:EditedAudio}
export async function produceFromVoice(blob:Blob,bpm:number,genre:BeatGenre,mood:BeatMood,strength:number,seed:number,key?:VocalKey):Promise<VoiceProduction>{
 if(blob.size>32*1024*1024)throw Error("Archivo vocal de hasta 32 MiB.");
 const pcm=await decodeEditAudio(blob),duration=pcm.channels[0].length/pcm.sampleRate;if(duration<.25||duration>60)throw Error("La producción automática admite hasta 60 segundos de voz aislada.");
 // Resample to the mixer rate and collapse to mono to keep the local memory budget predictable.
 const ctx=new OfflineAudioContext(1,Math.round(duration*48000),48000),buffer=ctx.createBuffer(pcm.channels.length,pcm.channels[0].length,pcm.sampleRate);
 pcm.channels.forEach((c,i)=>buffer.getChannelData(i).set(c));const source=ctx.createBufferSource();source.buffer=buffer;source.connect(ctx.destination);source.start();
 const mono=(await ctx.startRendering()).getChannelData(0).slice(),palette=beatPalette(genre,mood),banks=await loadInstruments([palette.instrument,palette.layer]),drums=await loadDrums(palette.drumKit);
 const worker=new Worker(new URL("./voice-producer.worker.ts",import.meta.url),{type:"module"});
 return new Promise((resolve,reject)=>{const timeout=setTimeout(()=>finish(Error("La producción excedió el tiempo límite.")),120000);function finish(e?:Error,value?:VoiceProduction){clearTimeout(timeout);worker.terminate();if(e)reject(e);else resolve(value!);}
 worker.onmessage=e=>{const d=e.data;if(!d?.ok){finish(Error(d?.error??"Producción fallida."));return;}const audio=(x:{wav:ArrayBuffer;analysis:EditedAudio["analysis"];stats:EditedAudio["stats"]}):EditedAudio=>({blob:new Blob([x.wav],{type:"audio/wav"}),analysis:x.analysis,stats:x.stats});finish(undefined,{key:d.key,estimated:d.estimated,regions:d.regions,corrected:d.corrected,voice:audio(d.voice),beat:audio(d.beat)});};worker.onerror=()=>finish(Error("No se pudo producir la canción."));worker.onmessageerror=()=>finish(Error("Error de comunicación con el productor."));try{worker.postMessage({take:{sampleRate:48000,channels:[mono]},bpm,genre,mood,strength,banks,drums,seed,key},[mono.buffer]);}catch(e){finish(e instanceof Error?e:Error(String(e)));}});
}
