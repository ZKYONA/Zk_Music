import type {StudioTrack} from "./mixClient";
import {inferMixRole,type MixRole} from "./smartMix.ts";
import {FLAT_EQ} from "./trackEq.ts";
import {DEFAULT_FX} from "./track-fx.worklet.js";
type Target=Exclude<MixRole,"other">;
type Change="gain"|"reverb"|"bass"|"presence";
export interface MixCommand{target:Target;change:Change;delta:number}
export interface MixCommandPlan{label:string;patches:{id:string;name:string;patch:Partial<StudioTrack>;detail:string}[]}
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));
const targets:Record<string,Target>={voz:"voice","voz principal":"voice",voces:"voice",coro:"backing",coros:"backing",dobles:"backing",instrumental:"music",base:"music",beat:"music",bajo:"bass",bateria:"drums",percusion:"drums"};
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[.!]+$/,"").replace(/\s+/g," ");
export function parseMixCommand(input:string):MixCommand|null{
 if(typeof input!=="string"||input.length>160)return null;
 const s=normalize(input);
 const gain=/^(sube|baja|aumenta|reduce) (?:el |la |los |las )?(voz principal|voz|voces|coro|coros|dobles|instrumental|base|beat|bajo|bateria|percusion)(?: (\d+(?:[.,]\d+)?) db)?$/.exec(s);
 if(gain){const amount=gain[3]?Number(gain[3].replace(",",".")):2;if(!Number.isFinite(amount)||amount<.5||amount>6)return null;return {target:targets[gain[2]],change:"gain",delta:(gain[1]==="sube"||gain[1]==="aumenta"?1:-1)*amount};}
 const reverb=/^(mas|menos) reverb (?:en )?(?:la |los |el )?(voz|voz principal|voces|coro|coros|dobles)$/.exec(s);
 if(reverb)return {target:targets[reverb[2]],change:"reverb",delta:reverb[1]==="mas"?.08:-.08};
 if(/^(bajo mas potente|mas graves en el bajo|refuerza el bajo)$/.test(s))return {target:"bass",change:"bass",delta:2};
 if(/^(voz mas clara|mas presencia en la voz|dale presencia a la voz)$/.test(s))return {target:"voice",change:"presence",delta:1.5};
 if(/^(voz mas fuerte|mas fuerza a la voz|dale mas fuerza a la voz)$/.test(s))return {target:"voice",change:"gain",delta:2};
 return null;
}
function role(t:StudioTrack,overrides:Record<string,MixRole>):MixRole{
 if(overrides[t.id])return overrides[t.id];
 return t.group==="vocals"?"voice":t.group==="backing"?"backing":t.group==="bass"?"bass":t.group==="drums"?"drums":t.group==="instruments"?"music":inferMixRole(t.name);
}
export function planMixCommand(input:string,tracks:StudioTrack[],overrides:Record<string,MixRole>={}):MixCommandPlan{
 const command=parseMixCommand(input);
 if(!command)throw Error("Instrucción no reconocida. Prueba «sube la voz 2 dB», «baja la instrumental», «más reverb en la voz» o «voz más clara». Un cambio por vez.");
 const matches=tracks.filter(t=>role(t,overrides)===command.target);
 if(!matches.length)throw Error(command.target==="bass"?"No hay una pista de bajo independiente. No se puede cambiar solo el bajo de una instrumental ya mezclada.":"No hay pistas asignadas a ese elemento.");
 const patches:MixCommandPlan["patches"]=[];
 for(const t of matches){
  let patch:Partial<StudioTrack>,detail:string;
  if(command.change==="gain"){const value=clamp(t.gainDb+command.delta,-36,12);if(value===t.gainDb)continue;patch={gainDb:value};detail=t.gainDb.toFixed(1)+" → "+value.toFixed(1)+" dB";}
  else if(command.change==="reverb"){const fx=t.fx??DEFAULT_FX,value=clamp(fx.reverb+command.delta,0,1);if(value===fx.reverb)continue;patch={fx:{...fx,reverb:value}};detail="Reverb "+Math.round(fx.reverb*100)+"% → "+Math.round(value*100)+"%";}
  else{const eq=t.eq??FLAT_EQ,band=command.change==="bass"?"low":"mid",value=clamp(eq[band]+command.delta,-12,12);if(value===eq[band])continue;patch={eq:{...eq,[band]:value,...(command.change==="presence"?{midHz:2400,midQ:1}:{}),...(command.change==="bass"?{lowHz:95,lowQ:.8}:{})}};detail=(band==="low"?"Graves":"Presencia")+" "+eq[band].toFixed(1)+" → "+value.toFixed(1)+" dB";}
  patches.push({id:t.id,name:t.name,patch,detail});
 }
 if(!patches.length)throw Error("Las pistas ya están en el límite del ajuste.");
 return {label:"Ajuste local · "+patches.length+" pistas",patches};
}
