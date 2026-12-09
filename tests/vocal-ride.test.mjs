import {test} from "node:test";
import assert from "node:assert/strict";
import {planVocalRide} from "../src/audio/zk-next/vocalRide.ts";
import {validateAutomation,automationAt} from "../src/audio/zk-next/automation.ts";
const sr=48000;
function phrases(amplitudes){const x=new Float32Array(sr*amplitudes.length);for(let p=0;p<amplitudes.length;p++)for(let i=0;i<sr*.5;i++)x[p*sr+i]=amplitudes[p]*Math.sin(2*Math.PI*220*i/sr);return {sampleRate:sr,channels:[x]};}
test("loud separated phrase is attenuated without boosting quiet phrases or mutating samples",()=>{
 const t=phrases([.1,.1,.4,.1]),copy=t.channels[0].slice(),r=planVocalRide(t);
 assert.equal(r.phrases,4);assert.equal(r.adjusted,1);assert.equal(r.maxAdjustmentDb,3);assert.ok(validateAutomation(r.points));
 assert.equal(automationAt(r.points,1.25/4),1);assert.ok(Math.abs(automationAt(r.points,2.25/4)-10**(-3/20))<1e-8);assert.deepEqual(t.channels[0],copy);
});
test("flat, insufficient and silent recordings retain unity gain",()=>{
 for(const t of [phrases([.1,.1,.1]),phrases([.1,.4]),phrases([0,0,0])]){const r=planVocalRide(t);assert.equal(r.adjusted,0);assert.deepEqual(r.points,[{position:0,gain:1},{position:1,gain:1}]);}
});
test("large number of outliers stays within automation point budget",()=>{
 const t=phrases(Array.from({length:24},(_,i)=>i%3===0?.4:.1)),r=planVocalRide(t);
 assert.equal(r.adjusted,7);assert.ok(validateAutomation(r.points));assert.ok(r.points.length<=32);assert.ok(r.points.every(p=>p.gain>=10**(-3/20)-1e-8&&p.gain<=1));
});
