import {COMPOSITION_STYLES,type CompositionStyle} from "./voiceProducer.ts";
import {HIT_PROFILES,type HitProfile} from "./hitLab.ts";
export const SIGNATURE_KEY="zk-music:signature:v1";
export interface Signature{enabled:boolean;composition:Record<CompositionStyle,number>;mix:Record<HitProfile,number>}
export function emptySignature():Signature{return {enabled:false,composition:{classic:0,melodic:0,rhythmic:0},mix:{balanced:0,club:0,natural:0}};}
export function sanitizeSignature(raw:unknown):Signature{
 const out=emptySignature();if(!raw||typeof raw!=="object"||Array.isArray(raw))return out;
 const data=raw as Partial<Signature>;out.enabled=data.enabled===true;
 for(const k of COMPOSITION_STYLES){const n=data.composition?.[k];if(Number.isInteger(n)&&n!>=0&&n!<=1000)out.composition[k]=n!;}
 for(const k of HIT_PROFILES){const n=data.mix?.[k];if(Number.isInteger(n)&&n!>=0&&n!<=1000)out.mix[k]=n!;}
 return out;
}
export function loadSignature():Signature{try{return sanitizeSignature(JSON.parse(localStorage.getItem(SIGNATURE_KEY)??"null"));}catch{return emptySignature();}}
export function saveSignature(s:Signature):boolean{try{localStorage.setItem(SIGNATURE_KEY,JSON.stringify(sanitizeSignature(s)));return true;}catch{return false;}}
export function recordSignature(s:Signature,choice:{kind:"composition";value:CompositionStyle}|{kind:"mix";value:HitProfile}):Signature{
 const next=sanitizeSignature(s);if(!next.enabled)return next;
 if(choice.kind==="composition"&&COMPOSITION_STYLES.includes(choice.value))next.composition[choice.value]=Math.min(1000,next.composition[choice.value]+1);
 if(choice.kind==="mix"&&HIT_PROFILES.includes(choice.value))next.mix[choice.value]=Math.min(1000,next.mix[choice.value]+1);
 return next;
}
function preference<T extends string>(choices:readonly T[],counts:Record<T,number>):T|undefined{
 const ranked=[...choices].sort((a,b)=>counts[b]-counts[a]);return counts[ranked[0]]>=2&&counts[ranked[0]]>counts[ranked[1]]?ranked[0]:undefined;
}
export function recommendSignature(s:Signature):{composition?:CompositionStyle;mix?:HitProfile}{
 return s.enabled?{composition:preference(COMPOSITION_STYLES,s.composition),mix:preference(HIT_PROFILES,s.mix)}:{};
}
