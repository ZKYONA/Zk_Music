import {clipRange,type ClipTiming} from "./clips.ts";
import type {PcmTake} from "./pcm";
import {MAX_PCM_BYTES,MAX_PROJECT_BYTES} from "./studioLimits.ts";
export interface NativeWavInfo{sampleRate:48000;channels:1|2;frames:number}
/** Only canonical ZK PCM24 WAV files at the project rate qualify.
 * Other encodings and source rates use the existing browser decoder. */
export function nativeWavInfo(header:ArrayBuffer,size:number):NativeWavInfo|null{
 if(header.byteLength<44||!Number.isSafeInteger(size)||size<48||size>MAX_PROJECT_BYTES)return null;
 const v=new DataView(header),count=v.getUint16(22,true),align=count*3,data=v.getUint32(40,true);
 if(v.getUint32(0)!==0x52494646||v.getUint32(8)!==0x57415645||v.getUint32(12)!==0x666d7420||v.getUint32(16,true)!==16||v.getUint16(20,true)!==1||![1,2].includes(count)||v.getUint32(24,true)!==48000||v.getUint16(34,true)!==24||v.getUint16(32,true)!==align||v.getUint32(28,true)!==48000*align||v.getUint32(36)!==0x64617461||v.getUint32(4,true)!==size-8||data%align!==0||44+data+data%2!==size)return null;
 const frames=data/align;
 if(!frames||frames>48000*300+2)return null;
 return {sampleRate:48000,channels:count as 1|2,frames};
}
/** Read only the selected PCM bytes, and allocate only the selected frames.
 * No resampling or normalization. Input Blob is immutable. */
export async function decodeNativeClip(blob:Blob,clip:ClipTiming,budget=MAX_PCM_BYTES):Promise<PcmTake|null>{
 const info=nativeWavInfo(await blob.slice(0,44).arrayBuffer(),blob.size);
 if(!info)return null;
 const {frames,sampleRate,channels:count}=info,range=clipRange(clip,frames/sampleRate,sampleRate),length=range.last-range.first;
 if(!Number.isSafeInteger(length)||length<=0||!Number.isFinite(budget)||budget<0||length*count*4>Math.min(budget,MAX_PCM_BYTES))throw Error("El recorte supera el presupuesto PCM.");
 const stride=count*3,bytes=await blob.slice(44+range.first*stride,44+range.last*stride).arrayBuffer();
 if(bytes.byteLength!==length*stride)throw Error("Datos PCM incompletos.");
 const v=new DataView(bytes),channels=Array.from({length:count},()=>new Float32Array(length));
 for(let i=0;i<length;i++)for(let c=0;c<count;c++){
  const at=i*stride+c*3,raw=v.getUint8(at)|(v.getUint8(at+1)<<8)|(v.getUint8(at+2)<<16),signed=(raw<<8)>>8;
  channels[c][i]=signed/(signed<0?8388608:8388607);
 }
 return {sampleRate,channels};
}
