import {DRUM_GROOVES,drumGestures,type DrumGroove} from "./drumPerformance.ts";
import {validateHarmony,harmonyEvents,type HarmonyPart} from "./harmonyEngine.ts";
import {chooseSample,validVelocityLayer,validExtraSamples} from "./sampleSelection.ts";
import {planLegato,legatoEnvelope,type LegatoLink} from "./instrumentLegato.ts";
import {findSustainLoop,sustainedInstrument,sustainSample,cubicSample} from "./instrumentSustain.ts";
import {BASS_STYLES,bassGateSteps,bassVelocity,bassSample,planBassGlide,bassGlidePhase,kickClearance,type BassGlide,type BassStyle} from "./bassExpression.ts";
import {sampleExpression,expressionFilter,chordGesture,planSustainGesture} from "./instrumentExpression.ts";
import type {PcmTake} from "./pcm";
export const DRUMS=["kick","snare","hat","clap"] as const;
export type Drum=typeof DRUMS[number];
export const DRUM_KITS=["synth","808","acoustic"] as const;
export type DrumKit=typeof DRUM_KITS[number];
export type DrumBanks=Partial<Record<Drum,Float32Array[][]>>;
export type MelodyVoice="keys"|"pluck"|"soft";
export const RECORDED_INSTRUMENTS=["piano","guitar","flute","harp","guitar-electric","violin","saxophone","trumpet","custom"] as const;
export type RecordedInstrument=typeof RECORDED_INSTRUMENTS[number];
export interface InstrumentSample {root:number;channels:Float32Array[];velocity?:number;nativeDynamics?:boolean}
export type InstrumentBanks=Partial<Record<RecordedInstrument,InstrumentSample[]>>;
export const INSTRUMENT_NAMES:Record<RecordedInstrument,string>={piano:"Piano vertical · multicapa",guitar:"Guitarra acústica de acero · multicapa",flute:"Flauta",harp:"Arpa","guitar-electric":"Guitarra eléctrica",violin:"Violín",saxophone:"Saxofón",trumpet:"Trompeta",custom:"Sampler personal"};
export interface Melody {enabled:boolean;voice:MelodyVoice;length:1|2|4;volume:number;steps:number[][];velocities?:Record<string,number>;durations?:Record<string,number>;instrument?:RecordedInstrument;sampleId?:string;sampleIds?:string[];layer?:RecordedInstrument;layerVolume?:number;legato?:boolean}
export type MelodyBar=Pick<Melody,"steps"|"velocities"|"durations">;
export const DEFAULT_MELODY:Melody={enabled:false,voice:"keys",length:2,volume:65,steps:Array.from({length:16},()=>[])};
export const SECTION_ROLES=["intro","verse","chorus","bridge","outro"] as const;
export type SectionRole=typeof SECTION_ROLES[number];
export interface SongSection {role:SectionRole;bars:1|2|4|8|16}
export const SECTION_NAMES:Record<SectionRole,string>={intro:"Intro",verse:"Verso",chorus:"Coro",bridge:"Puente",outro:"Final"};
export const DEFAULT_ARRANGEMENT:SongSection[]=[{role:"intro",bars:2},{role:"verse",bars:8},{role:"chorus",bars:8},{role:"bridge",bars:4},{role:"chorus",bars:8},{role:"outro",bars:2}];
export interface Pattern {bpm:number;bars:number;swing:number;drums:Record<Drum,boolean[]>;notes:(number|null)[];bass:boolean;bassStyle?:BassStyle;bassMotion?:boolean;melody?:Melody;melodyBars?:Record<string,MelodyBar>;bassBars?:Record<string,(number|null)[]>;harmony?:HarmonyPart;humanize?:number;arrangement?:SongSection[];drumKit?:DrumKit;drumGroove?:DrumGroove;drumLevels?:Record<Drum,number>}
export const DEFAULT_PATTERN:Pattern={bpm:140,bars:4,swing:0,drums:{kick:[true,false,false,false,false,false,true,false,true,false,false,false,false,false,true,false],snare:[false,false,false,false,true,false,false,false,false,false,false,false,true,false,false,false],hat:Array.from({length:16},(_,i)=>i%2===0),clap:Array(16).fill(false)},notes:[36,null,null,null,36,null,null,39,41,null,null,null,39,null,34,null],bass:false};
/** Validate and copy an untrusted pattern without retaining arbitrary properties. */
export function validatePattern(value:unknown):Pattern{
 if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Patrón inválido.");
 const p=value as Pattern;
 if(!Number.isFinite(p.bpm)||p.bpm<60||p.bpm>200||![1,2,4,8,16].includes(p.bars)||!Number.isFinite(p.swing)||p.swing<0||p.swing>50||typeof p.bass!=="boolean"||!p.drums||!DRUMS.every(d=>Array.isArray(p.drums[d])&&p.drums[d].length===16&&p.drums[d].every(v=>typeof v==="boolean"))||!Array.isArray(p.notes)||p.notes.length!==16||p.notes.some(n=>n!==null&&(!Number.isInteger(n)||n<24||n>84)))throw new Error("Patrón inválido.");
 if(p.bassMotion!==undefined&&typeof p.bassMotion!=="boolean")throw Error("Movimiento de bajo inválido.");
 if(p.bassStyle!==undefined&&!BASS_STYLES.includes(p.bassStyle))throw Error("Articulación de bajo inválida.");
 if(p.humanize!==undefined&&(!Number.isFinite(p.humanize)||p.humanize<0||p.humanize>100))throw new Error("Humanización inválida.");
 if(p.arrangement!==undefined&&(!Array.isArray(p.arrangement)||!p.arrangement.length||p.arrangement.length>8||p.arrangement.some(a=>!a||!SECTION_ROLES.includes(a.role)||![1,2,4,8,16].includes(a.bars))||p.arrangement.reduce((n,a)=>n+a.bars,0)>32))throw new Error("Arreglo inválido: máximo 32 compases y 8 secciones.");
 if(p.drumGroove!==undefined&&!DRUM_GROOVES.includes(p.drumGroove))throw Error("Groove de batería inválido.");
 if(p.drumKit!==undefined&&!DRUM_KITS.includes(p.drumKit))throw new Error("Kit inválido.");
 if(p.drumLevels!==undefined&&(!p.drumLevels||!DRUMS.every(d=>Number.isFinite(p.drumLevels![d])&&p.drumLevels![d]>=0&&p.drumLevels![d]<=100)))throw new Error("Niveles de batería inválidos.");
 const m=p.melody;
 if(m!==undefined&&(!m||!["keys","pluck","soft"].includes(m.voice)||![1,2,4].includes(m.length)||typeof m.enabled!=="boolean"||!Number.isFinite(m.volume)||m.volume<0||m.volume>100||!Array.isArray(m.steps)||m.steps.length!==16||!m.steps.every(row=>Array.isArray(row)&&row.length<=4&&new Set(row).size===row.length&&row.every(n=>Number.isInteger(n)&&n>=48&&n<=83))))throw new Error("Melodía inválida.");
 if(m?.sampleIds!==undefined&&(m.instrument!=="custom"||!validExtraSamples(m.sampleIds,m.sampleId)))throw Error("Banco personal inválido.");
 if(m?.legato!==undefined&&typeof m.legato!=="boolean")throw Error("Articulación legato inválida.");
 if(m?.velocities!==undefined&&(!m.velocities||typeof m.velocities!=="object"||Array.isArray(m.velocities)||Object.entries(m.velocities).length>64||Object.entries(m.velocities).some(([key,v])=>{const match=/^(0|[1-9]|1[0-5]):([4-7][0-9]|8[0-3])$/.exec(key);return !match||!m.steps[+match[1]].includes(+match[2])||!Number.isInteger(v)||v<1||v>127;})))throw new Error("Velocidades MIDI inválidas.");
 if(m?.durations!==undefined&&(!m.durations||typeof m.durations!=="object"||Array.isArray(m.durations)||Object.entries(m.durations).length>64||Object.entries(m.durations).some(([key,v])=>{const match=/^(0|[1-9]|1[0-5]):([4-7][0-9]|8[0-3])$/.exec(key);return !match||!m.steps[+match[1]].includes(+match[2])||!Number.isFinite(v)||v<.25||v>16;})))throw new Error("Duraciones MIDI inválidas.");
 if(m&&(m.instrument==="custom"&&!(typeof m.sampleId==="string"&&/^[a-f0-9]{64}$/.test(m.sampleId))||m.layer==="custom"||m.instrument!==undefined&&!RECORDED_INSTRUMENTS.includes(m.instrument)||m.layer!==undefined&&!RECORDED_INSTRUMENTS.includes(m.layer)||m.layerVolume!==undefined&&(!Number.isFinite(m.layerVolume)||m.layerVolume<0||m.layerVolume>100)))throw new Error("Instrumento inválido.");
 const harmony=p.harmony===undefined?undefined:validateHarmony(p.harmony);
 let bassBars:Record<string,(number|null)[]>|undefined;
 if(p.bassBars!==undefined){
  if(!p.bassBars||typeof p.bassBars!=="object"||Array.isArray(p.bassBars)||Object.keys(p.bassBars).length>15)throw Error("Compases de bajo inválidos.");
  bassBars={};
  for(const [key,notes] of Object.entries(p.bassBars)){if(!/^(?:[1-9]|1[0-5])$/.test(key)||!Array.isArray(notes)||notes.length!==16||notes.some(n=>n!==null&&(!Number.isInteger(n)||n<24||n>84)))throw Error("Compás de bajo inválido.");bassBars[key]=[...notes];}
 }
 let melodyBars:Record<string,MelodyBar>|undefined;
 if(p.melodyBars!==undefined){
  if(!m||!p.melodyBars||typeof p.melodyBars!=="object"||Array.isArray(p.melodyBars)||Object.keys(p.melodyBars).length>15)throw new Error("Compases melódicos inválidos.");
  melodyBars={};
  for(const [key,bar] of Object.entries(p.melodyBars)){
   if(!/^(?:[1-9]|1[0-5])$/.test(key)||!bar||typeof bar!=="object"||Array.isArray(bar))throw new Error("Compás melódico inválido.");
   const v=validatePattern({...DEFAULT_PATTERN,melody:{...m,steps:bar.steps,velocities:bar.velocities,durations:bar.durations}}).melody!;
   melodyBars[key]=copyMelodyNotes(v);
  }
 }
 const drums={kick:[...p.drums.kick],snare:[...p.drums.snare],hat:[...p.drums.hat],clap:[...p.drums.clap]};
 return {bpm:p.bpm,bars:p.bars,swing:p.swing,bass:p.bass,drums,notes:[...p.notes],...(p.bassStyle?{bassStyle:p.bassStyle}:{}),...(p.bassMotion===undefined?{}:{bassMotion:p.bassMotion}),...(p.drumKit?{drumKit:p.drumKit}:{}),...(p.drumGroove?{drumGroove:p.drumGroove}:{}),...(p.drumLevels?{drumLevels:Object.fromEntries(DRUMS.map(d=>[d,p.drumLevels![d]])) as Record<Drum,number>}:{}),...(p.arrangement?{arrangement:p.arrangement.map(a=>({role:a.role,bars:a.bars}))}:{}),...(p.humanize!==undefined?{humanize:p.humanize}:{}),...(melodyBars===undefined?{}:{melodyBars}),...(bassBars===undefined?{}:{bassBars}),...(harmony===undefined?{}:{harmony}),...(m?{melody:{enabled:m.enabled,voice:m.voice,length:m.length,volume:m.volume,steps:m.steps.map(row=>[...row]),...(m.velocities===undefined?{}:{velocities:{...m.velocities}}),...(m.durations===undefined?{}:{durations:{...m.durations}}),...(m.instrument?{instrument:m.instrument}:{}),...(m.instrument==="custom"?{sampleId:m.sampleId,...(m.sampleIds?.length?{sampleIds:[...m.sampleIds]}:{})}:{}),...(m.layer?{layer:m.layer}:{}),...(m.layerVolume!==undefined?{layerVolume:m.layerVolume}:{}),...(m.legato!==undefined?{legato:m.legato}:{})}}:{})};
}
export function encodePattern(pattern:Pattern):string{return JSON.stringify({format:"zkbeat",version:1,pattern:validatePattern(pattern)},null,pattern.melodyBars?0:2);}
export function decodePattern(text:string):Pattern{
 if(text.length>65536)throw new Error("Archivo de patrón demasiado grande.");
 let data:unknown;try{data=JSON.parse(text);}catch{throw new Error("El archivo no contiene un patrón JSON válido.");}
 if(!data||typeof data!=="object"||Array.isArray(data))throw new Error("Formato de patrón inválido.");
 const file=data as {format:unknown;version:unknown;pattern:unknown};
 if(file.format!=="zkbeat"||file.version!==1)throw new Error("Versión de patrón incompatible.");
 return validatePattern(file.pattern);
}
export function noteDurationSteps(m:Melody,step:number,note:number):number{return m.durations?.[step+":"+note]??m.length*.9;}
export function songBars(p:Pattern):number{return p.arrangement?.reduce((n,a)=>n+a.bars,0)??p.bars;}
export function copyMelodyNotes(m:MelodyBar):MelodyBar{return {steps:m.steps.map(row=>[...row]),...(m.velocities===undefined?{}:{velocities:{...m.velocities}}),...(m.durations===undefined?{}:{durations:{...m.durations}})};}
export function melodyAtBar(p:Pattern,bar:number):Melody{
 const base=p.melody??DEFAULT_MELODY,override=p.melodyBars?.[String(bar)];
 return override?{...base,steps:override.steps,velocities:override.velocities,durations:override.durations}:base;
}
export function editMelodyBar(p:Pattern,bar:number,change:(m:Melody)=>Melody):Pattern{
 if(!Number.isInteger(bar)||bar<0||bar>15)throw new Error("Compás fuera del editor.");
 const base=p.melody??DEFAULT_MELODY,notes=copyMelodyNotes(change(melodyAtBar(p,bar)));
 if(bar===0)return {...p,melody:{...base,steps:notes.steps,velocities:notes.velocities,durations:notes.durations}};
 return {...p,melody:base,melodyBars:{...p.melodyBars,[String(bar)]:notes}};
}
export function resetMelodyBar(p:Pattern,bar:number):Pattern{if(bar<1||bar>15||!Number.isInteger(bar))return p;const bars={...p.melodyBars};delete bars[String(bar)];return {...p,melodyBars:Object.keys(bars).length?bars:undefined};}
export function bassAtBar(p:Pattern,bar:number):(number|null)[]{return p.bassBars?.[String(bar)]??p.notes;}
export function editBassBar(p:Pattern,bar:number,step:number,note:number|null):Pattern{
 if(!Number.isInteger(bar)||bar<0||bar>15||!Number.isInteger(step)||step<0||step>15||note!==null&&(!Number.isInteger(note)||note<24||note>84))throw Error("Nota de bajo inválida.");
 const notes=bassAtBar(p,bar).map((n,i)=>i===step?note:n);
 return bar===0?{...p,notes}:{...p,bassBars:{...p.bassBars,[String(bar)]:notes}};
}
/** A shared bar score keeps MIDI and WAV arrangement decisions identical. */
export function scoreBar(p:Pattern,bar:number):Pattern{
 if(p.bassBars?.[String(bar)])p={...p,notes:bassAtBar(p,bar)};
 if(p.melody&&p.melodyBars?.[String(bar)])p={...p,melody:melodyAtBar(p,bar)};
 if(!p.arrangement)return p;
 let section=p.arrangement[0],local=bar;
 for(const candidate of p.arrangement){section=candidate;if(local<candidate.bars)break;local-=candidate.bars;}
 const role=section.role,last=local===section.bars-1;
 const drums={kick:[...p.drums.kick],snare:[...p.drums.snare],hat:[...p.drums.hat],clap:[...p.drums.clap]};
 const mute=(d:Drum)=>{drums[d]=Array(16).fill(false);};
 let bass=p.bass;
 let melody=p.melody?{...p.melody,steps:p.melody.steps.map(row=>[...row])}:undefined;
 if(role==="intro"||role==="outro"){mute("kick");mute("snare");mute("clap");bass=false;drums.hat=drums.hat.map((v,i)=>v&&i%4===0);if(melody){melody.volume*=role==="intro"?.86:.68;melody.layer=undefined;}}
 else if(role==="verse"){mute("clap");drums.hat=drums.hat.map((v,i)=>v&&i%2===0);if(melody){melody.volume*=.82;melody.layer=undefined;}}
 else if(role==="bridge"){mute("kick");mute("clap");bass=false;if(melody){melody.volume*=.78;melody.steps=melody.steps.map((row,i)=>i%4===0?row:[]);}}
 if(last&&(role==="verse"||role==="chorus")){drums.hat[13]=true;drums.hat[15]=true;drums.snare[15]=true;}
 // Keep the same harmonic material and chosen instruments. Variation is in instrumentation/density.
 return {...p,drums,bass,melody};
}
export const BEAT_STEMS=["drums","bass","instruments"] as const;
export type BeatStem=typeof BEAT_STEMS[number];
export type BeatStemAudio=Record<BeatStem,PcmTake>;
export interface PatternRenderOptions{linearTail?:boolean;performanceBar?:number}
export function renderPatternStems(input:Pattern,banks:InstrumentBanks={},drumBanks:DrumBanks={},options:PatternRenderOptions={}):BeatStemAudio{
 const stems={} as BeatStemAudio;renderPatternInternal(input,banks,drumBanks,stems,options,true);return stems;
}
export function renderPattern(input:Pattern,banks:InstrumentBanks={},drumBanks:DrumBanks={},stems?:BeatStemAudio,options:PatternRenderOptions={}):PcmTake{
 return renderPatternInternal(input,banks,drumBanks,stems,options,false)!;
}
function renderPatternInternal(input:Pattern,banks:InstrumentBanks,drumBanks:DrumBanks,stems:BeatStemAudio|undefined,options:PatternRenderOptions,stemsOnly:boolean):PcmTake|null{
 const p=validatePattern(input),melody=p.melody;
 const sampleRate=48000,step=60/p.bpm/4,baseLength=Math.round(step*16*songBars(p)*sampleRate);
 const linearTail=options.linearTail===true;
 if(linearTail&&(p.bars!==1||p.arrangement))throw Error("Cola lineal requiere un compás independiente.");
 const length=baseLength+(linearTail?Math.round(sampleRate*1.5):0);
 if(stems)for(const role of BEAT_STEMS)stems[role]={sampleRate,channels:[new Float32Array(length),new Float32Array(length)]};
 const mixLeft=stemsOnly?null:new Float32Array(length),mixRight=stemsOnly?null:new Float32Array(length);
 let left:Float32Array=mixLeft??stems!.drums.channels[0],right:Float32Array=mixRight??stems!.drums.channels[1];
 function route(role:BeatStem){if(stems){[left,right]=stems[role].channels;}}
 const clipIndex=(i:number)=>p.arrangement||linearTail?(i<length?i:-1):i%length;
 for(const id of [...(melody?.enabled?[melody.instrument,melody.layer]:[]),...(p.harmony?.enabled&&p.harmony.volume>0&&p.harmony.instrument!=="soft"?[p.harmony.instrument]:[])])if(id){const bank=banks[id];if(!bank?.length||bank.length>(id==="custom"?12:24)||bank.some(a=>!Number.isInteger(a.root)||a.root<24||a.root>96||a.velocity!==undefined&&!validVelocityLayer(a.velocity)||a.channels.length<1||a.channels.length>2||!a.channels[0]?.length||a.channels.some(c=>!(c instanceof Float32Array)||c.length!==a.channels[0].length||c.length>sampleRate*8)))throw new Error("No están disponibles las muestras de "+INSTRUMENT_NAMES[id]+".");}
 const kit=p.drumKit??"synth",roundRobin:Record<Drum,number>={kick:0,snare:0,hat:0,clap:0};
 if(kit!=="synth")for(const d of DRUMS){const variants=drumBanks[d];if(!variants?.length||variants.length>8||variants.some(v=>v.length<1||v.length>2||!v[0]?.length||v.some(c=>!(c instanceof Float32Array)||c.length!==v[0].length||c.length>sampleRate*3)))throw new Error("Falta una muestra de batería: "+d);}
 const sampleCounters=new Map<string,number>();
 const performanceBar=options.performanceBar??0;
 if(!Number.isSafeInteger(performanceBar)||performanceBar<0||performanceBar>150)throw Error("Índice de interpretación inválido.");
 let performanceSeed=(41261+Math.imul(performanceBar,2654435761))>>>0;
 function expressive(){performanceSeed=(Math.imul(performanceSeed,1664525)+1013904223)>>>0;return performanceSeed/4294967296;}
 const human=(p.humanize??0)/100;
 function timing(at:number){return Math.max(0,Math.min(baseLength-1,at+Math.round((expressive()-.5)*.024*sampleRate*human)));}
 function velocity(){return 1-(.04+expressive()*.25)*human;}
 let seed=23123;
 function noise(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;}
 function hit(kind:Drum,at:number,vel=1){
  vel*= (p.drumLevels?.[kind]??100)/100;
  if(vel===0)return;
  if(kit!=="synth"){
   const variants=drumBanks[kind]!,sample=variants[roundRobin[kind]++%variants.length],n=sample[0].length;
   const gain=vel*({kick:.66,snare:.47,hat:.18,clap:.34}[kind]);
   for(let i=0;i<n;i++){const index=clipIndex(at+i);if(index<0)break;const envelope=Math.min(1,(i+1)/24,(n-i)/192),l=sample[0][i],r=(sample[1]??sample[0])[i];left[index]+=(Number.isFinite(l)?l:0)*gain*envelope;right[index]+=(Number.isFinite(r)?r:0)*gain*envelope;}
   return;
  }
  const seconds=kind==="kick"?.38:kind==="snare"?.23:kind==="hat"?.075:.20;
  let phase=0,last=0;
  for(let i=0;i<Math.round(seconds*sampleRate);i++){
   const t=i/sampleRate,n=noise(),high=n-last;last=n;
   let x=0;
   if(kind==="kick"){phase+=2*Math.PI*(48+110*Math.exp(-t*42))/sampleRate;x=.78*Math.sin(phase)*Math.exp(-t*13)+.045*n*Math.exp(-t*140);}
   else if(kind==="snare"){x=(.25*high+.19*Math.sin(2*Math.PI*180*t))*Math.exp(-t*22);}
   else if(kind==="hat"){x=.13*high*Math.exp(-t*65);}
   else{x=.19*high*(Math.exp(-t*42)+(t>.012?Math.exp(-(t-.012)*60):0)+(t>.024?Math.exp(-(t-.024)*55):0));}
   const index=clipIndex(at+i),fade=Math.min(1,i/32);if(index<0)break;
   left[index]+=x*fade*vel*(kind==="hat"?.75:1);right[index]+=x*fade*vel*(kind==="hat"?1:.95);
  }
 }
 function bass(at:number,midi:number,vel=1,gate=.92,style?:BassStyle,glide:BassGlide|null=null,kicks:readonly number[]=[]){
   const f=440*2**((midi-69)/12),n=Math.round(step*gate*sampleRate);
   for(let i=0;i<n;i++){const t=i/sampleRate,env=Math.min(1,i/96,(n-1-i)/384),phase=glide?bassGlidePhase(glide,t):2*Math.PI*f*t;
    const x=style?bassSample(style,phase,t,n/sampleRate,vel)*(kicks.length?kickClearance(t,kicks):1):.25*(Math.sin(phase)+.15*Math.sin(phase*2))*Math.max(0,env)*vel;const index=clipIndex(at+i);if(index<0)break;left[index]+=x;right[index]+=x;}
 }
 function note(at:number,midi:number,voice:MelodyVoice,gate:number,volume:number){
   const f=440*2**((midi-69)/12),n=Math.round((gate+.06)*sampleRate),gain=.17*volume/100;
   const pan=Math.max(-.22,Math.min(.22,(midi-65)*.012));
   const angle=2*Math.PI*f/sampleRate;
   for(let i=0;i<n;i++){
     const t=i/sampleRate,attack=Math.min(1,t/(voice==="soft"?.025:.004)),release=Math.max(0,Math.min(1,(gate+.06-t)/.06));
     const phase=angle*i;
     let x=0;
     if(voice==="keys")x=Math.sin(phase)*Math.exp(-t*1.8)+.31*Math.sin(phase*2)*Math.exp(-t*5)+.14*Math.sin(phase*3)*Math.exp(-t*8)+.06*Math.sin(phase*4)*Math.exp(-t*11);
     else if(voice==="pluck")x=(Math.sin(phase)+.32*Math.sin(phase*2)+.18*Math.sin(phase*3))*Math.exp(-t*7);
     else x=(Math.sin(phase)+.16*Math.sin(phase*2))*Math.exp(-t*.4);
     x*=gain*attack*release;
     const index=clipIndex(at+i);if(index<0)break;left[index]+=x*(1-Math.max(0,pan));right[index]+=x*(1+Math.min(0,pan));
   }
 }
 function sampled(at:number,midi:number,id:RecordedInstrument,gate:number,volume:number,vel:number,link?:LegatoLink){
   const bank=banks[id]!,sample=chooseSample(bank,midi,vel,sampleCounters,id);
   const rate=2**((midi-sample.root)/12),available=sample.channels[0].length;
   const expression=sampleExpression(id,vel,sample),{blend}=expression,articulation=legatoEnvelope(gate,expression.attack,expression.release,sustainedInstrument(id)?link:undefined),{attack,release}=articulation;gate=articulation.gate;
   const wanted=Math.round((gate+release)*sampleRate),natural=Math.floor((available-1)/rate);
   const loop=wanted>natural&&sustainedInstrument(id)?findSustainLoop(sample):null,n=loop?wanted:Math.min(natural,wanted);
   const gain=.26*volume/100*expression.gain,pan=Math.max(-.17,Math.min(.17,(midi-64)*.009)),alpha=expressionFilter(expression.cutoff,sampleRate);
   const gesture=planSustainGesture(id,gate,human,rate,loop?loop.end/rate/sampleRate:null,((at+Math.imul(midi,997))%4096)/4096*2*Math.PI,!!link?.outgoing);
   const sourceL=sample.channels[0],sourceR=sample.channels[1]??sourceL,mono=sourceL===sourceR;
   const panL=1-Math.max(0,pan),panR=1+Math.min(0,pan);
   let filteredL=0,filteredR=0;
   for(let i=0;i<n;i++){
     const t=i/sampleRate,motion=gesture(t),pos=i*rate+motion.sourceOffset;
     const attackGain=Math.min(1,t/attack),tailGain=Math.max(0,Math.min(1,(gate+release-t)/release));
     const envelope=attackGain*attackGain*(3-2*attackGain)*tailGain*tailGain*Math.min(1,(n-i-1)/240)*motion.gain;
     const index=clipIndex(at+i);if(index<0)break;
     // Four-point interpolation reduces roughness when transposing sparse multisamples.
     const rawL=loop?sustainSample(sourceL,pos,loop):cubicSample(sourceL,pos);
     const rawR=mono?rawL:loop?sustainSample(sourceR,pos,loop):cubicSample(sourceR,pos);
     filteredL+=alpha*(rawL-filteredL);filteredR+=alpha*(rawR-filteredR);
     left[index]+=(rawL+(filteredL-rawL)*blend)*envelope*gain*panL;
     right[index]+=(rawR+(filteredR-rawR)*blend)*envelope*gain*panR;
   }
 }
 for(let bar=0;bar<songBars(p);bar++){const current=scoreBar(p,bar),melody=current.melody,links=planLegato(melody,p.bpm,p.swing);for(let s=0;s<16;s++){
   const at=Math.round((bar*16+s+(s%2?p.swing/100:0))*step*sampleRate);
   route("drums");for(const d of DRUMS)if(current.drums[d][s]){const when=timing(at),vel=velocity();for(const g of drumGestures(current.drumGroove,d,s,bar+performanceBar,human,current.drums.hat[s+1]??false))hit(d,when+Math.round(g.offsetSteps*step*sampleRate),vel*g.gain); }
   route("bass");const bassNote=current.notes[s];if(current.bass&&bassNote!==null){
    const when=timing(at),vel=velocity()*(current.bassStyle?bassVelocity(s,current.bassStyle)/100:1),gate=bassGateSteps(current.notes,s,current.swing,current.bassStyle,current.humanize);
    const motion=current.bassMotion===true&&current.bassStyle==="808";
    const glide=motion?planBassGlide(current.notes,s,current.swing,step,gate*step):null;
    const kicks=motion&&(current.drumLevels?.kick??100)>0?current.drums.kick.flatMap((on,i)=>on?[(bar*16+i+(i%2?p.swing/100:0))*step-when/sampleRate]:[]).filter(t=>t>=-.115&&t<=gate*step+.012):[];
    bass(when,bassNote,vel,gate,current.bassStyle,glide,kicks);
   }
   route("instruments");if(melody?.enabled&&melody.volume>0&&melody.steps[s].length){
    const notes=melody.steps[s],when=timing(at);
    // Shared onset jitter for the chord; instrument-specific string spread
    // must not be reversed by independent timing jitter.
    for(const midi of notes){
     const vel=velocity()*(melody.velocities?.[s+":"+midi]??127)/127,gate=step*noteDurationSteps(melody,s,midi);
     const playSample=(id:RecordedInstrument,volume:number)=>{
      const g=chordGesture(id,notes,midi,s,bar+performanceBar,step,human);
      sampled(when+Math.round(g.delaySeconds*sampleRate),midi,id,gate,volume,vel*g.velocityScale,links[s]);
     };
     if(melody.instrument)playSample(melody.instrument,melody.volume);
     else note(when,midi,melody.voice,gate,melody.volume*vel);
     if(melody.layer)playSample(melody.layer,melody.volume*(melody.layerVolume??35)/100);
    }
   }
 }}
 if(p.harmony?.enabled&&p.harmony.volume>0){route("instruments");for(let bar=0;bar<songBars(p);bar++)for(const event of harmonyEvents(p,bar)){const at=Math.round((bar*16+event.step)*step*sampleRate),gate=event.length*step,vel=event.velocity/127;if(p.harmony.instrument==="soft")note(at,event.pitch,"soft",gate,p.harmony.volume*vel);else sampled(at,event.pitch,p.harmony.instrument,gate,p.harmony.volume,vel);}}
 if(stemsOnly){
  // Match the original Float32 accumulation and arrangement fade exactly,
  // without materializing two full-length summation buffers.
  const parts=stems!,fade=p.arrangement?Math.min(length,Math.round(sampleRate*.08)):0;
  let peak=0;
  for(let c=0;c<2;c++){
   const d=parts.drums.channels[c],b=parts.bass.channels[c],m=parts.instruments.channels[c];
   for(let i=0;i<length;i++){
    const x=Math.fround(Math.fround(d[i]+b[i])+m[i]),g=fade&&i>=length-fade?(length-i-1)/Math.max(1,fade-1):1;
    peak=Math.max(peak,Math.abs(Math.fround(x*g)));
   }
  }
  const gain=peak>.88?.88/peak:1;
  for(const role of BEAT_STEMS)for(const channel of parts[role].channels){
   if(fade){for(let i=0;i<fade;i++)channel[length-fade+i]*=(fade-i-1)/Math.max(1,fade-1);channel[length-1]=0;}
   if(gain<1)for(let i=0;i<length;i++)channel[i]*=gain;
  }
  return null;
 }
 if(stems){left=mixLeft!;right=mixRight!;for(const role of BEAT_STEMS){const [l,r]=stems[role].channels;for(let i=0;i<length;i++){left[i]+=l[i];right[i]+=r[i];}}}
 if(p.arrangement){const fade=Math.min(length,Math.round(sampleRate*.08));for(let i=0;i<fade;i++){const g=(fade-i-1)/Math.max(1,fade-1);left[length-fade+i]*=g;right[length-fade+i]*=g;}left[length-1]=0;right[length-1]=0;if(stems)for(const role of BEAT_STEMS)for(const c of stems[role].channels){for(let i=0;i<fade;i++)c[length-fade+i]*=(fade-i-1)/Math.max(1,fade-1);c[length-1]=0;}}
 let peak=0;for(const c of [left,right])for(const x of c)peak=Math.max(peak,Math.abs(x));
 const gain=peak>.88?.88/peak:1;
 if(gain<1){for(const c of [left,right])for(let i=0;i<c.length;i++)c[i]*=gain;if(stems)for(const role of BEAT_STEMS)for(const c of stems[role].channels)for(let i=0;i<c.length;i++)c[i]*=gain;}
 return {sampleRate,channels:[left,right]};
}
