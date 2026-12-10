import {analyzeReference} from "./referenceMatch.ts";
import type {PcmTake} from "./pcm";
self.onmessage=(e:MessageEvent<PcmTake>)=>{try{self.postMessage({ok:true,metrics:analyzeReference(e.data)});}catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:"No se pudo analizar."});}};
