import type {PcmTake} from "./pcm";
/** Align one pre-fader clip to the full project timeline without changing channel layout. */
export function alignStem(take:PcmTake,offsetFrames:number,totalFrames:number):PcmTake{
 const {sampleRate,channels}=take;
 if(sampleRate!==48000||channels.length<1||channels.length>2||!channels.every(c=>c instanceof Float32Array&&c.length===channels[0].length))throw new Error("PCM de pista inválido.");
 if(!Number.isSafeInteger(offsetFrames)||offsetFrames<0||!Number.isSafeInteger(totalFrames)||totalFrames<1||totalFrames>sampleRate*300+2||offsetFrames+channels[0].length>totalFrames||totalFrames*channels.length*4>128*1024*1024)throw new Error("Longitud de pista incompatible con el proyecto.");
 return {sampleRate,channels:channels.map(c=>{const out=new Float32Array(totalFrames);out.set(c,offsetFrames);return out;})};
}
