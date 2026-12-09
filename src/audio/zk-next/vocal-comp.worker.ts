import {renderVocalComp,type CompSegment} from "./vocalComp";
import {wav24,analyzePcm,type PcmTake} from "./pcm";
import {analyzeTakeQuality} from "./takeQuality";
self.onmessage=(e:MessageEvent<{sources:PcmTake[];segments:CompSegment[];fadeMs:number}>)=>{
 try{
  const result=renderVocalComp(e.data.sources,e.data.segments,e.data.fadeMs),wav=wav24(result.take);
  self.postMessage({ok:true,wav,analysis:{...analyzePcm(result.take),quality:analyzeTakeQuality(result.take)},attenuationDb:result.attenuationDb,overlaps:result.overlaps},{transfer:[wav]});
 }catch(e){self.postMessage({ok:false,error:e instanceof Error?e.message:String(e)});}
};
