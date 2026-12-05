import {harmonize} from "./harmony";
import {reduceNoise} from "./denoise";
import {editPcm,wav24,analyzePcm,pcmStats,type PcmTake,type EditOptions} from "./pcm";
self.onmessage=(event:MessageEvent<{take:PcmTake;options:EditOptions}>)=>{
  try{
    const {take,options}=event.data;
    const cleaned=options.noise?reduceNoise(take,options.start,options.end,options.noise):null;
    let source=cleaned??take;
    let editOptions=cleaned?{...options,start:0,end:source.channels[0].length/source.sampleRate}:options;
    if(options.harmony){
      if(!cleaned)source=editPcm(take,{...options,fadeIn:0,fadeOut:0,gainDb:0,normalize:false});
      source=harmonize(source,options.harmony);
      editOptions={...options,start:0,end:source.channels[0].length/source.sampleRate};
    }
    const edited=editPcm(source,editOptions);
    const wav=wav24(edited);
    self.postMessage({ok:true,wav,analysis:analyzePcm(edited),stats:pcmStats(edited)},{transfer:[wav]});
  }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};
