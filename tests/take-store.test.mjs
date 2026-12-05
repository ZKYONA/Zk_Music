import {test} from "node:test";import assert from "node:assert/strict";
import {validStoredTake,packTake,unpackTake} from "../src/storage/takeStore.ts";
const good={id:"take",name:"Voz",type:"audio/wav",createdAt:1,duration:2,peaks:[0,.5,1],blob:new Blob(["audio"])};
test("validates stored takes without accepting corrupt metadata",()=>{assert.equal(validStoredTake(good),true);for(const value of [null,[],{...good,blob:"bad"},{...good,duration:NaN},{...good,peaks:[2]},{...good,id:""}])assert.equal(validStoredTake(value),false);});

test("binary take storage roundtrip and legacy compatibility",async()=>{const packed=await packTake(good);assert.equal(packed.storageFormat,2);assert.ok(packed.bytes instanceof ArrayBuffer);assert.equal(await unpackTake(packed).blob.text(),"audio");assert.equal(unpackTake(good),good);assert.equal(unpackTake({...packed,bytes:"bad"}),null);});
