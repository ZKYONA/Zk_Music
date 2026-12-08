import {test} from "node:test";
import assert from "node:assert/strict";
import {encodeProject,decodeProject} from "../.test-build/storage/projectFile.js";
const p={version:1,id:"original",name:"Proyecto portable",updatedAt:123,master:"balanced",tempo:96,grid:"beat",groups:{vocals:{gainDb:-4,mute:false}},tracks:[{group:"vocals",id:"a",name:"voz",duration:1,offset:.1,trimStart:.1,trimEnd:.8,fadeIn:.05,fadeOut:.1,eq:{low:-3,mid:2,high:0,highpass:80,midHz:2400,midQ:2.5},compressor:{threshold:-18,ratio:3,attack:10,release:100,makeup:2},fx:{reverb:.2,roomMs:200,echo:.3,delayMs:300,feedback:.4,saturation:.1,chorus:.5,chorusRate:1,chorusDepth:4,limiter:.3,wetDuck:.6,phraseEcho:.24},automation:[{position:0,gain:.5},{position:1,gain:1}],peaks:[.1,.2,1],gainDb:-2,pan:.2,mute:false,solo:true,blob:new Blob([Uint8Array.of(1,2,3,4)],{type:"audio/wav"})}]};
test("portable project restores all settings and exact audio bytes",async()=>{
 const result=await decodeProject(await encodeProject(p));
 assert.equal(result.id,undefined);assert.equal(result.name,p.name);assert.equal(result.master,p.master);assert.equal(result.tempo,p.tempo);assert.equal(result.grid,p.grid);assert.deepEqual(result.groups,p.groups);
 const {blob,...settings}=result.tracks[0];const {blob:original,...expected}=p.tracks[0];assert.deepEqual(settings,expected);
 assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),new Uint8Array(await original.arrayBuffer()));assert.equal(blob.type,"audio/wav");
});
test("rejects truncated or invalid project files",async()=>{const file=await encodeProject(p);await assert.rejects(()=>decodeProject(file.slice(0,file.size-1)));await assert.rejects(()=>decodeProject(new Blob(["fake"])));});

test("checksummed backups reject single-byte audio corruption",async()=>{
 const file=await encodeProject(p),bytes=new Uint8Array(await file.arrayBuffer());
 bytes[bytes.length-1]^=1;
 await assert.rejects(()=>decodeProject(new Blob([bytes])),/dañado/);
});
test("legacy ZKMIX001 backups remain readable",async()=>{
 const meta={version:1,name:p.name,updatedAt:p.updatedAt,master:p.master,tracks:p.tracks.map(({blob,...t})=>({...t,size:blob.size,mime:blob.type}))};
 const json=new TextEncoder().encode(JSON.stringify(meta)),header=new Uint8Array(12);
 header.set(new TextEncoder().encode("ZKMIX001"));new DataView(header.buffer).setUint32(8,json.length,true);
 const old=new Blob([header,json,...p.tracks.map(t=>t.blob)]);
 assert.equal((await decodeProject(old)).name,p.name);
});

test("portable backup round trips 32 channels and rejects overflow",async()=>{const tracks=Array.from({length:32},(_,i)=>({...p.tracks[0],id:String(i),name:"Pista "+i}));const restored=await decodeProject(await encodeProject({...p,tracks}));assert.equal(restored.tracks.length,32);assert.equal(restored.tracks[31].name,"Pista 31");await assert.rejects(()=>encodeProject({...p,tracks:[...tracks,{...tracks[0],id:"overflow"}]}));});

test("project lyrics survive portable round trip with Unicode and reject excessive data",async()=>{const lyrics="[Coro]\nMi corazón — una canción 🎵";const p2={...p,lyrics};assert.equal((await decodeProject(await encodeProject(p2))).lyrics,lyrics);await assert.rejects(()=>encodeProject({...p,lyrics:"x".repeat(12001)}));await assert.rejects(()=>encodeProject({...p,lyrics:12}));});

test("portable project rejects invalid phrase echo",async()=>{await assert.rejects(()=>encodeProject({...p,tracks:[{...p.tracks[0],fx:{...p.tracks[0].fx,phraseEcho:1.1}}]}));});
