import {SampleBankCache} from "./sampleBankCache";
import factory from "./factoryBanks.json";
import {validExtraSamples} from "./sampleSelection";
import type {InstrumentBanks,RecordedInstrument,InstrumentSample} from "./sequencer";
import {readCustomSample} from "./customSampler";
const notes:Record<Exclude<RecordedInstrument,"custom">,[string,number][]>={
 piano:[["C3",48],["A3",57],["C4",60],["A4",69],["C5",72]],
 guitar:[["G3",55],["C4",60],["G4",67],["C5",72]],
 flute:[["C4",60],["A4",69],["C5",72]],
 harp:[["G3",55],["A4",69],["C5",72]],
 "guitar-electric":[["C3",48],["C4",60],["A4",69],["C5",72]],
 violin:[["G3",55],["C4",60],["G4",67],["G5",79]],
 saxophone:[["D3",50],["C4",60],["G4",67],["G5",79]],
 trumpet:[["F3",53],["C4",60],["G4",67],["F5",77]]
};
const cache=new SampleBankCache<Exclude<RecordedInstrument,"custom">,InstrumentSample[]>(32*1024*1024,bank=>bank.reduce((n,s)=>n+s.channels.reduce((b,c)=>b+c.byteLength,0),0));
export async function loadInstruments(ids:readonly (RecordedInstrument|undefined)[],sampleId?:string,sampleIds?:string[]):Promise<InstrumentBanks>{
 const result:InstrumentBanks={};
 for(const id of new Set(ids.filter((x):x is RecordedInstrument=>!!x))){
  if(id==="custom"){if(!sampleId)throw new Error("Selecciona una muestra personal.");if(sampleIds!==undefined&&!validExtraSamples(sampleIds,sampleId))throw Error("Banco personal inválido.");result.custom=await Promise.all([sampleId,...(sampleIds??[])].map(readCustomSample));continue;}
  result[id]=await cache.get(id,async()=>{
   const context=new OfflineAudioContext(2,1,48000),bank:InstrumentSample[]=[];
   const entries=id==="piano"||id==="guitar"?factory.banks[id].map(x=>({path:"factory/"+id+"/"+x.file,root:x.root,velocity:x.velocity})):notes[id].map(([name,root])=>({path:id+"/"+name+".mp3",root,velocity:undefined}));
   let bankPeak=0;
   for(const {path,root,velocity} of entries){
    const response=await fetch(import.meta.env.BASE_URL+"instruments/"+path,{signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error("Falta una muestra de "+id+".");
    const bytes=await response.arrayBuffer();if(bytes.byteLength>2*1024*1024)throw new Error("Muestra demasiado grande.");
    const decoded=await context.decodeAudioData(bytes);
    const limit=Math.min(decoded.length,48000*6),count=Math.min(2,decoded.numberOfChannels);
    if(!limit||!count)throw new Error("Muestra vacía.");
    const channels=Array.from({length:count},(_,c)=>decoded.getChannelData(c).subarray(0,limit));
    let peak=0;for(const ch of channels)for(const x of ch)if(Number.isFinite(x))peak=Math.max(peak,Math.abs(x));
    if(peak<1e-5)throw new Error("Muestra silenciosa.");
    let start=0;while(start<Math.min(limit-1,5760)&&channels.every(ch=>Math.abs(ch[start])<peak*.005))start++;
    bankPeak=Math.max(bankPeak,peak);const gain=velocity===undefined?Math.min(4,.9/peak):1;
    bank.push({root,...(velocity===undefined?{}:{velocity,nativeDynamics:true}),channels:channels.map(ch=>Float32Array.from(ch.subarray(start),x=>Number.isFinite(x)?x*gain:0))});
   }
   if(id==="piano"||id==="guitar"){const gain=Math.min(4,.9/bankPeak);for(const sample of bank)for(const channel of sample.channels)for(let i=0;i<channel.length;i++)channel[i]*=gain;}
   return bank;
  });
 }
 return result;
}
