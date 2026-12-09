import {planVocalRide,type VocalRidePlan} from "./vocalRide";
import {planMixSpace,type MixSpaceReport} from "./mixSpace";
import {adaptSongEnergy,type SongEnergyReport} from "./songEnergy";
import {guardVocalFinish,type VocalQualityReport} from "./vocalQuality";
import {planVocalFx,type VocalFxPlan} from "./vocalFxIntelligence";
import {Rnnoise} from "@shiguredo/rnnoise-wasm";
import {guardedNeuralClean,type NeuralGuardReport} from "./neuralGuard";
import {vocalActivity,adaptFlow,type FlowReport} from "./flowIntelligence";
import {planDiatonicHarmony,renderDiatonicHarmony,type HarmonyMode} from "./diatonicHarmony";
import {applyPhraseTiming,type PhraseTimingReport} from "./phraseTiming";
import {MAX_PRODUCTION_SECONDS,chooseBeatTracks} from "./productionLimits";
import {deessVoice,duckBacking,stereoDouble} from "./vocalFinish";
import {vocalOnsets,estimateVocalRhythm,type VocalDelivery,type RhythmEstimate} from "./vocalTiming";
import {analyzeVocalNotes,planAdaptivePitch,correctVocalNotesWithReport,type AdaptivePitchReport} from "./vocalPitch";
import {inferVocalKey,vocalBarPatterns,planVocalHarmony,productionDuration,type VocalHarmonyReport,type VocalKey,type ProductionMode,type CompositionStyle} from "./voiceProducer";
import {renderPattern,renderPatternStems,BEAT_STEMS,type BeatStemAudio,type InstrumentBanks,type DrumBanks} from "./sequencer";
import {enhanceVoice} from "./vocalAssistant";
import {wav24,analyzePcm,pcmStats,type PcmTake} from "./pcm";
import type {BeatGenre,BeatMood} from "./beatAssistant";
type Source={take:PcmTake;offset:number;role?:"lead"|"backing"};
self.onmessage=async(e:MessageEvent<{mode:ProductionMode;voices:Source[];backing?:PcmTake;seconds:number;bpm:number;genre:BeatGenre;mood:BeatMood;strength:number;banks:InstrumentBanks;drums:DrumBanks;seed:number;key?:VocalKey;arranged?:boolean;autoTiming?:boolean;delivery?:VocalDelivery;deess?:boolean;duckDb?:number;doubleVoice?:boolean;phraseTiming?:number;harmony?:HarmonyMode;splitBeat?:boolean;composition?:CompositionStyle;flow?:boolean;harmonicPlanning?:boolean;neuralClean?:boolean;vocalFx?:boolean}>)=>{
 try{
 const {mode,voices,backing,seconds,bpm,genre,mood,strength,banks,drums,seed}=e.data;
 if(!["voice","instrumental","existing"].includes(mode)||!Array.isArray(voices)||voices.length>3||mode==="instrumental"&&voices.length!==0||mode!=="instrumental"&&voices.length===0||mode==="existing"&&(!backing||!e.data.key)||mode!=="existing"&&backing||!Number.isInteger(bpm)||bpm<60||bpm>200||!Number.isFinite(strength)||strength<0||strength>100)throw Error("Configuración de producción inválida.");
 const length=(t:PcmTake)=>{if(t.sampleRate!==48000||!t.channels.length||t.channels.length>2||!t.channels.every(c=>c.length===t.channels[0].length))throw Error("PCM inválido.");return t.channels[0].length/48000;};
 const duration=productionDuration(voices.map(v=>({duration:length(v.take),offset:v.offset})),mode==="instrumental"?seconds:backing?length(backing):undefined);
 const doubleIndex=e.data.doubleVoice?voices.findIndex(v=>v.role!=="backing"):-1;
 const harmonyMode=e.data.harmony??"off";if(!["off","upper","lower"].includes(harmonyMode))throw Error("Modo de armonía inválido.");
 const harmonyIndex=harmonyMode!=="off"&&e.data.delivery!=="rap"?voices.findIndex(v=>v.role!=="backing"):-1;
 const beatTracks=chooseBeatTracks(!!e.data.splitBeat&&!backing,voices.map(v=>length(v.take)),backing?length(backing):duration,doubleIndex>=0?length(voices[doubleIndex].take):0,harmonyIndex>=0?length(voices[harmonyIndex].take):0);
 const delivery=e.data.delivery??"melodic";if(!["melodic","rap"].includes(delivery))throw Error("Tipo de voz inválido.");
 const timingSource=voices[0];const rhythm:RhythmEstimate=e.data.autoTiming&&mode==="voice"&&timingSource?estimateVocalRhythm(vocalOnsets(timingSource.take).map(t=>t+timingSource.offset).filter(t=>t<=MAX_PRODUCTION_SECONDS),bpm):{bpm,phase:0,confidence:0,onsets:0,automatic:false};
 const phraseReport:PhraseTimingReport={moved:0,maxShiftMs:0};
 const timingAmount=e.data.phraseTiming??0;if(!Number.isFinite(timingAmount)||timingAmount<0||timingAmount>100)throw Error("Intensidad de timing inválida.");
 if(mode==="voice"&&rhythm.automatic&&timingAmount>0&&voices[0]){const aligned=applyPhraseTiming(voices[0].take,voices[0].offset,rhythm,timingAmount);voices[0].take=aligned.take;Object.assign(phraseReport,aligned.report);}
 const sets=voices.map(v=>analyzeVocalNotes(v.take));
 const regions=sets.flatMap((notes,i)=>notes.map(n=>({...n,start:n.start+voices[i].offset,end:n.end+voices[i].offset})));
 const estimated=regions.length?inferVocalKey(regions):null;
 const key=e.data.key??(delivery==="rap"?null:estimated)??(mode==="instrumental"||delivery==="rap"?{root:9,scale:"minor" as const,coverage:0}:null);
 if(!key)throw Error("No se detectaron notas claras. Para rap o voz hablada, elige la tonalidad manualmente.");
 if(!Number.isInteger(key.root)||key.root<0||key.root>11||!["major","minor"].includes(key.scale))throw Error("Tonalidad inválida.");
 const neuralReports:NeuralGuardReport[]=[];
 const cleanedSources=voices.map(v=>v.take);
 if(e.data.neuralClean&&voices.length){
  let engine:Awaited<ReturnType<typeof Rnnoise.load>>|undefined;
  if(voices.some(v=>v.take.channels.length===1&&v.take.channels[0].length<=48000*30)){try{engine=await Rnnoise.load();if(engine.frameSize!==480)engine=undefined;}catch{}}
  for(let i=0;i<voices.length;i++){const t=voices[i].take;
   if(t.channels[0].length>48000*30){neuralReports.push({status:"too-long",quietReductionDb:null,activeLossDb:null});continue;}
   if(!engine||t.channels.length!==1){neuralReports.push({status:"unavailable",quietReductionDb:null,activeLossDb:null});continue;}
   const result=guardedNeuralClean(t.channels[0],()=>engine!.createDenoiseState(),delivery==="rap"?.45:.25);neuralReports.push(result.report);cleanedSources[i]={sampleRate:48000,channels:[result.output]};
  }
 }
 let corrected=0,deessDb=0,duckDb=0;
 const vocalQualityReports:VocalQualityReport[]=[];
 const adaptivePitchReports:AdaptivePitchReport[]=[];
 const processed=voices.map((_,i)=>{
  const plan=planAdaptivePitch(sets[i],key,strength,delivery);adaptivePitchReports.push(plan.report);const edits=plan.edits;
  const tuning=correctVocalNotesWithReport(cleanedSources[i],edits);corrected+=tuning.applied;
  const enhanced=enhanceVoice(tuning.take,delivery==="rap"?"punch":"clean").take;
  const cleaned=e.data.deess===false?{take:enhanced,reductionDb:0}:deessVoice(enhanced);
  const checked=guardVocalFinish(tuning.take,cleaned.take);
  vocalQualityReports.push(checked.report);
  if(checked.report.status==="accepted")deessDb=Math.max(deessDb,cleaned.reductionDb);
  return checked.take;
 });
 const vocalRidePlans:(VocalRidePlan|null)[]=e.data.vocalFx!==false?processed.map((take,i)=>{if(voices[i].role==="backing")return null;try{return planVocalRide(take);}catch{return null;}}):[];
 const vocalFxPlans: (VocalFxPlan|null)[]=e.data.vocalFx!==false?processed.map((take,i)=>{try{return planVocalFx(take,genre,mood,rhythm.bpm,delivery,voices[i].role!=="backing");}catch{return null;}}):[];
 let beat:PcmTake|undefined=backing,stems:BeatStemAudio|undefined;let flowReport:FlowReport|undefined;let harmonicReport:VocalHarmonyReport|undefined;let songEnergyReport:SongEnergyReport|undefined;
 if(!backing){
  const shifted=regions.map(n=>({...n,start:Math.max(0,n.start-rhythm.phase),end:n.end-rhythm.phase})).filter(n=>n.end>n.start);const vocalNotes=delivery==="rap"?[]:shifted,plan=e.data.harmonicPlanning!==false?planVocalHarmony(vocalNotes,key,rhythm.bpm,Math.ceil((duration-rhythm.phase)/(240/rhythm.bpm)),e.data.composition):undefined;harmonicReport=plan?.report;
  let patterns=vocalBarPatterns(vocalNotes,key,genre,mood,rhythm.bpm,duration-rhythm.phase,seed,!!e.data.arranged,e.data.composition,plan?.degrees);const frames=Math.round(duration*48000);
  if(mode==="voice"&&e.data.flow!==false){const mask=vocalActivity(voices,duration),energy=adaptSongEnergy(patterns,mask,rhythm.phase,duration);patterns=energy.patterns;songEnergyReport=energy.report;const adapted=adaptFlow(patterns,mask,rhythm.phase,duration);patterns=adapted.patterns;flowReport=adapted.report;}
  const blank=():PcmTake=>({sampleRate:48000,channels:[new Float32Array(frames),new Float32Array(frames)]});
  if(beatTracks===3)stems={drums:blank(),bass:blank(),instruments:blank()};else beat=blank();
  function place(target:PcmTake,rendered:PcmTake,at:number){const n=Math.min(rendered.channels[0].length,frames-at);for(let c=0;c<2;c++)for(let i=0;i<n;i++)target.channels[c][at+i]+=rendered.channels[c][i];}
  for(let bar=0;bar<patterns.length;bar++){const at=Math.round((rhythm.phase+bar*240/rhythm.bpm)*48000);if(at>=frames)break;if(stems){const parts=renderPatternStems(patterns[bar],banks,drums,{linearTail:true,performanceBar:bar});for(const role of BEAT_STEMS)place(stems[role],parts[role],at);}else place(beat!,renderPattern(patterns[bar],banks,drums,undefined,{linearTail:true,performanceBar:bar}),at);}
  // Apply one ending fade and a shared safety gain after overlapping tails.
  // Never normalize stems independently: that would alter their balance.
  const targets=stems?BEAT_STEMS.map(role=>stems![role]):[beat!];
  let peak=0;
  for(let c=0;c<2;c++)for(let i=0;i<frames;i++){let sum=0;for(const t of targets){const x=t.channels[c][i];if(!Number.isFinite(x))throw Error("Audio instrumental inválido.");sum+=x;peak=Math.max(peak,Math.abs(x));}peak=Math.max(peak,Math.abs(sum));}
  const gain=peak>.88?.88/peak:1,fade=Math.min(frames,Math.round(.04*48000));
  for(const t of targets)for(const c of t.channels)for(let i=0;i<frames;i++)c[i]*=gain*Math.min(1,(frames-1-i)/Math.max(1,fade-1));
 }
 const amount=e.data.duckDb??2;
 if(processed.length&&amount>0){const sources=processed.map((take,i)=>({take,offset:voices[i].offset}));if(stems){for(const role of BEAT_STEMS){const d=duckBacking(stems[role],sources,amount);stems[role]=d.take;duckDb=Math.max(duckDb,d.reductionDb);}}else{const d=duckBacking(beat!,sources,amount);beat=d.take;duckDb=d.reductionDb;}}
 let mixSpaceReport:MixSpaceReport|undefined;
 const leadIndex=voices.findIndex(v=>v.role!=="backing");
 // Use melody stem when available, never apply a vocal-space EQ to bass/drums separately.
 if(leadIndex>=0&&e.data.vocalFx!==false){try{mixSpaceReport=planMixSpace(processed[leadIndex],stems?stems.instruments:beat!,voices[leadIndex].offset);}catch{/* Optional analysis never blocks production. */}}
 let beatRmsDb:number;
 if(stems){let sum=0;const n=stems.drums.channels[0].length;for(let c=0;c<2;c++)for(let i=0;i<n;i++){const x=stems.drums.channels[c][i]+stems.bass.channels[c][i]+stems.instruments.channels[c][i];sum+=x*x;}beatRmsDb=20*Math.log10(Math.max(1e-9,Math.sqrt(sum/(2*n))));}else beatRmsDb=pcmStats(beat!).rmsDb;
 const harmonyPlan=harmonyIndex>=0?planDiatonicHarmony(sets[harmonyIndex],key,harmonyMode):[];
 const harmonyTake=harmonyPlan.length?deessVoice(enhanceVoice(renderDiatonicHarmony(voices[harmonyIndex].take,harmonyPlan),"clean").take).take:undefined;
 const pack=(take:PcmTake)=>({wav:wav24(take),analysis:analyzePcm(take),stats:pcmStats(take)}),v=processed.map(pack),b=beat?pack(beat):undefined,parts=stems?BEAT_STEMS.map(role=>({role,...pack(stems![role])})):[],double=doubleIndex>=0?pack(stereoDouble(processed[doubleIndex])):undefined,harmony=harmonyTake?pack(harmonyTake):undefined;
 self.postMessage({ok:true,key,estimated,regions:regions.length,corrected,rhythm,phraseReport,flowReport,harmonicReport,songEnergyReport,mixSpaceReport,neuralReports,vocalQualityReports,adaptivePitchReports,vocalRidePlans,vocalFxPlans,voices:v,beat:b,parts,beatRmsDb,double,doubleIndex,harmony,harmonyIndex,harmonyNotes:harmonyPlan.length,deessDb,duckDb},{transfer:[...v.map(a=>a.wav),...(b?[b.wav]:[]),...parts.map(p=>p.wav),...(double?[double.wav]:[]),...(harmony?[harmony.wav]:[])]});
 }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};
