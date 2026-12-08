import {Rnnoise} from "@shiguredo/rnnoise-wasm";
import {cleanFrames,RN_FRAME} from "./neuralFrames.ts";
self.onmessage=async(e:MessageEvent<Float32Array>)=>{try{
 const engine=await Rnnoise.load();if(engine.frameSize!==RN_FRAME)throw Error("Tamaño de trama incompatible.");
 const out=cleanFrames(e.data,engine.createDenoiseState());self.postMessage({ok:true,out},{transfer:[out.buffer]});
 }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:"Motor neuronal no disponible."});}};
