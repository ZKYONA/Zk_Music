import {test} from "node:test";
import assert from "node:assert/strict";
import {guardVocalFinish} from "../src/audio/zk-next/vocalQuality.ts";
const sr=48000;
const tone=(gain=.25,channels=1)=>({sampleRate:sr,channels:Array.from({length:channels},()=>Float32Array.from({length:sr},(_,i)=>gain*Math.sin(2*Math.PI*220*i/sr)))});
test("accepts aligned, moderate gain changes without mutating either signal",()=>{
 const a=tone(),b=tone(.35),copy=a.channels[0].slice();
 const result=guardVocalFinish(a,b);
 assert.equal(result.take,b);assert.equal(result.report.status,"accepted");assert.ok(result.report.activeChangeDb>2&&result.report.activeChangeDb<4);
 assert.deepEqual(a.channels[0],copy);
});
test("rejects clipped, nonfinite, truncated and mismatched-channel output",()=>{
 const a=tone(),bad=tone();bad.channels[0][1]=NaN;
 for(const b of [tone(1.2),bad,{...tone(),channels:[new Float32Array(sr-1)]},tone(.25,2)]){
  const r=guardVocalFinish(a,b);assert.equal(r.take,a);assert.equal(r.report.status,"fallback");
 }
});
test("preserves a vocal if an effect deletes a short active segment or most of its energy",()=>{
 const a=tone(),b=tone();b.channels[0].fill(0,9600,10560);
 for(const c of [b,tone(.02),tone(.8)])assert.equal(guardVocalFinish(a,c).report.status,"fallback");
});
test("does not boost insufficient signal; normalizes an unsafe fallback",()=>{
 const quiet=tone(.0001);assert.equal(guardVocalFinish(quiet,tone(.1)).take,quiet);
 assert.equal(guardVocalFinish(quiet,tone(.1)).report.status,"low-signal");
 const a=tone(1.2),b=tone(1.4),r=guardVocalFinish(a,b);
 assert.equal(r.report.status,"fallback");assert.ok(r.take.channels[0].every(x=>Math.abs(x)<=.892));assert.ok(a.channels[0].some(x=>Math.abs(x)>1));
});
test("rejects corrupted reference rather than returning damaged samples",()=>{
 const a=tone();a.channels[0][0]=Infinity;assert.throws(()=>guardVocalFinish(a,tone()),/inválidas/);
});
