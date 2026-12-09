import {test} from "node:test";
import assert from "node:assert/strict";
import {compareVocalFragments} from "../src/audio/zk-next/compComparison.ts";
const sr=48000;
const tone=(amplitude,seconds=2)=>({sampleRate:sr,channels:[Float32Array.from({length:Math.round(sr*seconds)},(_,i)=>amplitude*Math.sin(2*Math.PI*220*i/sr))]});
const ranges=[{start:0,end:1},{start:0,end:1}];
test("technical recommendation prefers a clean comparable fragment over near-clipped samples",()=>{
 const clean=tone(.2),clipped=tone(1.3),before=clean.channels[0].slice();
 const r=compareVocalFragments([clean,clipped],ranges);assert.equal(r.preferred,0);assert.equal(r.status,"recommend");assert.ok(r.quality[1].nearClipSamples>48);
 assert.equal(compareVocalFragments([clipped,clean],ranges).preferred,1);assert.deepEqual(clean.channels[0],before);
});
test("similar clean recordings and unmatched durations do not imply artistic preference",()=>{
 const a=tone(.2),b=tone(.25);
 assert.equal(compareVocalFragments([a,b],ranges).preferred,null);
 assert.equal(compareVocalFragments([a,tone(1.3)],[{start:0,end:1},{start:0,end:1.5}]).preferred,null);
 assert.equal(compareVocalFragments([a,tone(0)],ranges).preferred,null);
});
test("very weak comparable input is flagged and invalid selections rejected",()=>{
 const a=tone(.2),b=tone(.003);
 assert.equal(compareVocalFragments([a,b],ranges).preferred,0);
 assert.throws(()=>compareVocalFragments([a,b],[{start:0,end:.1},ranges[1]]));
 assert.throws(()=>compareVocalFragments([a,{...b,sampleRate:44100}],ranges));
 assert.throws(()=>compareVocalFragments([a,b],[ranges[0],{start:1,end:3}]));
});
