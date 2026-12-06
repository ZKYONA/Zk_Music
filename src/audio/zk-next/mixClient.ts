import {audibleTracks,groupGainDb,type Group,type GroupMixer} from "./groupMixer.ts";
import {MAX_TRACKS,MAX_PROJECT_BYTES,MAX_PCM_BYTES} from "./studioLimits.ts";
import type {TrackFx} from "./track-fx.worklet.js";
import type {GainPoint} from "./automation";
import type {TrackCompressor} from "./track-compressor.worklet.js";
import type {TrackEq} from "./trackEq";
import {clipRange,applyClipFades,clipLength,exportTimelineFrames} from "./clips";
import type {MasterTarget,MasterReport} from "./mastering";
import type {MixTrack} from "./pcm";
import type {EditedAudio} from "./editClient";
export interface StudioTrack {id:string;name:string;blob:Blob;gainDb:number;pan:number;offset:number;mute:boolean;solo:boolean;duration:number;group?:Group;trimStart?:number;trimEnd?:number;fadeIn?:number;fadeOut?:number;eq?:TrackEq;compressor?:TrackCompressor;fx?:TrackFx;automation?:GainPoint[];peaks?:number[]}
export interface RenderedMix extends EditedAudio {attenuationDb:number;master:MasterReport|null}
export async function renderStudioMix(tracks:StudioTrack[],master:MasterTarget="off",groups:GroupMixer={}):Promise<RenderedMix>{
  const active=audibleTracks(tracks,groups);
  if(!active.length)throw new Error("No hay pistas audibles.");
  if(active.length>MAX_TRACKS||active.reduce((sum,t)=>sum+t.blob.size,0)>MAX_PROJECT_BYTES)throw new Error("Demasiados archivos para mezclar.");
  const totalFrames=exportTimelineFrames(Math.max(...tracks.map(t=>t.offset+clipLength(t))));
  const context=new OfflineAudioContext(2,1,48000);
  const entries:(MixTrack & {eq?:TrackEq;compressor?:TrackCompressor;fx?:TrackFx;automation?:GainPoint[]})[]=[];let bytes=0;
  for(const t of active){
    if(!Number.isFinite(t.offset)||t.offset<0||t.offset>300)throw new Error("Desplazamiento inválido.");
    const b=await context.decodeAudioData(await t.blob.arrayBuffer());
    const n=Math.min(2,b.numberOfChannels);
    const range=clipRange(t,b.duration,b.sampleRate);
    bytes+=(range.last-range.first)*n*4;
    if(Math.round(t.offset*b.sampleRate)+range.last-range.first>totalFrames)throw new Error("La duración del audio no coincide con el proyecto.");
    if(bytes>MAX_PCM_BYTES||range.length+t.offset>300.00003)throw new Error("La mezcla supera 5 minutos o 128 MiB de entrada PCM.");
    const channels=Array.from({length:n},(_,i)=>b.getChannelData(i).slice(range.first,range.last));
    applyClipFades(channels,b.sampleRate,t.fadeIn,t.fadeOut);
    entries.push({take:{sampleRate:b.sampleRate,channels},gainDb:t.gainDb+groupGainDb(t,groups),pan:t.pan,eq:t.eq,compressor:t.compressor,fx:t.fx,automation:t.automation,offsetFrames:Math.round(t.offset*b.sampleRate)});
  }
  const worker=new Worker(new URL("./mix.worker.ts",import.meta.url),{type:"module"});
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>finish(new Error("Tiempo de mezcla excedido.")),totalFrames>48000*60?180000:60000);
    function finish(error?:Error,result?:RenderedMix){clearTimeout(timeout);worker.terminate();if(error)reject(error);else resolve(result!);}
    worker.onmessage=event=>{const d=event.data;if(!d.ok){finish(new Error(d.error));return;}finish(undefined,{blob:new Blob([d.wav],{type:"audio/wav"}),analysis:d.analysis,stats:d.stats,attenuationDb:d.attenuationDb,master:d.master});};
    worker.onerror=()=>finish(new Error("No se pudo renderizar la mezcla."));
    worker.onmessageerror=()=>finish(new Error("Falló la comunicación con el mezclador."));
    try{worker.postMessage({tracks:entries,master,totalFrames},entries.flatMap(t=>t.take.channels.map(c=>c.buffer as ArrayBuffer)));}
    catch(error){finish(error instanceof Error?error:new Error(String(error)));}
  });
}
