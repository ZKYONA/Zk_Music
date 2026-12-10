import {test} from "node:test";
import assert from "node:assert/strict";
import {inputSnapshot,evaluateMicCheck} from "../src/audio/zk-next/micCheck.ts";
const readings=(rms,peak=rms*2)=>Array.from({length:24},()=>({rms,peak}));
test("input snapshots report actual RMS and peak without changing PCM",()=>{
 const samples=new Float32Array([.5,-.5,.5,-.5]),before=samples.slice();
 assert.deepEqual(inputSnapshot(samples),{rms:.5,peak:.5});assert.deepEqual(samples,before);
 assert.throws(()=>inputSnapshot(new Float32Array([NaN])));
});
test("mic check distinguishes normal, quiet, hot, clipped and missing signals",()=>{
 const noise=readings(.001);
 assert.equal(evaluateMicCheck(noise,readings(.08,.35)).status,"good");
 assert.equal(evaluateMicCheck(noise,readings(.005,.02)).status,"quiet");
 assert.equal(evaluateMicCheck(noise,readings(.2,.8)).status,"hot");
 assert.equal(evaluateMicCheck(noise,readings(.2,.99)).status,"clipping");
 assert.equal(evaluateMicCheck(noise,readings(0)).status,"no-signal");
});
test("room contrast and transient clipping remain visible even when most readings are quiet",()=>{
 const noise=readings(.04),voice=readings(.08,.3);
 const result=evaluateMicCheck(noise,voice);assert.ok(Math.abs(result.contrastDb-6.0206)<.001);assert.match(result.message,/ruido ambiente/);
 voice[0]={rms:.1,peak:1};assert.equal(evaluateMicCheck(noise,voice).status,"clipping");
 assert.throws(()=>evaluateMicCheck([],voice));assert.throws(()=>evaluateMicCheck(noise,readings(.5,.1)));
});
