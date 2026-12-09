export interface InputSnapshot{rms:number;peak:number}
export interface MicCheck{status:"good"|"quiet"|"hot"|"clipping"|"no-signal";peakDb:number;voiceDb:number;noiseDb:number;contrastDb:number|null;message:string}
export function inputSnapshot(samples:Float32Array):InputSnapshot{
 if(!samples.length)throw Error("Entrada vacía.");
 let sum=0,peak=0;
 for(const x of samples){if(!Number.isFinite(x))throw Error("Muestra de entrada inválida.");sum+=x*x;peak=Math.max(peak,Math.abs(x));}
 return {rms:Math.sqrt(sum/samples.length),peak};
}
const db=(x:number)=>20*Math.log10(Math.max(1e-6,x));
/** Two user-controlled checks, silence then normal voice. Sampled windows
 * do not guarantee detection of every transient; no hardware gain changes. */
export function evaluateMicCheck(quiet:InputSnapshot[],voice:InputSnapshot[]):MicCheck{
 for(const list of [quiet,voice])if(list.length<8||list.length>200||list.some(x=>!Number.isFinite(x.rms)||!Number.isFinite(x.peak)||x.rms<0||x.peak<x.rms-1e-8))throw Error("Lecturas de micrófono insuficientes o inválidas.");
 const percentile=(a:InputSnapshot[],p:number)=>{const v=a.map(x=>x.rms).sort((x,y)=>x-y);return db(v[Math.floor((v.length-1)*p)]);};
 const noiseDb=percentile(quiet,.75),voiceDb=percentile(voice,.85),peakDb=db(Math.max(...voice.map(x=>x.peak))),contrastDb=voiceDb>-65?voiceDb-noiseDb:null;
 const status=peakDb>=db(.985)?"clipping":voiceDb< -65?"no-signal":peakDb> -3?"hot":peakDb< -24||voiceDb< -36?"quiet":"good";
 const messages={clipping:"Posible saturación: baja la ganancia física o de Windows y repite.", "no-signal":"No se detecta una señal vocal suficiente. Revisa la entrada.",hot:"Poco margen de pico. Reduce un poco la entrada.",quiet:"Nivel bajo. Acércate al micrófono o ajusta su ganancia.",good:"Nivel de entrada orientativo adecuado."};
 return {status,peakDb,voiceDb,noiseDb,contrastDb,message:messages[status]+(noiseDb> -40||contrastDb!==null&&contrastDb<18?" El contraste con el ruido ambiente es bajo; revisa la sala y repite ambas mediciones.":"")};
}
