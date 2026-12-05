import {applyTrackEq,type TrackEq} from "./trackEq";
import {masterMix,type MasterTarget} from "./mastering";
import {mixTracks,wav24,analyzePcm,pcmStats,type MixTrack} from "./pcm";
self.onmessage=(event:MessageEvent<{tracks:(MixTrack & {eq?:TrackEq})[];master:MasterTarget}>)=>{
  try{for(const t of event.data.tracks)applyTrackEq(t.take.channels,t.take.sampleRate,t.eq);const mix=mixTracks(event.data.tracks);const master=event.data.master==="off"?null:masterMix(mix.take,event.data.master);const wav=wav24(mix.take);
    self.postMessage({ok:true,wav,analysis:analyzePcm(mix.take),stats:pcmStats(mix.take),attenuationDb:mix.attenuationDb,master},{transfer:[wav]});
  }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};