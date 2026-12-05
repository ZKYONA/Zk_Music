import {test} from "node:test";import assert from "node:assert/strict";
import {validStoredTake} from "../src/storage/takeStore.ts";
const good={id:"take",name:"Voz",type:"audio/wav",createdAt:1,duration:2,peaks:[0,.5,1],blob:new Blob(["audio"])};
test("validates stored takes without accepting corrupt metadata",()=>{assert.equal(validStoredTake(good),true);for(const value of [null,[],{...good,blob:"bad"},{...good,duration:NaN},{...good,peaks:[2]},{...good,id:""}])assert.equal(validStoredTake(value),false);});
