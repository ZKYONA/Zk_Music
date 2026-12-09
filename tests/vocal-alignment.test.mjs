import {test} from "node:test";
import assert from "node:assert/strict";
import {estimateVocalAlignment} from "../src/audio/zk-next/vocalAlignment.ts";
const sr=48000,hop=480;
const intervals=[[23,41],[48,73],[89,106],[132,155],[162,179],[198,220],[237,251]];
const take=(lag=0,amp=.2,drift=0)=>({sampleRate:sr,channels:[Float32Array.from({length:sr*2.8},(_,i)=>{
 const t=Math.floor(i/hop),shift=lag+(t>=140?drift:0),x=t-shift;
 return (intervals.some(([a,b])=>x>=a&&x<b)?amp:.001)*Math.sin(2*Math.PI*200*i/sr);
})]});
const ranges=[{start:0,end:2.8},{start:0,end:2.8}];
test("stable positive and negative phrase offsets are reported with correct sign",()=>{
 const a=take(),before=a.channels[0].slice();
 for(const lag of [7,-9,0]){
  const result=estimateVocalAlignment([a,take(lag,.1)],ranges);
  assert.equal(result.offsetMs,lag*10);assert.equal(result.status,lag===0?"aligned":"suggested");assert.ok(result.correlation>.95);
 }
 assert.deepEqual(a.channels[0],before);
});
test("constant, silent, periodic or changing timing does not produce a confident shift",()=>{
 const a=take(),constant={sampleRate:sr,channels:[new Float32Array(sr*2.8).fill(.1)]},silence={sampleRate:sr,channels:[new Float32Array(sr*2.8)]};
 for(const b of [constant,silence,take(2,.2,10)])assert.equal(estimateVocalAlignment([a,b],ranges).status,"uncertain");
 const pulse=(lag=0)=>({sampleRate:sr,channels:[Float32Array.from({length:sr*2.8},(_,i)=>((Math.floor(i/hop)-lag+1000)%10<4?.2:.001)*Math.sin(2*Math.PI*200*i/sr))]});
 assert.equal(estimateVocalAlignment([pulse(),pulse(3)],ranges).status,"uncertain");
});
test("invalid ranges, sample rates and insufficient comparable duration are guarded",()=>{
 const a=take(),b=take(5);
 assert.throws(()=>estimateVocalAlignment([a,{...b,sampleRate:44100}],ranges));
 assert.throws(()=>estimateVocalAlignment([a,b],[ranges[0],{start:0,end:3}]));
 assert.equal(estimateVocalAlignment([a,b],[{start:0,end:.7},{start:0,end:.7}]).status,"uncertain");
});
