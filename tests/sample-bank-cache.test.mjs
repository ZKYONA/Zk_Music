import {test} from "node:test";
import assert from "node:assert/strict";
import {SampleBankCache} from "../src/audio/zk-next/sampleBankCache.ts";
const bank=n=>new Float32Array(n);
test("concurrent requests share one load and retain the same immutable-by-contract reference",async()=>{
 const cache=new SampleBankCache(64,v=>v.byteLength);let loads=0;
 const load=async()=>{loads++;return bank(8);};
 const a=cache.get("piano",load),b=cache.get("piano",load);assert.equal(a,b);
 const v=await a;assert.equal(await b,v);assert.equal(await cache.get("piano",load),v);assert.equal(loads,1);assert.equal(cache.bytes,32);
});
test("LRU evicts oldest unused reference and skips oversized banks",async()=>{
 const cache=new SampleBankCache(32,v=>v.byteLength);
 const a=await cache.get("a",async()=>bank(4));a[0]=.5;
 await cache.get("b",async()=>bank(4));await cache.get("a",async()=>{throw Error("unexpected reload");});
 await cache.get("c",async()=>bank(4));assert.equal(cache.size,2);assert.equal(cache.bytes,32);assert.equal(a[0],.5);
 let reloaded=0;await cache.get("b",async()=>{reloaded++;return bank(4);});assert.equal(reloaded,1);
 const large=await cache.get("huge",async()=>bank(20));assert.equal(large.length,20);assert.equal(cache.bytes,32);assert.equal(cache.size,2);
});
test("failed loads retry and invalid measured sizes are rejected",async()=>{
 const cache=new SampleBankCache(32,v=>v.byteLength);let attempts=0;
 const fail=()=>{attempts++;throw Error("missing");};await assert.rejects(cache.get("a",fail),/missing/);
 const v=await cache.get("a",async()=>{attempts++;return bank(2);});assert.equal(attempts,2);assert.equal(v.length,2);
 const bad=new SampleBankCache(32,()=>NaN);await assert.rejects(bad.get("a",async()=>bank(2)),/Tamaño/);assert.equal(bad.size,0);
});
