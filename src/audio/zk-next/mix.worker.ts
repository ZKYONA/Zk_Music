import {applyTrackFx,type TrackFx} from "./track-fx.worklet.js";
import {applyAutomation,type GainPoint} from "./automation";
import {compressBlock,createCompressor,type TrackCompressor} from "./track-compressor.worklet.js";
import {applyTrackEq,type TrackEq} from "./trackEq";
import {masterMix,type MasterTarget} from "./mastering";
import {mixTracks,wav24,analyzePcm,pcmStats,type MixTrack} from "./pcm";
self.onmessage=(event:MessageEvent<{tracks:(MixTrack & {eq?:TrackEq;compressor?:TrackCompressor;fx?:TrackFx;automation?:GainPoint[]})[];master:MasterTarget;totalFrames:number}>)=>{
  try{for(const t of event.data.tracks){applyTrackEq(t.take.channels,t.take.sampleRate,t.eq);if(t.compressor)compressBlock(t.take.channels,t.take.channels,createCompressor(t.compressor,t.take.sampleRate));applyTrackFx(t.take.channels,t.take.sampleRate,t.fx);applyAutomation(t.take.channels,t.automation);}const mix=mixTracks(event.data.tracks,-1,event.data.totalFrames);const master=event.data.master==="off"?null:masterMix(mix.take,event.data.master);const wav=wav24(mix.take);
    self.postMessage({ok:true,wav,analysis:analyzePcm(mix.take),stats:pcmStats(mix.take),attenuationDb:mix.attenuationDb,master},{transfer:[wav]});
  }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};