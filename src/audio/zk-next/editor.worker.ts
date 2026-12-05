import {reduceNoise} from "./denoise";
import {editPcm,wav24,analyzePcm,pcmStats,type PcmTake,type EditOptions} from "./pcm";
self.onmessage=(event:MessageEvent<{take:PcmTake;options:EditOptions}>)=>{
  try{
    const {take,options}=event.data;
    const cleaned=options.noise?reduceNoise(take,options.start,options.end,options.noise):null;
    const edited=cleaned?editPcm(cleaned,{...options,start:0,end:cleaned.channels[0].length/cleaned.sampleRate}):editPcm(take,options);
    const wav=wav24(edited);
    self.postMessage({ok:true,wav,analysis:analyzePcm(edited),stats:pcmStats(edited)},{transfer:[wav]});
  }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};
