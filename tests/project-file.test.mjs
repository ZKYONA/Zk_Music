import {test} from "node:test";
import assert from "node:assert/strict";
import {encodeProject,decodeProject} from "../.test-build/storage/projectFile.js";
const p={version:1,id:"original",name:"Proyecto portable",updatedAt:123,master:"balanced",tracks:[{id:"a",name:"voz",duration:1,offset:.1,trimStart:.1,trimEnd:.8,fadeIn:.05,fadeOut:.1,peaks:[.1,.2,1],gainDb:-2,pan:.2,mute:false,solo:true,blob:new Blob([Uint8Array.of(1,2,3,4)],{type:"audio/wav"})}]};
test("portable project restores all settings and exact audio bytes",async()=>{
 const result=await decodeProject(encodeProject(p));
 assert.equal(result.id,undefined);assert.equal(result.name,p.name);assert.equal(result.master,p.master);
 const {blob,...settings}=result.tracks[0];const {blob:original,...expected}=p.tracks[0];assert.deepEqual(settings,expected);
 assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),new Uint8Array(await original.arrayBuffer()));assert.equal(blob.type,"audio/wav");
});
test("rejects truncated or invalid project files",async()=>{const file=encodeProject(p);await assert.rejects(()=>decodeProject(file.slice(0,file.size-1)));await assert.rejects(()=>decodeProject(new Blob(["fake"])));});
