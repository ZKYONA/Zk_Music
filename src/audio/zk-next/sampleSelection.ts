import type {InstrumentSample} from "./sequencer";
export const validVelocityLayer=(v:unknown):v is number=>typeof v==="number"&&Number.isInteger(v)&&v>=1&&v<=127;
export const validExtraSamples=(v:unknown,primary:string|undefined):v is string[]=>Array.isArray(v)&&v.length<=11&&new Set(v).size===v.length&&v.every(x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x)&&x!==primary);
/** Prefer the nearest pitch root, then the nearest recorded dynamic layer.
 * Cycle only among independent recordings in the selected root/layer.
 * The stable bank order makes exported PCM reproducible. */
export function chooseSample(bank:InstrumentSample[],note:number,velocity:number,counters:Map<string,number>,scope:string):InstrumentSample{
 if(!bank.length)throw Error("Banco vacío.");
 const root=bank.reduce((a,b)=>Math.abs(b.root-note)<Math.abs(a.root-note)?b:a).root;
 const roots=bank.filter(x=>x.root===root),target=Math.max(1,Math.min(127,Math.round(velocity*127)));
 const level=roots.reduce((a,b)=>Math.abs((b.velocity??100)-target)<Math.abs((a.velocity??100)-target)?b:a).velocity??100;
 const candidates=roots.filter(x=>(x.velocity??100)===level);
 const key=scope+":"+root+":"+level,counter=counters.get(key)??0;
 counters.set(key,(counter+1)%candidates.length);
 return candidates[counter%candidates.length];
}
