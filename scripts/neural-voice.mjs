import {spawn} from "node:child_process";
import {mkdtemp,copyFile,stat,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,isAbsolute} from "node:path";
export const MAX_NEURAL_BYTES=48000*30*4;
const FRAME=480;
export async function denoiseLocal(input,{exe=process.env.ZK_FFMPEG,model=process.env.ZK_RNNOISE_MODEL}={}){
 if(!exe||!model||!isAbsolute(exe)||!isAbsolute(model))throw Error("Motor no configurado.");
 if(!(await stat(exe)).isFile())throw Error("Ejecutable inválido.");
 const info=await stat(model);if(!info.isFile()||info.size<1||info.size>32*1024*1024)throw Error("Modelo inválido.");
 const dir=await mkdtemp(join(tmpdir(),"zk-neural-"));
 try{
  await copyFile(model,join(dir,"model.rnnn"));
  const frames=input.length/4,padded=Buffer.alloc((Math.ceil(frames/FRAME)*FRAME+FRAME)*4);input.copy(padded);
  const raw=await new Promise((resolve,reject)=>{
   const child=spawn(exe,["-hide_banner","-loglevel","error","-nostdin","-protocol_whitelist","pipe,file","-f","f32le","-ar","48000","-ac","1","-i","pipe:0","-af","arnndn=m=model.rnnn:mix=0.55","-f","f32le","-ac","1","-ar","48000","pipe:1"],{cwd:dir,windowsHide:true,shell:false,stdio:["pipe","pipe","ignore"]});
   let size=0,failure="",chunks=[];
   function fail(message){if(failure)return;failure=message;child.kill();}
   const timer=setTimeout(()=>fail("Tiempo excedido."),45000);
   child.on("error",()=>{clearTimeout(timer);reject(Error("No se pudo iniciar FFmpeg."));});
   child.stdout.on("data",chunk=>{size+=chunk.length;if(size>padded.length){fail("Salida excesiva.");return;}if(!failure)chunks.push(chunk);});
   child.stdin.on("error",()=>fail("No se pudo enviar el audio."));
   child.on("close",code=>{clearTimeout(timer);if(failure||code!==0||size!==padded.length){reject(Error(failure||"Modelo o formato incompatible."));return;}resolve(Buffer.concat(chunks));});
   child.stdin.end(padded);
  });
  // arnndn uses one 480-sample history frame. Pad and compensate delay.
  const out=raw.subarray(FRAME*4,FRAME*4+input.length);
  for(let i=0;i<out.length;i+=4){const v=out.readFloatLE(i);if(!Number.isFinite(v)||Math.abs(v)>1.2)throw Error("Salida PCM inválida.");out.writeFloatLE(Math.max(-1,Math.min(1,v)),i);}
  return out;
 }finally{await rm(dir,{recursive:true,force:true});}
}
export function createNeuralHandler({enabled=!!(process.env.ZK_FFMPEG&&process.env.ZK_RNNOISE_MODEL),processAudio=denoiseLocal}={}){
 let active=false;
 return async(req,res,port)=>{
  const error=(status,message)=>{if(!res.destroyed){res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify({error:message}));}};
  if(req.method!=="POST")return error(405,"Método no permitido.");
  if(req.headers.origin!=="http://127.0.0.1:"+port||(req.headers["sec-fetch-site"]&&req.headers["sec-fetch-site"]!=="same-origin"))return error(403,"Origen no permitido.");
  if(!enabled)return error(503,"Neural Voice requiere FFmpeg y modelo RNNoise local configurados. La limpieza DSP normal sigue disponible.");
  if(req.headers["content-type"]!=="application/octet-stream")return error(415,"Se requiere PCM flotante.");
  if(active)return error(429,"Ya hay una limpieza neuronal en curso.");
  if(Number(req.headers["content-length"]??0)>MAX_NEURAL_BYTES)return error(413,"Máximo 30 segundos.");
  active=true;
  try{
   let bytes=0;const chunks=[];
   for await(const chunk of req){bytes+=chunk.length;if(bytes>MAX_NEURAL_BYTES)return error(413,"Máximo 30 segundos.");chunks.push(chunk);}
   if(bytes<48000*.25*4||bytes%4)return error(400,"PCM inválido.");
   const input=Buffer.concat(chunks);
   for(let i=0;i<bytes;i+=4){const v=input.readFloatLE(i);if(!Number.isFinite(v)||Math.abs(v)>1)return error(400,"PCM inválido.");}
   const output=await processAudio(input);
   if(!Buffer.isBuffer(output)||output.length!==bytes)throw Error("Salida incompatible.");
   for(let i=0;i<bytes;i+=4){const v=output.readFloatLE(i);if(!Number.isFinite(v)||Math.abs(v)>1)throw Error("Salida inválida.");}
   if(!res.destroyed){res.writeHead(200,{"Content-Type":"application/octet-stream","Content-Length":output.length,"Cache-Control":"no-store"});res.end(output);}
  }catch{return error(502,"No se pudo limpiar con RNNoise. Comprueba FFmpeg, el modelo y la configuración local.");}
  finally{active=false;}
 };
}
