import type {PcmTake} from "./pcm";
export function splitDualCapture(take:PcmTake):{dry:PcmTake;wet:PcmTake}{
 const [dry,left,right]=take.channels;
 if(take.channels.length!==3||!dry||!left||!right||dry.length===0||left.length!==dry.length||right.length!==dry.length)throw new Error("Captura dual incompleta.");
 return {dry:{sampleRate:take.sampleRate,channels:[dry]},wet:{sampleRate:take.sampleRate,channels:[left,right]}};
}
