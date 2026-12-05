// Shared zero-lookahead, stereo-linked peak compressor.
export function validCompressor(c){
 return !!c&&typeof c==="object"&&[c.threshold,c.ratio,c.attack,c.release,c.makeup].every(Number.isFinite)&&c.threshold>=-60&&c.threshold<=0&&c.ratio>=1&&c.ratio<=20&&c.attack>=1&&c.attack<=100&&c.release>=20&&c.release<=500&&c.makeup>=0&&c.makeup<=12;
}
export function createCompressor(c,sr){
 if(!validCompressor(c)||!Number.isFinite(sr)||sr<8000||sr>192000)throw new Error("Compresor inválido.");
 return {threshold:10**(c.threshold/20),exponent:1/c.ratio-1,attack:Math.exp(-1/(sr*c.attack*.001)),release:Math.exp(-1/(sr*c.release*.001)),makeup:10**(c.makeup/20),gain:1};
}
export function compressBlock(input,output,state){
 const n=output[0]?.length??0;
 for(let i=0;i<n;i++){
  let peak=0;
  for(let c=0;c<output.length;c++){const x=input[c]?.[i]??0;if(Number.isFinite(x))peak=Math.max(peak,Math.abs(x));}
  const target=peak>state.threshold?Math.pow(peak/state.threshold,state.exponent):1;
  const a=target<state.gain?state.attack:state.release;
  state.gain=a*state.gain+(1-a)*target;
  for(let c=0;c<output.length;c++){const x=input[c]?.[i]??0;output[c][i]=(Number.isFinite(x)?x:0)*state.gain*state.makeup;}
 }
}
if(typeof AudioWorkletProcessor!=="undefined"){
 class ZkTrackCompressor extends AudioWorkletProcessor{
  constructor(options){super();this.state=createCompressor(options.processorOptions,sampleRate);}
  process(inputs,outputs){compressBlock(inputs[0]??[],outputs[0]??[],this.state);return true;}
 }
 registerProcessor("zk-track-compressor",ZkTrackCompressor);
}
