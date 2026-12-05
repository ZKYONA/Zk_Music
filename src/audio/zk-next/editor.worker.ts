import {editPcm,wav24,analyzePcm,pcmStats,type PcmTake,type EditOptions} from "./pcm";
self.onmessage=(event:MessageEvent<{take:PcmTake;options:EditOptions}>)=>{
  try{
    const edited=editPcm(event.data.take,event.data.options);
    const wav=wav24(edited);
    self.postMessage({ok:true,wav,analysis:analyzePcm(edited),stats:pcmStats(edited)},{transfer:[wav]});
  }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};
