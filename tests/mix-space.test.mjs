import {test} from "node:test";
import assert from "node:assert/strict";
import {planMixSpace} from "../src/audio/zk-next/mixSpace.ts";
import {validEq} from "../src/audio/zk-next/trackEq.ts";
const sr=48000;
const tone=(f,seconds=1,amp=.2)=>({sampleRate:sr,channels:[Float32Array.from({length:Math.round(sr*seconds)},(_,i)=>amp*Math.sin(2*Math.PI*f*i/sr))]});
test("overlapping vocal-presence band receives a bounded editable cut",()=>{
 const voice=tone(2400),music=tone(2400),copy=music.channels[0].slice(),r=planMixSpace(voice,music,0);
 assert.equal(r.status,"adjusted");assert.equal(r.midOverlap,1);assert.equal(r.eq.mid,-2);assert.equal(r.eq.midHz,2400);assert.ok(validEq(r.eq));assert.deepEqual(music.channels[0],copy);
});
test("low-mid overlap gets modest correction and separate bass energy does not trigger it",()=>{
 const r=planMixSpace(tone(320),tone(320),0);assert.equal(r.eq.low,-1.5);assert.ok(validEq(r.eq));
 const clear=planMixSpace(tone(2400),tone(45),0);assert.equal(clear.status,"clear");
});
test("analysis respects offset and ignores inactive windows",()=>{
 const v=tone(2400),m=tone(2400,2);m.channels[0].fill(0,0,sr);
 assert.equal(planMixSpace(v,m,0).status,"clear");assert.equal(planMixSpace(v,m,1).status,"adjusted");
 assert.equal(planMixSpace(v,m,1.9).status,"insufficient");
 assert.equal(planMixSpace(tone(2400,1,0),m,1).status,"insufficient");
 assert.throws(()=>planMixSpace(v,m,-1),/Inicio/);
});
