import {test} from "node:test";
import assert from "node:assert/strict";
import {analyzeTakeQuality,validTakeQuality} from "../src/audio/zk-next/takeQuality.ts";
import {packTake,unpackTake} from "../src/storage/takeStore.ts";
const sr=48000;
const tone=(seconds,amplitude)=>Float32Array.from({length:Math.round(sr*seconds)},(_,i)=>amplitude*Math.sin(2*Math.PI*220*i/sr));
test("direct recording analysis locates quiet edges and preserves the original samples",()=>{
 const c=new Float32Array(sr*4);c.set(tone(2,.15),sr);const before=c.slice(),q=analyzeTakeQuality({sampleRate:sr,channels:[c]});
 assert.equal(q.leadingQuietSeconds,1);assert.equal(q.trailingQuietSeconds,1);assert.equal(q.activePercent,50);assert.equal(q.status,"review");assert.ok(validTakeQuality(q));assert.deepEqual(c,before);
});
test("reports near-limit samples, invalid data, insufficient audio and level spread",()=>{
 const c=tone(2,.15);const usable=analyzeTakeQuality({sampleRate:sr,channels:[c]});assert.equal(usable.status,"usable");
 c[100]=.999;c[101]=NaN;const q=analyzeTakeQuality({sampleRate:sr,channels:[c]});assert.equal(q.nearClipSamples,1);assert.equal(q.invalidSamples,1);assert.equal(q.status,"review");
 const quiet=analyzeTakeQuality({sampleRate:sr,channels:[new Float32Array(sr)]});assert.equal(quiet.status,"insufficient");assert.equal(quiet.activeRmsDb,null);
 const varied=tone(2,.2);varied.set(tone(1,.025));assert.ok(analyzeTakeQuality({sampleRate:sr,channels:[varied]}).levelSpreadDb>17);
});
test("optional diagnostics survive storage and old takes remain compatible",async()=>{
 const take={id:"a",name:"direct",type:"audio/wav",createdAt:1,duration:1,peaks:[1],blob:new Blob(["pcm"]),quality:analyzeTakeQuality({sampleRate:sr,channels:[tone(1,.1)]})};
 const result=unpackTake(await packTake(take));assert.deepEqual(result.quality,take.quality);
 const {quality,...legacy}=take;assert.ok(unpackTake(await packTake(legacy)));
 assert.equal(validTakeQuality({...quality,activePercent:101}),false);
});
