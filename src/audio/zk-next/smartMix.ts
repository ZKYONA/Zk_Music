import {MAX_TRACKS} from "./studioLimits.ts";
import type {TrackEq} from "./trackEq";
import type {TrackCompressor} from "./track-compressor.worklet.js";
export const MIX_ROLES=["voice","backing","bass","drums","music","other"] as const;
export type MixRole=typeof MIX_ROLES[number];
export const MIX_ROLE_NAMES:Record<MixRole,string>={voice:"Voz principal",backing:"Coros / dobles",bass:"Bajo",drums:"Batería",music:"Instrumental",other:"Otro / neutro"};
export const MIX_STYLES=["balanced","urban","acoustic"] as const;
export type MixStyle=typeof MIX_STYLES[number];
export const MIX_STYLE_NAMES:Record<MixStyle,string>={balanced:"Equilibrado",urban:"Urbano / trap",acoustic:"Acústico / natural"};
export interface ClipLevels {peakDb:number;activeRmsDb:number|null}
export interface SmartSettings {gainDb:number;eq:TrackEq;compressor?:TrackCompressor}
const db=(value:number)=>20*Math.log10(Math.max(1e-12,value));
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
export function inferMixRole(name:string):MixRole{
 const n=name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[_-]+/g," ");
 if(/\b(coro[s]?|backing|backups?|ad[ -]?libs?|dobles?|harmon(?:y|ies)|armonias?)\b/.test(n))return "backing";
 if(/\b(voz|vocal[s]?|voice|lead vocal|rap|acapella|a cappella)\b/.test(n))return "voice";
 if(/\b(bass|bajo|subbass|sub bass)\b/.test(n))return "bass";
 if(/\b(drums?|bateria|percusion|kick|snare|hi[ -]?hat|clap|bombo|caja)\b/.test(n))return "drums";
 if(/\b(beat|instrumental|piano|guitar|guitarra|flute|flauta|harp|arpa|strings|synth|music|melodia)\b/.test(n))return "music";
 return "other";
}
/** 100 ms blocks, excluding very quiet blocks relative to the clip's loudest block. */
export function measureClip(channels:readonly Float32Array[],sampleRate:number,start=0,end=channels[0]?.length??0):ClipLevels{
 if(![1,2].includes(channels.length)||!Number.isFinite(sampleRate)||sampleRate<8000||sampleRate>192000||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||channels.some(c=>end>c.length))throw new Error("Clip inválido.");
 const block=Math.round(sampleRate/10),energies:{sum:number;count:number}[]=[];let peak=0,maxMean=0;
 for(let first=start;first<end;first+=block){
  const last=Math.min(end,first+block);let sum=0;
  for(const c of channels)for(let i=first;i<last;i++){const x=Number.isFinite(c[i])?c[i]:0;peak=Math.max(peak,Math.abs(x));sum+=x*x;}
  const count=(last-first)*channels.length,mean=sum/count;
  maxMean=Math.max(maxMean,mean);energies.push({sum,count});
 }
 if(peak<.001||maxMean<1e-7)return {peakDb:db(peak),activeRmsDb:null};
 const threshold=Math.max(1e-7,maxMean*.001);let sum=0,count=0;
 for(const b of energies)if(b.sum/b.count>=threshold){sum+=b.sum;count+=b.count;}
 return {peakDb:db(peak),activeRmsDb:count?db(Math.sqrt(sum/count)):null};
}
export function smartSettings(level:ClipLevels,role:MixRole,style:MixStyle,activeCount:number):SmartSettings|null{
 if(!MIX_ROLES.includes(role)||!MIX_STYLES.includes(style)||!Number.isInteger(activeCount)||activeCount<1||activeCount>MAX_TRACKS||!Number.isFinite(level.peakDb))throw new Error("Parámetros de mezcla inválidos.");
 if(level.activeRmsDb===null)return null;
 if(!Number.isFinite(level.activeRmsDb))throw new Error("Nivel inválido.");
 const target:Record<MixRole,number>={voice:-20,backing:-27,bass:-24,drums:-23,music:-25,other:-25};
 const eq:Record<MixRole,TrackEq>={voice:{low:-2,mid:1.5,high:1.5,highpass:80},backing:{low:-2,mid:-1,high:1,highpass:120},bass:{low:1,mid:-1,high:0,highpass:0},drums:{low:0,mid:-1,high:1,highpass:0},music:{low:-1,mid:-1,high:0,highpass:40},other:{low:0,mid:0,high:0,highpass:0}};
 const comp:Partial<Record<MixRole,TrackCompressor>>={voice:{threshold:-20,ratio:3,attack:12,release:110,makeup:0},backing:{threshold:-22,ratio:2.5,attack:15,release:130,makeup:0},bass:{threshold:-18,ratio:3,attack:25,release:130,makeup:0},drums:{threshold:-14,ratio:2,attack:30,release:100,makeup:0},music:{threshold:-16,ratio:1.5,attack:25,release:150,makeup:0}};
 const e={...eq[role]},c=comp[role]?{...comp[role]!}:undefined;
 let wanted=target[role];
 if(style==="urban"){if(role==="bass"||role==="drums")wanted+=2;if(role==="voice"){wanted+=1;e.high+=.5;if(c)c.ratio=3.5;}}
 if(style==="acoustic"){if(c)c.ratio=Math.max(1.3,c.ratio*.7);e.low*=.5;e.mid*=.5;e.high*=.5;}
 // Leave headroom as track count grows. Conservative source-peak guard, not a limiter.
 const headroom=Math.max(0,3*Math.log2(activeCount));
 const ceiling=-6-headroom-Math.max(0,e.low,e.mid,e.high);
 const gainDb=clamp(Math.floor(Math.min(wanted-level.activeRmsDb-headroom,ceiling-level.peakDb)*2)/2,-36,12);
 return {gainDb,eq:e,compressor:c};
}
