import {SampleBankCache} from "./sampleBankCache";
import type {Drum,DrumKit,DrumBanks} from "./sequencer";
import {DRUMS} from "./sequencer";
const paths:Record<Exclude<DrumKit,"synth">,Record<Drum,string[]>>={
 "808":{kick:["808/kick.wav"],snare:["808/snare.wav"],hat:["808/hat.wav"],clap:["808/clap.wav"]},
 acoustic:{kick:["acoustic/kick1.flac","acoustic/kick2.flac"],snare:["acoustic/snare1.flac"],hat:["acoustic/hat1.flac","acoustic/hat2.flac"],clap:["808/clap.wav"]}
};
const cache=new SampleBankCache<DrumKit,DrumBanks>(8*1024*1024,bank=>Object.values(bank).reduce((n,variants)=>n+variants.reduce((v,channels)=>v+channels.reduce((b,c)=>b+c.byteLength,0),0),0));
export async function loadDrums(kit:DrumKit):Promise<DrumBanks>{
 if(kit==="synth")return {};
 return cache.get(kit,async()=>{
 const result:DrumBanks={},context=new OfflineAudioContext(2,1,48000);
 for(const kind of DRUMS){
  const variants:Float32Array[][]=[];
  for(const path of paths[kit][kind]){
   const response=await fetch(import.meta.env.BASE_URL+"instruments/drums/"+path,{signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw new Error("No se pudo cargar la batería: "+path);
   const bytes=await response.arrayBuffer();if(bytes.byteLength>2*1024*1024)throw new Error("Muestra de percusión demasiado grande.");
   const decoded=await context.decodeAudioData(bytes),length=Math.min(decoded.length,48000*2),count=Math.min(2,decoded.numberOfChannels);
   const channels=Array.from({length:count},(_,c)=>decoded.getChannelData(c).subarray(0,length));
   let peak=0;for(const c of channels)for(const x of c)if(Number.isFinite(x))peak=Math.max(peak,Math.abs(x));
   if(!length||!count||peak<1e-5)throw new Error("Muestra de percusión vacía.");
   let start=0;while(start<Math.min(length-1,4800)&&channels.every(c=>Math.abs(c[start])<peak*.004))start++;
   const gain=Math.min(6,.9/peak);
   variants.push(channels.map(c=>Float32Array.from(c.subarray(start),x=>Number.isFinite(x)?x*gain:0)));
  }
  result[kind]=variants;
 }
 return result;
 });
}
