import type {PcmTake} from "./pcm";
/** Read ordinary RIFF/WAVE PCM without a browser resampler.
 * Unsupported encodings (including extensible WAV) return null for browser fallback.
 * Malformed RIFF chunks fail explicitly, instead of allocating untrusted sizes.
 */
export function readPcmWav(buffer:ArrayBuffer):PcmTake|null{
 const v=new DataView(buffer),size=v.byteLength;
 if(size<12||v.getUint32(0)!==0x52494646||v.getUint32(8)!==0x57415645)return null;
 const limit=v.getUint32(4,true)+8;
 if(limit<12||limit>size)throw new Error("Cabecera WAV incompleta.");
 let format=-1,data=-1,dataSize=0,formatSize=0;
 for(let at=12;at<limit;){
  if(at+8>limit)throw new Error("Bloque WAV incompleto.");
  const id=v.getUint32(at),length=v.getUint32(at+4,true),start=at+8;
  const next=start+length+(length%2);
  if(next>limit)throw new Error("Bloque WAV truncado.");
  if(id===0x666d7420&&format<0){format=start;formatSize=length;}
  if(id===0x64617461&&data<0){data=start;dataSize=length;}
  at=next;
 }
 if(format<0||formatSize<16||data<0)throw new Error("WAV sin formato o datos.");
 const encoding=v.getUint16(format,true),count=v.getUint16(format+2,true),sampleRate=v.getUint32(format+4,true);
 const byteRate=v.getUint32(format+8,true),align=v.getUint16(format+12,true),bits=v.getUint16(format+14,true);
 if(!((encoding===1&&[8,16,24,32].includes(bits))||(encoding===3&&bits===32)))return null;
 if(count<1||count>2)return null;
 if(sampleRate<8000||sampleRate>192000||align!==count*bits/8||byteRate!==sampleRate*align||dataSize%align!==0)throw new Error("Formato PCM WAV inválido.");
 const frames=dataSize/align;
 if(frames<1||frames*count*4>128*1024*1024)throw new Error("El WAV decodificado está vacío o supera 128 MiB.");
 const channels=Array.from({length:count},()=>new Float32Array(frames)),bytes=bits/8;
 for(let i=0;i<frames;i++)for(let c=0;c<count;c++){
  const at=data+i*align+c*bytes;
  let n:number;
  if(encoding===3)n=v.getFloat32(at,true);
  else {
   let signed:number;
   if(bits===8)signed=v.getUint8(at)-128;
   else if(bits===16)signed=v.getInt16(at,true);
   else if(bits===24){const raw=v.getUint8(at)|(v.getUint8(at+1)<<8)|(v.getUint8(at+2)<<16);signed=(raw<<8)>>8;}
   else signed=v.getInt32(at,true);
   // Match the encoder's asymmetric full-scale endpoints for an exact 24-bit round trip.
   const scale=2**(bits-1);n=signed<0?signed/scale:signed/(scale-1);
  }
  channels[c][i]=Number.isFinite(n)?n:0;
 }
 return {sampleRate,channels};
}
