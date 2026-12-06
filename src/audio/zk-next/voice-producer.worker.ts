import {analyzeVocalNotes,suggestPitchEdits,correctVocalNotes} from "./vocalPitch";
import {inferVocalKey,vocalBarPatterns,type VocalKey} from "./voiceProducer";
import {renderPattern,type InstrumentBanks,type DrumBanks} from "./sequencer";
import {enhanceVoice} from "./vocalAssistant";
import {wav24,analyzePcm,pcmStats,type PcmTake} from "./pcm";
import type {BeatGenre,BeatMood} from "./beatAssistant";
self.onmessage=(e:MessageEvent<{take:PcmTake;bpm:number;genre:BeatGenre;mood:BeatMood;strength:number;banks:InstrumentBanks;drums:DrumBanks;seed:number;key?:VocalKey}>)=>{
 try{const {take,bpm,genre,mood,strength,banks,drums,seed}=e.data,duration=take.channels[0].length/take.sampleRate;
  if(duration<.25||duration>60||!Number.isFinite(strength)||strength<0||strength>100||take.channels.length!==1||take.sampleRate!==48000)throw Error("Usa una voz aislada de 0,25 a 60 segundos.");
  const regions=analyzeVocalNotes(take),estimated=inferVocalKey(regions),key=e.data.key??estimated;
  const patterns=vocalBarPatterns(regions,key,genre,mood,bpm,duration,seed);
  const edits=suggestPitchEdits(regions,key,strength,.85),voice=enhanceVoice(correctVocalNotes(take,edits),"clean").take;
  const frames=Math.ceil(duration*48000),channels=[new Float32Array(frames),new Float32Array(frames)];let at=0;
  for(const p of patterns){const rendered=renderPattern(p,banks,drums),n=Math.min(rendered.channels[0].length,frames-at);if(n<=0)break;for(let c=0;c<2;c++)for(let i=0;i<n;i++){const g=Math.min(1,i/240,(n-i-1)/240);channels[c][at+i]=rendered.channels[c][i]*g;}at+=n;}
  const beat={sampleRate:48000,channels},v=wav24(voice),b=wav24(beat);
  self.postMessage({ok:true,key,estimated,regions:regions.length,corrected:edits.length,voice:{wav:v,analysis:analyzePcm(voice),stats:pcmStats(voice)},beat:{wav:b,analysis:analyzePcm(beat),stats:pcmStats(beat)}},{transfer:[v,b]});
 }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};