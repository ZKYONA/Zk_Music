import {analyzeVocalNotes} from "./vocalPitch";
import type {PcmTake} from "./pcm";
self.onmessage=(e:MessageEvent<PcmTake>)=>{try{self.postMessage({ok:true,notes:analyzeVocalNotes(e.data)});}catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}};
