import {correctVocalNotes} from "./vocalPitch";
import {enhanceVoice} from "./vocalAssistant";
import {harmonize} from "./harmony";
import {reduceNoise} from "./denoise";
import {editPcm,wav24,analyzePcm,pcmStats,type PcmTake,type EditOptions} from "./pcm";
self.onmessage=(event:MessageEvent<{take:PcmTake;options:EditOptions}>)=>{
  try{
    const {options}=event.data;
    const take=options.pitchEdits?.length?correctVocalNotes(event.data.take,options.pitchEdits):event.data.take;
    const cleaned=options.noise?reduceNoise(take,options.start,options.end,options.noise):null;
    let source=cleaned??take;
    let editOptions=cleaned?{...options,start:0,end:source.channels[0].length/source.sampleRate}:options;
    if(options.harmony){
      if(!cleaned){
        const first=Math.min(take.channels[0].length,Math.max(0,Math.round(options.start*take.sampleRate))),last=Math.min(take.channels[0].length,Math.round(options.end*take.sampleRate));
        if(!Number.isFinite(first)||!Number.isFinite(last)||last<=first)throw new Error("Selección de audio inválida.");
        if((last-first)*take.channels.length*4>64*1024*1024)throw new Error("La armonía supera el límite PCM.");
        source={sampleRate:take.sampleRate,channels:take.channels.map(c=>c.slice(first,last))};
      }
      source=harmonize(source,options.harmony);
      editOptions={...options,start:0,end:source.channels[0].length/source.sampleRate};
    }
    let vocalReport;
    if(options.vocalAssist){
      const selected=editPcm(source,{...editOptions,fadeIn:0,fadeOut:0,gainDb:0,normalize:false});
      const enhanced=enhanceVoice(selected,options.vocalAssist);source=enhanced.take;vocalReport=enhanced.report;
      editOptions={...editOptions,start:0,end:source.channels[0].length/source.sampleRate};
    }
    const edited=editPcm(source,editOptions);
    const wav=wav24(edited);
    self.postMessage({ok:true,wav,analysis:analyzePcm(edited),stats:pcmStats(edited),vocalReport},{transfer:[wav]});
  }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};
