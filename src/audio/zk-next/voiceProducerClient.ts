import type {VocalRidePlan} from "./vocalRide";
import type {MixSpaceReport} from "./mixSpace";
import type {SongEnergyReport} from "./songEnergy";
import type {AdaptivePitchReport} from "./vocalPitch";
import type {VocalQualityReport} from "./vocalQuality";
import type {VocalFxPlan} from "./vocalFxIntelligence";
import type {NeuralGuardReport} from "./neuralGuard";
import type {FlowReport} from "./flowIntelligence";
import type {BeatStem} from "./sequencer";
import type {HarmonyMode} from "./diatonicHarmony";
import type {PhraseTimingReport} from "./phraseTiming";
import {MAX_PRODUCTION_SECONDS,MAX_PRODUCTION_FILE_BYTES,MAX_PRODUCTION_SOURCE_BYTES,checkProductionBudget} from "./productionLimits";
import type {MasterTarget} from "./mastering";
import type {RhythmEstimate,VocalDelivery} from "./vocalTiming";
import {decodeEditAudio,type EditedAudio} from "./editClient";
import {loadInstruments} from "./instrumentLoader";
import {loadDrums} from "./drumLoader";
import {beatPalette,type BeatGenre,type BeatMood} from "./beatAssistant";
import {productionDuration,COMPOSITION_COMPARE_SECONDS,type CompositionStyle,type VocalHarmonyReport,type VocalKey,type ProductionMode,type VocalRole} from "./voiceProducer";
export interface VoiceSource{file:File;offset:number;role:VocalRole;takeId?:string}
export interface VoiceProductionOptions{mode:ProductionMode;voices:VoiceSource[];backing?:File;seconds:number;genre:BeatGenre;mood:BeatMood;bpm:number;strength:number;key?:VocalKey;lyrics?:string;arranged?:boolean;autoTiming?:boolean;delivery?:VocalDelivery;master?:Exclude<MasterTarget,"off">;deess?:boolean;duckDb?:number;doubleVoice?:boolean;phraseTiming?:number;harmony?:HarmonyMode;splitBeat?:boolean;composition?:CompositionStyle;compareCompositions?:boolean;autoSelectComposition?:boolean;autoImprove?:boolean;flow?:boolean;harmonicPlanning?:boolean;neuralClean?:boolean;vocalFx?:boolean;autoMixSelect?:boolean}
export interface VoiceProduction{key:VocalKey;estimated:VocalKey|null;regions:number;corrected:number;rhythm:RhythmEstimate;phraseReport:PhraseTimingReport;flowReport?:FlowReport;harmonicReport?:VocalHarmonyReport;songEnergyReport?:SongEnergyReport;mixSpaceReport?:MixSpaceReport;neuralReports:NeuralGuardReport[];vocalQualityReports:VocalQualityReport[];adaptivePitchReports:AdaptivePitchReport[];vocalRidePlans:(VocalRidePlan|null)[];vocalFxPlans:(VocalFxPlan|null)[];voices:EditedAudio[];beat?:EditedAudio;parts:{role:BeatStem;audio:EditedAudio}[];beatRmsDb:number;double?:EditedAudio;doubleIndex:number;harmony?:EditedAudio;harmonyIndex:number;harmonyNotes:number;deessDb:number;duckDb:number}
async function decodeSource(blob:Blob,count:1|2){
 if(blob.size>MAX_PRODUCTION_FILE_BYTES)throw Error("Cada archivo debe pesar como máximo 64 MiB.");
 const pcm=await decodeEditAudio(blob),duration=pcm.channels[0].length/pcm.sampleRate;if(duration<.25||duration>MAX_PRODUCTION_SECONDS)throw Error("Cada archivo debe durar entre 0,25 y 180 segundos.");
 const ctx=new OfflineAudioContext(count,Math.round(duration*48000),48000),buffer=ctx.createBuffer(pcm.channels.length,pcm.channels[0].length,pcm.sampleRate);
 pcm.channels.forEach((c,i)=>buffer.getChannelData(i).set(c));const source=ctx.createBufferSource();source.buffer=buffer;source.connect(ctx.destination);source.start();
 const rendered=await ctx.startRendering();return {sampleRate:48000,channels:Array.from({length:count},(_,i)=>rendered.getChannelData(i).slice())};
}
export async function produceMusic(options:VoiceProductionOptions,seed:number):Promise<VoiceProduction>{
 const {mode,bpm,genre,mood,strength,key,seconds}=options;
 if(options.voices.length>3||options.voices.reduce((n,v)=>n+v.file.size,options.backing?.size??0)>MAX_PRODUCTION_SOURCE_BYTES)throw Error("Hasta tres voces y 96 MiB en total.");
 if(mode==="existing"&&(!options.backing||!key))throw Error("Selecciona una base y su tonalidad.");
 const voices:{take:Awaited<ReturnType<typeof decodeSource>>;offset:number;role:VocalRole}[]=[];for(const v of options.voices)voices.push({take:await decodeSource(v.file,1),offset:v.offset,role:v.role});
 const backing=options.backing?await decodeSource(options.backing,2):undefined;
 const lengths=voices.map(v=>v.take.channels[0].length/48000),duration=productionDuration(voices.map((v,i)=>({duration:lengths[i],offset:v.offset})),mode==="instrumental"?seconds:backing?backing.channels[0].length/48000:undefined);
 if(options.compareCompositions&&(mode==="existing"||duration>COMPOSITION_COMPARE_SECONDS))throw Error("Compara composiciones de hasta 30 segundos con instrumental nueva.");
 const doubleIndex=options.doubleVoice?voices.findIndex(v=>v.role!=="backing"):-1;
 const harmonyIndex=options.harmony&&options.harmony!=="off"&&options.delivery!=="rap"?voices.findIndex(v=>v.role!=="backing"):-1;
 checkProductionBudget(lengths,backing?backing.channels[0].length/48000:duration,doubleIndex<0?0:lengths[doubleIndex],harmonyIndex<0?0:lengths[harmonyIndex]);
 const palette=beatPalette(genre,mood),banks=backing?{}:await loadInstruments([palette.instrument,palette.layer]),drums=backing?{}:await loadDrums(palette.drumKit);
 const worker=new Worker(new URL("./voice-producer.worker.ts",import.meta.url),{type:"module"});
 return new Promise((resolve,reject)=>{const timeout=setTimeout(()=>finish(Error("La producción excedió el tiempo límite.")),duration>60?240000:120000);function finish(e?:Error,value?:VoiceProduction){clearTimeout(timeout);worker.terminate();if(e)reject(e);else resolve(value!);}
 worker.onmessage=e=>{const d=e.data;if(!d?.ok){finish(Error(d?.error??"Producción fallida."));return;}const audio=(x:{wav:ArrayBuffer;analysis:EditedAudio["analysis"];stats:EditedAudio["stats"]}):EditedAudio=>({blob:new Blob([x.wav],{type:"audio/wav"}),analysis:x.analysis,stats:x.stats});finish(undefined,{key:d.key,estimated:d.estimated,regions:d.regions,corrected:d.corrected,rhythm:d.rhythm,phraseReport:d.phraseReport,flowReport:d.flowReport,harmonicReport:d.harmonicReport,songEnergyReport:d.songEnergyReport,mixSpaceReport:d.mixSpaceReport,neuralReports:d.neuralReports,vocalQualityReports:d.vocalQualityReports??[],adaptivePitchReports:d.adaptivePitchReports??[],vocalRidePlans:d.vocalRidePlans??[],vocalFxPlans:d.vocalFxPlans,voices:d.voices.map(audio),beat:d.beat?audio(d.beat):undefined,parts:d.parts.map((p:Parameters<typeof audio>[0]&{role:BeatStem})=>({role:p.role,audio:audio(p)})),beatRmsDb:d.beatRmsDb,double:d.double?audio(d.double):undefined,doubleIndex:d.doubleIndex,harmony:d.harmony?audio(d.harmony):undefined,harmonyIndex:d.harmonyIndex,harmonyNotes:d.harmonyNotes,deessDb:d.deessDb,duckDb:d.duckDb});};
 worker.onerror=()=>finish(Error("No se pudo producir la canción."));worker.onmessageerror=()=>finish(Error("Error de comunicación con el productor."));
 try{worker.postMessage({mode,voices,backing,seconds,bpm,genre,mood,strength,banks,drums,seed,key,arranged:options.arranged,autoTiming:options.autoTiming,delivery:options.delivery,deess:options.deess,duckDb:options.duckDb,doubleVoice:options.doubleVoice,phraseTiming:options.phraseTiming,harmony:options.harmony,splitBeat:options.splitBeat,composition:options.composition,flow:options.flow,harmonicPlanning:options.harmonicPlanning,neuralClean:options.neuralClean,vocalFx:options.vocalFx},[...voices.flatMap(v=>v.take.channels.map(c=>c.buffer as ArrayBuffer)),...(backing?.channels.map(c=>c.buffer as ArrayBuffer)??[])]);}catch(e){finish(e instanceof Error?e:Error(String(e)));}});
}
