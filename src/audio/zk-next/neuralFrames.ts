export const RN_FRAME=480;
export interface FrameDenoiser{processFrame:(frame:Float32Array)=>number;destroy:()=>void}
/** RNNoise uses 16-bit-scaled floats and a one-frame delay. Keep the original
 * duration, blend aligned dry/wet, and reject invalid model output. */
export function cleanFrames(input:Float32Array,state:FrameDenoiser,strength=.55):Float32Array{
 if(input.length<12000||input.length>48000*30||!Number.isFinite(strength)||strength<0||strength>1){state.destroy();throw Error("Audio neuronal inválido.");}
 const out=new Float32Array(input.length),frame=new Float32Array(RN_FRAME);
 try{
  for(let at=0;at<Math.ceil(input.length/RN_FRAME)*RN_FRAME+RN_FRAME;at+=RN_FRAME){
   for(let i=0;i<RN_FRAME;i++){const v=input[at+i]??0;if(!Number.isFinite(v)||Math.abs(v)>1)throw Error("PCM inválido.");frame[i]=v*32768;}
   state.processFrame(frame);
   for(let i=0;i<RN_FRAME;i++){
    const k=at+i-RN_FRAME;if(k<0||k>=input.length)continue;const wet=frame[i]/32768;
    if(!Number.isFinite(wet)||Math.abs(wet)>4)throw Error("Salida neuronal inválida.");
    const value=input[k]*(1-strength)+wet*strength;out[k]=Math.max(-1,Math.min(1,value));
   }
  }
  return out;
 }finally{state.destroy();}
}
