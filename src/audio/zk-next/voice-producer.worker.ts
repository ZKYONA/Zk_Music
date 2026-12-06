import {analyzeVocalNotes,suggestPitchEdits,correctVocalNotes} from "./vocalPitch";
import {inferVocalKey,vocalBarPatterns,productionDuration,type VocalKey,type ProductionMode} from "./voiceProducer";
import {renderPattern,type InstrumentBanks,type DrumBanks} from "./sequencer";
import {enhanceVoice} from "./vocalAssistant";
import {wav24,analyzePcm,pcmStats,type PcmTake} from "./pcm";
import type {BeatGenre,BeatMood} from "./beatAssistant";
type Source={take:PcmTake;offset:number};
self.onmessage=(e:MessageEvent<{mode:ProductionMode;voices:Source[];backing?:PcmTake;seconds:number;bpm:number;genre:BeatGenre;mood:BeatMood;strength:number;banks:InstrumentBanks;drums:DrumBanks;seed:number;key?:VocalKey;arranged?:boolean}>)=>{
 try{
 const {mode,voices,backing,seconds,bpm,genre,mood,strength,banks,drums,seed}=e.data;
 if(!["voice","instrumental","existing"].includes(mode)||!Array.isArray(voices)||voices.length>3||mode==="instrumental"&&voices.length!==0||mode!=="instrumental"&&voices.length===0||mode==="existing"&&(!backing||!e.data.key)||mode!=="existing"&&backing||!Number.isInteger(bpm)||bpm<60||bpm>200||!Number.isFinite(strength)||strength<0||strength>100)throw Error("Configuración de producción inválida.");
 const length=(t:PcmTake)=>{if(t.sampleRate!==48000||!t.channels.length||t.channels.length>2||!t.channels.every(c=>c.length===t.channels[0].length))throw Error("PCM inválido.");return t.channels[0].length/48000;};
 const duration=productionDuration(voices.map(v=>({duration:length(v.take),offset:v.offset})),mode==="instrumental"?seconds:backing?length(backing):undefined);
 const sets=voices.map(v=>analyzeVocalNotes(v.take));
 const regions=sets.flatMap((notes,i)=>notes.map(n=>({...n,start:n.start+voices[i].offset,end:n.end+voices[i].offset})));
 const estimated=regions.length?inferVocalKey(regions):null;
 const key=e.data.key??estimated??(mode==="instrumental"?{root:9,scale:"minor" as const,coverage:0}:null);
 if(!key)throw Error("No se detectaron notas claras. Para rap o voz hablada, elige la tonalidad manualmente.");
 if(!Number.isInteger(key.root)||key.root<0||key.root>11||!["major","minor"].includes(key.scale))throw Error("Tonalidad inválida.");
 let corrected=0;
 const processed=voices.map((v,i)=>{const edits=suggestPitchEdits(sets[i],key,strength,.85);corrected+=edits.length;return enhanceVoice(correctVocalNotes(v.take,edits),"clean").take;});
 let beat:PcmTake;
 if(backing)beat=backing;
 else{
  const patterns=vocalBarPatterns(regions,key,genre,mood,bpm,duration,seed,!!e.data.arranged),frames=Math.round(duration*48000),channels=[new Float32Array(frames),new Float32Array(frames)];
  for(let bar=0;bar<patterns.length;bar++){const at=Math.round(bar*240/bpm*48000),rendered=renderPattern(patterns[bar],banks,drums),n=Math.min(rendered.channels[0].length,frames-at);if(n<=0)break;for(let c=0;c<2;c++)for(let i=0;i<n;i++){const g=Math.min(1,i/240,(n-i-1)/240);channels[c][at+i]=rendered.channels[c][i]*g;}}
  beat={sampleRate:48000,channels};
 }
 const pack=(take:PcmTake)=>({wav:wav24(take),analysis:analyzePcm(take),stats:pcmStats(take)}),v=processed.map(pack),b=pack(beat);
 self.postMessage({ok:true,key,estimated,regions:regions.length,corrected,voices:v,beat:b},{transfer:[...v.map(a=>a.wav),b.wav]});
 }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};
