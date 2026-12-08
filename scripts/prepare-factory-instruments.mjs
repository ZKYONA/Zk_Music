import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile,rename,rm} from "node:fs/promises";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {setTimeout as delay} from "node:timers/promises";
const root=resolve(dirname(fileURLToPath(import.meta.url)),".."),manifest=JSON.parse(await readFile(resolve(root,"src/audio/zk-next/factoryBanks.json"),"utf8"));
const output=resolve(root,"public/instruments/factory");
function matches(bytes,entry){return bytes.length===entry.size&&bytes.subarray(0,4).toString()==="OggS"&&createHash("sha1").update("blob "+bytes.length+String.fromCharCode(0)).update(bytes).digest("hex")===entry.gitBlob;}
const jobs=Object.entries(manifest.banks).flatMap(([id,entries])=>entries.map(entry=>({id,entry})));
let cursor=0;
async function run(){while(cursor<jobs.length){const {id,entry}=jobs[cursor++];const dest=resolve(output,id,entry.file);await mkdir(dirname(dest),{recursive:true});try{if(matches(await readFile(dest),entry))continue;}catch{}
 const url="https://raw.githubusercontent.com/"+manifest.repository+"/"+manifest.revision+"/"+entry.path.split("/").map(encodeURIComponent).join("/");
 let bytes,last;
 for(let attempt=0;attempt<3;attempt++){try{const response=await fetch(url,{signal:AbortSignal.timeout(25000),redirect:"error"});if(!response.ok)throw Error("HTTP "+response.status);const body=Buffer.from(await response.arrayBuffer());if(!matches(body,entry))throw Error("Asset integrity mismatch");bytes=body;break;}catch(e){last=e;if(attempt<2)await delay(500*(attempt+1));}}
 if(!bytes)throw Error("Factory sample failed: "+entry.file+" ("+last+")");const temp=dest+".tmp";try{await writeFile(temp,bytes);await rm(dest,{force:true});await rename(temp,dest);}finally{await rm(temp,{force:true});}
 }}
await Promise.all(Array.from({length:4},run));
console.log("Verified "+jobs.length+" factory OGG recordings from "+manifest.revision);
