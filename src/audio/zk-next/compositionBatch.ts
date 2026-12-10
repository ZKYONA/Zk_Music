import type {CompositionStyle} from "./voiceProducer";
export interface CompositionFailure{style:CompositionStyle}
const styles=["classic","melodic","rhythmic"] as const;
/** Sequential and bounded: retain completed renders if an alternative fails.
 * A partial batch is for manual audition only, never auto-selection. */
export async function buildCompositionBatch<T extends {style:CompositionStyle}>(build:(style:CompositionStyle)=>Promise<T>,progress?:(style:CompositionStyle,index:number)=>void):Promise<{versions:T[];failures:CompositionFailure[]}>{
 const versions:T[]=[],failures:CompositionFailure[]=[];
 for(let i=0;i<styles.length;i++){const style=styles[i];progress?.(style,i);
  try{const candidate=await build(style);if(candidate.style!==style)throw Error("Estilo inesperado.");versions.push(candidate);}
  catch{failures.push({style});}
 }
 return {versions,failures};
}
