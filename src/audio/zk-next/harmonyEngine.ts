import type {MelodyBar,Pattern} from "./sequencer";
export const HARMONY_INSTRUMENTS=["soft","piano","guitar"] as const;
export type HarmonyInstrument=typeof HARMONY_INSTRUMENTS[number];
export interface HarmonyPart{enabled:boolean;instrument:HarmonyInstrument;volume:number;bars:number[][]}
export function validateHarmony(value:unknown):HarmonyPart{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Armonía inválida.");
 const h=value as HarmonyPart;
 if(typeof h.enabled!=="boolean"||!HARMONY_INSTRUMENTS.includes(h.instrument)||!Number.isFinite(h.volume)||h.volume<0||h.volume>100||!Array.isArray(h.bars)||h.bars.length<1||h.bars.length>16||h.bars.some(row=>!Array.isArray(row)||row.length!==0&&row.length!==3||new Set(row).size!==row.length||row.some(n=>!Number.isInteger(n)||n<48||n>76)))throw Error("Armonía inválida.");
 return {enabled:h.enabled,instrument:h.instrument,volume:h.volume,bars:h.bars.map(row=>[...row].sort((a,b)=>a-b))};
}
const pc=(n:number)=>((n%12)+12)%12;
/** Diatonic triads, compact inversions, deterministic minimum voice motion.
 * Penalize exact unisons with the lead, never modify the lead itself. */
export function harmonize(root:number,scale:"major"|"minor",degrees:number[],melodies:MelodyBar[]):number[][]{
 if(!Number.isInteger(root)||root<0||root>11||!["major","minor"].includes(scale)||degrees.length<1||degrees.length>16||degrees.length!==melodies.length||degrees.some(d=>!Number.isInteger(d)||d<0||d>6))throw Error("Progresión inválida.");
 const intervals=scale==="major"?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10];
 const choices=degrees.map(d=>{
  const pcs=[0,2,4].map(k=>pc(root+intervals[(d+k)%7]));
  const out:number[][]=[];
  for(let a=48;a<=64;a++)for(let b=a+1;b<=70;b++)for(let c=b+1;c<=76;c++){
   if(c-a>12||!pcs.includes(pc(a))||!pcs.includes(pc(b))||!pcs.includes(pc(c))||new Set([pc(a),pc(b),pc(c)]).size!==3)continue;
   out.push([a,b,c]);
  }
  if(!out.length)throw Error("No hay inversión válida.");return out;
 });
 const local=(notes:number[],bar:number)=>{const lead=melodies[bar].steps.flat();return .18*Math.abs(notes[1]-57)+.03*(notes[2]-notes[0])+.7*lead.filter(n=>notes.includes(n)).length;};
 const costs:number[][]=[],parents:number[][]=[];
 for(let i=0;i<choices.length;i++){costs[i]=[];parents[i]=[];for(let j=0;j<choices[i].length;j++){
  const current=choices[i][j];let best=Infinity,parent=-1;
  if(i===0)best=0;else for(let k=0;k<choices[i-1].length;k++){
   const cost=costs[i-1][k]+current.reduce((n,p,v)=>n+Math.abs(p-choices[i-1][k][v]),0);
   if(cost<best){best=cost;parent=k;}
  }
  costs[i][j]=best+local(current,i);parents[i][j]=parent;
 }}
 let at=costs.at(-1)!.reduce((best,v,i,a)=>v<a[best]?i:best,0);const result:number[][]=[];
 for(let i=choices.length-1;i>=0;i--){result.unshift([...choices[i][at]]);at=parents[i][at];}
 return result;
}
export function chordAtBar(h:HarmonyPart,bar:number):number[]{return h.bars[bar]??h.bars[bar%h.bars.length]??[];}
export function harmonyEvents(p:Pattern,bar:number):{step:number;pitch:number;length:number;velocity:number}[]{
 const h=p.harmony;if(!h?.enabled||h.volume<=0)return [];
 let local=bar,role="verse";for(const section of p.arrangement??[]){if(local<section.bars){role=section.role;break;}local-=section.bars;}
 const chord=chordAtBar(h,bar),attacks=role==="chorus"?[0,8]:[0],length=role==="chorus"?6.4:12.8,velocity=role==="chorus"?94:role==="intro"||role==="outro"?68:78;
 return attacks.flatMap(step=>chord.map(pitch=>({step,pitch,length,velocity})));
}
