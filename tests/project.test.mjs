import {test} from "node:test";
import assert from "node:assert/strict";
import {validateProject,packProject,unpackProject} from "../src/storage/projectStore.ts";
const track={id:"a",name:"voz",blob:new Blob(["audio"]),duration:1,offset:0,gainDb:0,pan:0,mute:false,solo:false};
const project={version:1,name:"demo",updatedAt:1,tracks:[track]};
test("valid project survives validation",()=>assert.equal(validateProject(project),project));
test("rejects out-of-range timing, duplicate IDs and invalid blobs",()=>{for(const tracks of [[{...track,offset:301}],[track,track],[{...track,blob:"bad"}],[{...track,pan:2}]])assert.throws(()=>validateProject({...project,tracks}));});

test("portable storage records preserve original bytes and legacy records",async()=>{const packed=await packProject(project);assert.equal(packed.storageFormat,2);assert.ok(packed.tracks[0].bytes instanceof ArrayBuffer);assert.equal(packed.tracks[0].blob,undefined);const restored=unpackProject(packed);assert.equal(await restored.tracks[0].blob.text(),"audio");assert.equal(unpackProject(project),project);assert.throws(()=>unpackProject({...packed,tracks:[{...packed.tracks[0],bytes:"corrupt"}]}));});

test("32 tracks persist and 33 are rejected",async()=>{const tracks=Array.from({length:32},(_,i)=>({...track,id:String(i)}));assert.equal(unpackProject(await packProject({...project,tracks})).tracks.length,32);assert.throws(()=>validateProject({...project,tracks:[...tracks,{...track,id:"overflow"}]}));});
