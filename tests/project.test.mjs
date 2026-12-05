import {test} from "node:test";
import assert from "node:assert/strict";
import {validateProject} from "../src/storage/projectStore.ts";
const track={id:"a",name:"voz",blob:new Blob(["audio"]),duration:1,offset:0,gainDb:0,pan:0,mute:false,solo:false};
const project={version:1,name:"demo",updatedAt:1,tracks:[track]};
test("valid project survives validation",()=>assert.equal(validateProject(project),project));
test("rejects out-of-range timing, duplicate IDs and invalid blobs",()=>{for(const tracks of [[{...track,offset:301}],[track,track],[{...track,blob:"bad"}],[{...track,pan:2}]])assert.throws(()=>validateProject({...project,tracks}));});
