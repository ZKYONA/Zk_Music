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

test("producer endpoint is opt-in, same origin, validates plan and shares model lock",async()=>{const dir=await mkdtemp(join(tmpdir(),"zk-producer-"));await writeFile(join(dir,"index.html"),"studio");const plan={genre:"reggaeton",mood:"romantic",root:9,bpm:94,instrument:"guitar",layer:"saxophone",drumKit:"808",humanize:35,fullSong:true,explanation:"Base suave."};let release;const wait=new Promise(r=>release=r);let entered;const started=new Promise(r=>entered=r);const server=await createStudioServer(dir,{localAi:true,generatePlan:async()=>{entered();await wait;return plan;}});await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;const post=(path,body,source=origin)=>fetch(origin+path,{method:"POST",headers:{"Content-Type":"application/json",Origin:source},body:JSON.stringify(body)});try{assert.equal((await post("/api/producer",{model:"unknown",idea:"beat"})).status,400);assert.equal((await post("/api/producer",{model:"qwen2.5:3b",idea:"beat"},"https://evil.example")).status,403);const pending=post("/api/producer",{model:"qwen2.5:3b",idea:"beat"});await started;assert.equal((await post("/api/lyrics",{model:"qwen2.5:3b",topic:"beat",task:"generate",draft:"",style:"Trap",mood:"Fiesta"})).status,429);release();const response=await pending;assert.equal(response.status,200);assert.deepEqual((await response.json()).plan,plan);}finally{release();await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}});

test("composer endpoint validates generated score and rejects malformed notes",async()=>{const dir=await mkdtemp(join(tmpdir(),"zk-compose-"));await writeFile(join(dir,"index.html"),"studio");let bad=false;const score={scale:"minor",bars:[0,1,2,3].map(i=>[{step:0,degree:i,length:3,velocity:95},{step:8,degree:4,length:4,velocity:80}])};const plan={genre:"reggaeton",mood:"dark",root:9,bpm:94,instrument:"guitar",layer:null,drumKit:"808",humanize:20,fullSong:false,explanation:"Motivo",score};const server=await createStudioServer(dir,{localAi:true,generatePlan:async input=>{assert.equal(input.compose,true);return bad?{...plan,score:{...score,bars:[]}}:plan;}});await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;const post=()=>fetch(origin+"/api/producer",{method:"POST",headers:{"Content-Type":"application/json",Origin:origin},body:JSON.stringify({model:"qwen2.5:3b",idea:"motivo",compose:true})});try{const res=await post();assert.equal(res.status,200);assert.deepEqual((await res.json()).plan,plan);bad=true;assert.equal((await post()).status,502);}finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}});

test("neural voice endpoint is opt-in, same-origin, bounded PCM and rejects invalid outputs",async()=>{const dir=await mkdtemp(join(tmpdir(),"zk-neural-api-"));await writeFile(join(dir,"index.html"),"studio");let bad=false,calls=0;const server=await createStudioServer(dir,{neuralVoice:{enabled:true,processAudio:async input=>{calls++;return bad?Buffer.alloc(4):input;}}});await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;const data=Buffer.alloc(48000*4);const post=(body=data,source=origin,type="application/octet-stream")=>fetch(origin+"/api/neural-voice",{method:"POST",headers:{Origin:source,"Content-Type":type},body});try{assert.equal((await post(data,"https://example.com")).status,403);assert.equal((await post(data,origin,"application/json")).status,415);assert.equal((await post(Buffer.alloc(4))).status,400);const invalid=Buffer.from(data);invalid.writeFloatLE(NaN,0);assert.equal((await post(invalid)).status,400);assert.equal(calls,0);const result=await post();assert.equal(result.status,200);assert.deepEqual(Buffer.from(await result.arrayBuffer()),data);bad=true;assert.equal((await post()).status,502);}finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}});
