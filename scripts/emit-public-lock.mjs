import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const bytes=readFileSync("package-lock.json"),lock=JSON.parse(bytes);
if(lock.lockfileVersion!==3||!lock.packages)throw new Error("Unsupported lockfile");
for(const value of Object.values(lock.packages)){
 if(!value.resolved)continue;
 const url=new URL(value.resolved);
 if(url.protocol!=="https:"||url.hostname!=="registry.npmjs.org"||url.username||url.password||url.search||url.hash)throw new Error("Refusing to log non-public dependency resolution");
}
const encoded=bytes.toString("base64");
console.log("ZKLOCKSHA:"+createHash("sha256").update(bytes).digest("hex"));
for(let i=0;i<encoded.length;i+=1800)console.log("ZKLOCK:"+String(i/1800).padStart(4,"0")+":"+encoded.slice(i,i+1800));
console.log("ZKLOCKEND:"+Math.ceil(encoded.length/1800));
