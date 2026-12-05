import {test} from "node:test";
import assert from "node:assert/strict";
import {clipLength,clipRange,splitClip} from "../src/audio/zk-next/clips.ts";
test("trim range is sample-aligned and preserves source offsets",()=>{const clip={duration:2,offset:3,trimStart:.5,trimEnd:1.5};assert.equal(clipLength(clip),1);assert.deepEqual(clipRange(clip,2,48000),{first:24000,last:72000,length:1});});
test("splitting preserves timing and source data",()=>{const clip={id:"a",name:"voz",duration:2,offset:3,trimStart:.5,trimEnd:1.5,blob:new Blob(["audio"])};const [a,b]=splitClip(clip,3.4,"b");assert.ok(Math.abs(clipLength(a)+clipLength(b)-1)<1e-9);assert.equal(a.trimEnd,b.trimStart);assert.equal(b.offset,3.4);assert.equal(b.blob,clip.blob);assert.equal(clip.trimEnd,1.5);assert.throws(()=>splitClip(clip,4,"x"));});
