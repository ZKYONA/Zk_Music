import {alignStem} from "./stems";
import {wav24,type PcmTake} from "./pcm";
import {applyClipFades} from "./clips";
self.onmessage=(event:MessageEvent<{take:PcmTake;offset:number;total:number;fadeIn?:number;fadeOut?:number}>)=>{
 try{const {take,offset,total,fadeIn,fadeOut}=event.data;applyClipFades(take.channels,take.sampleRate,fadeIn,fadeOut);
 const wav=wav24(alignStem(take,offset,total));self.postMessage({ok:true,wav},{transfer:[wav]});}
 catch(e){self.postMessage({ok:false,error:e instanceof Error?e.message:String(e)});}
};
