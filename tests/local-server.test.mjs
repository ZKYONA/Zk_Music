import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {request} from "node:http";
import {createStudioServer} from "../scripts/serve-studio.mjs";
test("local server restricts hosts, methods and files, with security headers",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"zk-server-"));
 await writeFile(join(dir,"index.html"),"studio");await mkdir(join(dir,"assets"));await writeFile(join(dir,"assets","worker.js"),"self.onmessage=()=>{}");await writeFile(join(dir,"hidden.map"),"secret");
 const server=await createStudioServer(dir);await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));const port=server.address().port;
 const get=(path,options={})=>new Promise((resolve,reject)=>{const r=request({host:"127.0.0.1",port,path,...options},res=>{let data="";res.on("data",c=>data+=c);res.on("end",()=>resolve({status:res.statusCode,headers:res.headers,data}));});r.on("error",reject);r.end();});
 try{
  const home=await get("/?test=1");assert.equal(home.status,200);assert.equal(home.data,"studio");assert.match(home.headers["content-security-policy"],/frame-ancestors 'none'/);assert.equal(home.headers["permissions-policy"],"microphone=(self), camera=(), geolocation=()");
  const worker=await get("/assets/worker.js");
  assert.equal(worker.status,200,JSON.stringify(worker));
  assert.equal(worker.headers["content-type"],"text/javascript; charset=utf-8");
  assert.equal(worker.data,"self.onmessage=()=>{}");
  for(let i=0;i<5;i++)assert.equal((await get("/assets/worker.js")).status,200);
  assert.equal((await get("/",{method:"HEAD"})).data,"");
  assert.equal((await get("/",{method:"POST"})).status,405);
  assert.equal((await get("/",{headers:{host:"evil.example"}})).status,403);
  assert.equal((await get("/../../package.json")).status,404);
  assert.equal((await get("/hidden.map")).status,404);
 }finally{await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
});
