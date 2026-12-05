import {wav24,attenuatePeak,analyzePcm,type PcmTake} from "./pcm";
self.onmessage=(event:MessageEvent<{take:PcmTake;dry:boolean}>)=>{
 try{
  const take=event.data.dry?event.data.take:attenuatePeak(event.data.take,-1);
  const wav=wav24(take);
  self.postMessage({ok:true,wav,analysis:analyzePcm(take)},{transfer:[wav]});
 }catch(e){self.postMessage({ok:false,error:e instanceof Error?e.message:String(e)});}
};
