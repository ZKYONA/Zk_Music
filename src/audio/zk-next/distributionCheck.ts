import {reviewMaster,type MasterReport} from "./mastering.ts";
export interface DeliveryMetadata{title:string;artist:string;credits:string;isrc:string;explicit:boolean}
export interface DeliveryInspection{sampleRate:48000;bits:24;channels:2;frames:number;duration:number;peakDb:number;rmsDb:number;nearClipSamples:number;leadingQuietSeconds:number;trailingQuietSeconds:number;warnings:string[]}
export function cleanDeliveryMetadata(value:DeliveryMetadata):DeliveryMetadata{
 const clean=(s:string,max:number)=>{if(typeof s!=="string"||s.length>max||/[\x00-\x1f\x7f]/.test(s))throw Error("Metadatos inválidos.");return s.trim();};
 const title=clean(value.title,120),artist=clean(value.artist,120),credits=clean(value.credits,500),isrc=clean(value.isrc,20).toUpperCase().replace(/-/g,"");
 if(!title||!artist||isrc&&!/^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(isrc)||typeof value.explicit!=="boolean")throw Error("Completa título, artista y, si corresponde, ISRC con formato válido.");
 return {title,artist,credits,isrc,explicit:value.explicit};
}
/** Inspect the actual canonical WAV emitted by ZK, not merely its render report.
 * Reject unexpected encoding and incomplete headers; scan without PCM copies.
 * Not an external distribution certification or a true-peak measurement. */
export function inspectDeliveryWav(buffer:ArrayBuffer,master:MasterReport|null):DeliveryInspection{
 const v=new DataView(buffer),size=v.byteLength;
 if(size<50||size>128*1024*1024||v.getUint32(0)!==0x52494646||v.getUint32(4,true)!==size-8||v.getUint32(8)!==0x57415645||v.getUint32(12)!==0x666d7420||v.getUint32(16,true)!==16||v.getUint16(20,true)!==1||v.getUint16(22,true)!==2||v.getUint32(24,true)!==48000||v.getUint32(28,true)!==288000||v.getUint16(32,true)!==6||v.getUint16(34,true)!==24||v.getUint32(36)!==0x64617461||v.getUint32(40,true)!==size-44||(size-44)%6!==0)throw Error("Se esperaba el WAV estéreo 24 bits / 48 kHz generado por ZK.");
 const frames=(size-44)/6;if(frames>48000*300+2)throw Error("Duración fuera del límite de exportación.");
 let peak=0,sum=0,nearClipSamples=0,first=-1,last=-1;
 for(let i=0;i<frames;i++){
  let active=false;
  for(let c=0;c<2;c++){
   const at=44+i*6+c*3,raw=v.getUint8(at)|(v.getUint8(at+1)<<8)|(v.getUint8(at+2)<<16),signed=(raw<<8)>>8,x=signed/(signed<0?8388608:8388607),a=Math.abs(x);
   peak=Math.max(peak,a);sum+=x*x;if(a>=.985)nearClipSamples++;if(a>=.001)active=true;
  }
  if(active){if(first<0)first=i;last=i;}
 }
 const db=(x:number)=>20*Math.log10(Math.max(1e-6,x)),duration=frames/48000,peakDb=db(peak),rmsDb=db(Math.sqrt(sum/(frames*2))),leadingQuietSeconds=first<0?duration:first/48000,trailingQuietSeconds=last<0?duration:(frames-1-last)/48000;
 const warnings:string[]=[];
 if(peak<.001)warnings.push("No hay señal suficiente en el archivo.");
 if(nearClipSamples)warnings.push("Hay muestras próximas a saturación digital.");
 if(leadingQuietSeconds>=2||trailingQuietSeconds>=2)warnings.push("Revisa los extremos con baja señal; pueden ser intencionales.");
 if(!master)warnings.push("Exportación sin master: sonoridad y pico entre muestras no evaluados.");
 else {const valid=[master.estimatedPeakDbtp,master.targetLufs,master.limiterReductionDb].every(Number.isFinite)&&(master.outputLufs===null||Number.isFinite(master.outputLufs));if(!valid)warnings.push("Informe de master no válido.");else {const review=reviewMaster(master);if(review.status!=="ready")warnings.push(review.message);}}
 return {sampleRate:48000,bits:24,channels:2,frames,duration,peakDb,rmsDb,nearClipSamples,leadingQuietSeconds,trailingQuietSeconds,warnings};
}
export function deliveryManifest(metadata:DeliveryMetadata,inspection:DeliveryInspection,master:MasterReport|null,bpm:number){
 if(!Number.isFinite(bpm)||bpm<60||bpm>200)throw Error("Tempo inválido.");
 return {schema:"zk-delivery-v1",metadata:cleanDeliveryMetadata(metadata),bpm,audioFile:"master.wav",inspection,master,notes:"Informe técnico orientativo; metadatos separados del WAV. No certifica aprobación de distribuidoras, derechos ni ISRC asignado."};
}
