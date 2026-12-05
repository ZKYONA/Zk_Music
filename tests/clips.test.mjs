import {test} from "node:test";
import assert from "node:assert/strict";
import {clipLength,clipRange,splitClip,fadeEnvelope,envelopeAt,applyClipFades} from "../src/audio/zk-next/clips.ts";
test("trim range is sample-aligned and preserves source offsets",()=>{const clip={duration:2,offset:3,trimStart:.5,trimEnd:1.5};assert.equal(clipLength(clip),1);assert.deepEqual(clipRange(clip,2,48000),{first:24000,last:72000,length:1});});
test("splitting preserves timing and source data",()=>{const clip={id:"a",name:"voz",duration:2,offset:3,trimStart:.5,trimEnd:1.5,blob:new Blob(["audio"])};const [a,b]=splitClip(clip,3.4,"b");assert.ok(Math.abs(clipLength(a)+clipLength(b)-1)<1e-9);assert.equal(a.trimEnd,b.trimStart);assert.equal(b.offset,3.4);assert.equal(b.blob,clip.blob);assert.equal(clip.trimEnd,1.5);assert.throws(()=>splitClip(clip,4,"x"));});

test("fade envelope fits overlapping ramps and supports seeking",()=>{const p=fadeEnvelope(2,2,2);assert.deepEqual(p,[{time:0,value:0},{time:1,value:1},{time:2,value:0}]);assert.equal(envelopeAt(p,.5),.5);assert.equal(envelopeAt(p,1.5),.5);assert.throws(()=>fadeEnvelope(1,-1));});
test("offline fades affect only selected samples and match the envelope",()=>{const c=Float32Array.of(1,1,1,1,1,1,1,1);applyClipFades([c],4,1,1);assert.deepEqual([...c],[0,.25,.5,.75,1,.75,.5,.25]);});
test("split keeps outer fades and clears inner fades",()=>{const [a,b]=splitClip({id:"a",name:"voz",duration:3,offset:0,fadeIn:.2,fadeOut:.3},1,"b");assert.equal(a.fadeIn,.2);assert.equal(a.fadeOut,0);assert.equal(b.fadeIn,0);assert.equal(b.fadeOut,.3);});
