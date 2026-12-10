import {cleanFrames,type FrameDenoiser} from "./neuralFrames.ts";
export type NeuralGuardStatus="accepted"|"no-evidence"|"rejected"|"too-long"|"unavailable";
export interface NeuralGuardReport{status:NeuralGuardStatus;quietReductionDb:number|null;activeLossDb:number|null}
const report=(status:NeuralGuardStatus,quietReductionDb:number|null=null,activeLossDb:number|null=null):NeuralGuardReport=>({status,quietReductionDb,activeLossDb});
const db=(ratio:number)=>10*Math.log10(Math.max(1e-12,ratio));
/** Guarded, optional denoising. RMS contrast is only a proxy for noise:
 * do not interpret quiet windows as guaranteed speech-free material. */
export function guardedNeuralClean(input:Float32Array,create:()=>FrameDenoiser,strength:number):{output:Float32Array;report:NeuralGuardReport}{
 const unchanged=(status:NeuralGuardStatus)=>({output:input,report:report(status)});
 if(input.length>48000*30)return unchanged("too-long");
 if(input.length<24000||!Number.isFinite(strength)||strength<=0||strength>.55||input.some(x=>!Number.isFinite(x)||Math.abs(x)>1))return unchanged("no-evidence");
 const window=960,energy:number[]=[];
 for(let i=0;i+window<=input.length;i+=window){let sum=0;for(let j=i;j<i+window;j++)sum+=input[j]**2;energy.push(sum/window);}
 const sorted=[...energy].sort((a,b)=>a-b),floor=sorted[Math.floor((sorted.length-1)*.2)],high=sorted[Math.floor((sorted.length-1)*.85)];
 if(floor<1e-8||high<1e-5||high<floor*16)return unchanged("no-evidence");
 const quiet=energy.map((x,i)=>x<=floor*2&&[i-1,i+1].every(j=>j<0||j>=energy.length||energy[j]<=floor*2));
 const active=energy.map(x=>x>=high*.35);
 if(quiet.filter(Boolean).length<8||active.filter(Boolean).length<8)return unchanged("no-evidence");
 let output:Float32Array;try{output=cleanFrames(input,create(),strength);}catch{return unchanged("unavailable");}
 let qi=0,qo=0,ai=0,ao=0,cross=0,worst=0;
 for(let i=0;i<energy.length;i++){if(!quiet[i]&&!active[i])continue;let a=0,b=0,ab=0;
  for(let j=i*window;j<(i+1)*window;j++){a+=input[j]**2;b+=output[j]**2;ab+=input[j]*output[j];}
  if(quiet[i]){qi+=a;qo+=b;}
  if(active[i]){ai+=a;ao+=b;cross+=ab;worst=Math.max(worst,Math.abs(db(b/Math.max(a,1e-12))));}
 }
 const reduction=-db(qo/Math.max(qi,1e-12)),loss=-db(ao/Math.max(ai,1e-12)),similarity=cross/Math.sqrt(ai*ao);
 // Require measured quiet-window improvement and keep active energy and
 // waveform similarity near the original; otherwise preserve the input.
 if(!Number.isFinite(similarity)||reduction<1||Math.abs(loss)>1.5||worst>3||similarity<.96)return {output:input,report:report("rejected",reduction,loss)};
 return {output,report:report("accepted",reduction,loss)};
}
