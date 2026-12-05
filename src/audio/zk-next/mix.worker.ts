import {mixTracks,wav24,analyzePcm,pcmStats,type MixTrack} from "./pcm";
self.onmessage=(event:MessageEvent<MixTrack[]>)=>{
  try{const mix=mixTracks(event.data);const wav=wav24(mix.take);
    self.postMessage({ok:true,wav,analysis:analyzePcm(mix.take),stats:pcmStats(mix.take),attenuationDb:mix.attenuationDb},{transfer:[wav]});
  }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};