import {renderPattern,type Pattern} from "./sequencer";
import {wav24,analyzePcm} from "./pcm";
self.onmessage=(event:MessageEvent<Pattern>)=>{
 try{const take=renderPattern(event.data),wav=wav24(take);self.postMessage({ok:true,wav,analysis:analyzePcm(take)},{transfer:[wav]});}
 catch(e){self.postMessage({ok:false,error:e instanceof Error?e.message:String(e)});}
};