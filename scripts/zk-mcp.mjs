import {access,mkdir,writeFile} from "node:fs/promises";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {randomUUID} from "node:crypto";
const ROOT=dirname(fileURLToPath(import.meta.url)),OUT=resolve(ROOT,"../MCP-Exports");
const bundled=new URL("./mcp-engine/audio/zk-next/sequencer.js",import.meta.url);
let useBundle=true;try{await access(bundled);}catch{useBundle=false;}
const seq=await import(useBundle?bundled:new URL("../src/audio/zk-next/sequencer.ts",import.meta.url));
const beats=await import(useBundle?new URL("./mcp-engine/audio/zk-next/beatAssistant.js",import.meta.url):new URL("../src/audio/zk-next/beatAssistant.ts",import.meta.url));
const limits=await import(useBundle?new URL("./mcp-engine/audio/zk-next/studioLimits.js",import.meta.url):new URL("../src/audio/zk-next/studioLimits.ts",import.meta.url));
const versions=["2025-11-25","2025-06-18","2025-03-26","2024-11-05"];
const tools=[
 {name:"studio_info",description:"Describe ZK Music and available instruments, genres and import workflow. No microphone or project access.",inputSchema:{type:"object",properties:{},additionalProperties:false}},
 {name:"create_beat",description:"Generate an editable ZK Music pattern using the actual Beat Lab engine and save it as a .zkbeat in MCP-Exports. Import the returned file manually in Beat Lab.",inputSchema:{type:"object",properties:{genre:{type:"string",enum:beats.BEAT_GENRES},root:{type:"integer",minimum:0,maximum:11,description:"Pitch class, C=0"},bpm:{type:"integer",minimum:60,maximum:200},mood:{type:"string",enum:beats.BEAT_MOODS},seed:{type:"integer",minimum:0,maximum:4294967295},fullSong:{type:"boolean"}},required:["genre"],additionalProperties:false}},
 {name:"save_custom_pattern",description:"Validate and save a custom ZK Beat Lab pattern. 16 sixteenth-note steps, four notes per melody step, 48–83 MIDI. No audio or arbitrary paths.",inputSchema:{type:"object",properties:{pattern:{type:"object",description:"ZK pattern: bpm, bars, swing, drums with kick/snare/hat/clap arrays of 16 booleans, bass boolean, notes array of 16 MIDI notes or null, optional melody and arrangement."}},required:["pattern"],additionalProperties:false}}
];
const isObject=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
async function save(p){
 const data=seq.encodePattern(p);if(Buffer.byteLength(data)>65536)throw Error("Patrón demasiado grande.");
 await mkdir(OUT,{recursive:true});const path=resolve(OUT,"beat-"+randomUUID()+".zkbeat");await writeFile(path,data,{flag:"wx"});
 return {path,pattern:seq.decodePattern(data),next:"Abre Beat Lab > Importar patrón editable y selecciona este archivo."};
}
export async function callTool(name,args={}){
 if(!isObject(args))throw Error("Argumentos inválidos.");
 if(name==="studio_info"){if(Object.keys(args).length)throw Error("Argumentos inválidos.");return {name:"ZK Music",transport:"stdio",genres:beats.BEAT_GENRES,moods:beats.BEAT_MOODS,instruments:seq.RECORDED_INSTRUMENTS,limits:{tracks:limits.MAX_TRACKS,projectSeconds:limits.MAX_PROJECT_SECONDS,arrangementBars:32},exports:OUT,privacy:"No accede a micrófono, grabaciones, proyectos privados ni ejecuta comandos."};}
 if(name==="create_beat"){
  if(Object.keys(args).some(k=>!["genre","root","bpm","mood","seed","fullSong"].includes(k))||!beats.BEAT_GENRES.includes(args.genre))throw Error("Género o parámetros inválidos.");
  const {genre,root=0,bpm=beats.BEAT_TEMPOS[genre],mood="auto",seed=1,fullSong=false}=args;
  if(!Number.isInteger(bpm)||!Number.isInteger(seed)||seed<0||seed>4294967295||typeof fullSong!=="boolean")throw Error("Tempo, semilla o arreglo inválidos.");
  const p=beats.suggestBeat(genre,root,seed,bpm,mood),palette=beats.beatPalette(genre,mood);
  p.humanize=palette.humanize;p.drumKit=palette.drumKit;p.melody={...p.melody,instrument:palette.instrument,layer:palette.layer,layerVolume:24};
  if(fullSong)p.arrangement=beats.suggestedArrangement(genre);
  return save(p);
 }
 if(name==="save_custom_pattern"){if(Object.keys(args).some(k=>k!=="pattern")||args.pattern?.melody?.instrument==="custom")throw Error("Usa instrumentos incluidos; las muestras privadas requieren selección manual.");return save(args.pattern);}
 throw Error("Herramienta desconocida.");
}
export function createSession(){
 let initialized=false;
 return async message=>{
  const id=message?.id,hasId=Object.prototype.hasOwnProperty.call(message??{},"id"),error=(code,text)=>({jsonrpc:"2.0",id:hasId?id:null,error:{code,message:text}}),result=value=>({jsonrpc:"2.0",id,result:value});
  if(!isObject(message)||message.jsonrpc!=="2.0"||typeof message.method!=="string"||(hasId&&typeof id!=="string"&&typeof id!=="number"))return error(-32600,"Invalid Request");
  if(!hasId)return undefined;
  const p=message.params??{};
  if(message.method==="initialize"){if(!isObject(p)||typeof p.protocolVersion!=="string")return error(-32602,"Invalid params");initialized=true;return result({protocolVersion:versions.includes(p.protocolVersion)?p.protocolVersion:versions[0],capabilities:{tools:{}},serverInfo:{name:"zk-music",version:"0.1.0"},instructions:"Exporta patrones editables localmente. No controla el micrófono ni la sesión activa."});}
  if(message.method==="ping")return result({});
  if(!initialized)return error(-32002,"Initialize first");
  if(message.method==="tools/list")return result({tools});
  if(message.method==="tools/call"){
   if(!isObject(p)||typeof p.name!=="string")return error(-32602,"Invalid params");
   try{return result({content:[{type:"text",text:JSON.stringify(await callTool(p.name,p.arguments??{}))}]});}
   catch(e){return result({isError:true,content:[{type:"text",text:e instanceof Error?e.message:"Error"}]});}
  }
  return error(-32601,"Method not found");
 };
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const handle=createSession();let line="",discard=false;process.stdin.setEncoding("utf8");
 for await(const chunk of process.stdin){for(const part of chunk.split(/(?<=\n)/)){
  if(!discard){line+=part;if(line.length>131072){discard=true;line="";}}
  if(part.endsWith("\n")){if(discard){process.stdout.write(JSON.stringify({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Message too large"}})+"\n");discard=false;continue;}try{const result=await handle(JSON.parse(line));if(result)process.stdout.write(JSON.stringify(result)+"\n");}catch{process.stdout.write(JSON.stringify({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Parse error"}})+"\n");}line="";}
 }}
}
