import {createNeuralHandler} from "./neural-voice.mjs";
import {createLyricHandler} from "./local-ai.mjs";
import {createServer} from "node:http";
import {createReadStream} from "node:fs";
import {readdir,stat} from "node:fs/promises";
import {dirname,resolve,join,relative,extname} from "node:path";
import {fileURLToPath} from "node:url";
const ROOT=dirname(fileURLToPath(import.meta.url));
const MIME={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".webmanifest":"application/manifest+json",".png":"image/png",".svg":"image/svg+xml",".ico":"image/x-icon",".flac":"audio/flac",".ogg":"audio/ogg",".mp3":"audio/mpeg",".txt":"text/plain; charset=utf-8",".wav":"audio/wav",".woff2":"font/woff2",".wasm":"application/wasm"};
const CSP="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
/** Serve only enumerated distribution files; never source files or arbitrary local paths. */
export async function createStudioServer(directory,{localAi=false,generate,generatePlan,neuralVoice}={}){
 const lyrics=createLyricHandler({enabled:localAi,generate,generatePlan});
 const neural=createNeuralHandler(neuralVoice);
 const root=resolve(directory),files=new Map();
 async function walk(dir){
  for(const item of await readdir(dir,{withFileTypes:true})){
   const path=join(dir,item.name);
   if(item.isDirectory())await walk(path);
   else if(item.isFile()&&!item.name.endsWith(".map")){
    const key="/"+relative(root,path).split(/[\\/]/).map(encodeURIComponent).join("/");
    files.set(key,{path,size:(await stat(path)).size});
   }
  }
 }
 await walk(root);
 if(!files.has("/index.html"))throw new Error("Falta dist/index.html. Usa una compilación verificada o ejecuta npm run build.");
 const server=createServer((req,res)=>{
  const bound=server.address();
  const address=bound&&typeof bound==="object"?bound.port:null;
  res.setHeader("Content-Security-Policy",CSP);
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("X-Frame-Options","DENY");
  res.setHeader("Referrer-Policy","no-referrer");
  res.setHeader("Permissions-Policy","microphone=(self), camera=(), geolocation=()");
  res.setHeader("Cache-Control","no-cache");
  const fail=(status,message)=>{res.writeHead(status,{"Content-Type":"text/plain; charset=utf-8"});res.end(message);};
  if(address===null||req.headers.host!==`127.0.0.1:${address}`)return fail(403,"Acceso local únicamente.");
  if(req.url==="/api/neural-voice"){void neural(req,res,address);return;}
  if(req.url==="/api/lyrics"||req.url==="/api/producer"){void lyrics(req,res,address);return;}
  if(req.method!=="GET"&&req.method!=="HEAD"){res.setHeader("Allow","GET, HEAD");return fail(405,"Método no permitido.");}
  if(!req.url?.startsWith("/")||req.url.startsWith("//"))return fail(400,"Ruta inválida.");
  let url;try{url=new URL(req.url,"http://127.0.0.1");}catch{return fail(400,"Ruta inválida.");}
  const key=url.pathname==="/"?"/index.html":url.pathname,entry=files.get(key);
  if(!entry)return fail(404,"Archivo no encontrado.");
  res.writeHead(200,{"Content-Type":MIME[extname(entry.path)]??"application/octet-stream","Content-Length":entry.size});
  if(req.method==="HEAD"){res.end();return;}
  const stream=createReadStream(entry.path);stream.on("error",()=>res.destroy());stream.pipe(res);
 });
 server.requestTimeout=15000;
 server.headersTimeout=10000;
 return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const arg=process.argv.find(x=>x.startsWith("--port=")),port=arg?Number(arg.slice(7)):4173;
 if(!Number.isInteger(port)||port<1024||port>65535)throw new Error("Puerto inválido (1024–65535).");
 const server=await createStudioServer(resolve(ROOT,"../dist"),{localAi:process.argv.includes("--enable-local-ai")});
 server.on("error",error=>{console.error("No se pudo iniciar ZK Studio:",error.message);process.exitCode=1;});
 server.listen(port,"127.0.0.1",()=>console.log(`ZK Studio listo: http://127.0.0.1:${port}/ (Ctrl+C para cerrar)`));
}
