import {test} from "node:test";
import assert from "node:assert/strict";
import {renderVocalComp} from "../src/audio/zk-next/vocalComp.ts";
const sr=48000;
const src=(value,seconds=1)=>({sampleRate:sr,channels:[new Float32Array(sr*seconds).fill(value)]});
const segments=[{source:0,start:.1,end:.5},{source:1,start:.2,end:.6}];
test("comp joins selected spans with complementary fades and leaves sources unchanged",()=>{
 const a=src(.3),b=src(-.2),before=a.channels[0].slice(),r=renderVocalComp([a,b],segments,12),c=r.take.channels[0];
 assert.equal(r.overlaps[0],576);assert.equal(c.length,38400-576);assert.equal(c[0],0);assert.equal(c.at(-1),0);
 assert.ok(Math.abs(c[1000]-.3)<1e-6);assert.ok(Math.abs(c[30000]+.2)<1e-6);
 const start=19200-576;assert.ok(Math.abs(c[start]-.3)<1e-6);assert.ok(Math.abs(c[start+575]+.2)<1e-6);
 assert.ok(Math.abs(c[start+288]-.05)<.002);assert.deepEqual(a.channels[0],before);
 assert.deepEqual(c,renderVocalComp([a,b],segments,12).take.channels[0]);
});
test("rejects stereo, inconsistent rates, invalid ranges and a single source selection",()=>{
 const a=src(.1),b=src(.2);
 assert.throws(()=>renderVocalComp([a,{...b,sampleRate:44100}],segments));
 assert.throws(()=>renderVocalComp([a,{...b,channels:[b.channels[0],b.channels[0]]}],segments));
 assert.throws(()=>renderVocalComp([a,b],[segments[0],{source:1,start:.9,end:1.1}]));
 assert.throws(()=>renderVocalComp([a,b],[segments[0],segments[0]]));
 assert.throws(()=>renderVocalComp([a,b],segments,0));
});
test("only the fresh output receives peak protection and invalid PCM cannot pass",()=>{
 const a=src(.99),b=src(.99),r=renderVocalComp([a,b],segments,40);
 assert.ok(r.attenuationDb<0);assert.ok(r.take.channels[0].every(x=>Number.isFinite(x)&&Math.abs(x)<=.891252));
 assert.ok(a.channels[0][1000]>.98);b.channels[0][12000]=NaN;assert.throws(()=>renderVocalComp([a,b],segments));
});
