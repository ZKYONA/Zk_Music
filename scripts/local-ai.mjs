const MODELS=new Set(["qwen2.5:3b","qwen2.5:7b","llama3.2:3b"]);
const STYLES=new Set(["Trap","Reggaetón","Rap","Drill","Lo-fi","Pop"]);
const MOODS=new Set(["Superación","Romántico","Melancólico","Fiesta","Reflexivo"]);
export function validateLyricRequest(value){
 if(!value||typeof value!=="object"||Array.isArray(value)||!MODELS.has(value.model)||!STYLES.has(value.style)||!MOODS.has(value.mood)||!["generate","rewrite"].includes(value.task)||typeof value.topic!=="string"||value.topic.length>1200||typeof value.draft!=="string"||value.draft.length>6000||(value.task==="generate"&&!value.topic.trim())||(value.task==="rewrite"&&!value.draft.trim())||Object.keys(value).some(k=>!["model","style","mood","task","topic","draft"].includes(k)))throw new Error("Solicitud de letra inválida.");
 return {model:value.model,style:value.style,mood:value.mood,task:value.task,topic:value.topic.trim(),draft:value.draft.trim()};
}
export async function generateLocalLyrics(input){
 const data=validateLyricRequest(input);
 const prompt=JSON.stringify({tarea:data.task==="rewrite"?"Reescribe el borrador conservando su intención y mejorando ritmo y rimas":"Escribe una letra original con verso y coro",tema:data.topic,genero:data.style,emocion:data.mood,borrador:data.draft});
 const response=await fetch("http://127.0.0.1:11434/api/generate",{method:"POST",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:data.model,prompt,system:"Eres un asistente de composición. Escribe letras originales en español, con secciones claras y un máximo de 40 líneas. No copies letras existentes ni imites literalmente a artistas. Devuelve solo la letra.",stream:false,options:{num_predict:850,temperature:.8,num_ctx:4096},keep_alive:"2m"}),signal:AbortSignal.timeout(120000)});
 if(!response.ok){await response.body?.cancel();throw new Error("Ollama no tiene el modelo disponible. Comprueba que esté instalado y activo.");}
 const reader=response.body?.getReader();if(!reader)throw new Error("Respuesta vacía.");
 let size=0;const decoder=new TextDecoder();let text="";
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>131072){await reader.cancel();throw new Error("Respuesta demasiado grande.");}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
 finally{reader.releaseLock();}
 const result=JSON.parse(text);
 if(typeof result.response!=="string"||!result.response.trim())throw new Error("El modelo no devolvió una letra.");
 return result.response.trim().slice(0,12000);
}
export function createLyricHandler({enabled=false,generate=generateLocalLyrics}={}){
 let active=false;
 return async (req,res,port)=>{
  const send=(code,body)=>{if(res.destroyed)return;res.writeHead(code,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(body));};
  if(req.method!=="POST")return send(405,{error:"Método no permitido."});
  if(req.headers.origin!==`http://127.0.0.1:${port}`|| (req.headers["sec-fetch-site"]&&req.headers["sec-fetch-site"]!=="same-origin"))return send(403,{error:"Origen no permitido."});
  if(!enabled)return send(503,{error:"Inicia el servidor con --enable-local-ai (o Iniciar ZK Music con IA.cmd)."});
  if(req.headers["content-type"]!=="application/json")return send(415,{error:"Solo se acepta texto JSON."});
  if(active)return send(429,{error:"Ya hay una generación local en curso."});
  if(Number(req.headers["content-length"]??0)>16384)return send(413,{error:"Solicitud demasiado grande."});
  active=true;
  try{
   let size=0;const chunks=[];
   for await(const chunk of req){size+=chunk.length;if(size>16384){send(413,{error:"Solicitud demasiado grande."});return;}chunks.push(chunk);}
   let input;try{input=validateLyricRequest(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{return send(400,{error:"Solicitud de letra inválida."});}
   try{const lyrics=await generate(input);if(typeof lyrics!=="string"||!lyrics.trim())throw new Error("Respuesta vacía.");return send(200,{lyrics:lyrics.slice(0,12000)});}
   catch{return send(502,{error:"No se pudo generar. Comprueba Ollama, el modelo descargado y la memoria disponible."});}
  }catch{return send(400,{error:"No se pudo leer la solicitud."});}
  finally{active=false;}
 };
}
