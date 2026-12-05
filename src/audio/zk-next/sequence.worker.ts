import {renderPattern,type Pattern,type InstrumentBanks} from "./sequencer";
import {wav24,analyzePcm} from "./pcm";
self.onmessage=(event:MessageEvent<{pattern:Pattern;banks?:InstrumentBanks}>)=>{
 try{const take=renderPattern(event.data.pattern,event.data.banks),wav=wav24(take);self.postMessage({ok:true,wav,analysis:analyzePcm(take)},{transfer:[wav]});}
 catch(e){self.postMessage({ok:false,error:e instanceof Error?e.message:String(e)});}
};