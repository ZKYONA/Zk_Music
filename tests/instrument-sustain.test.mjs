import {test} from "node:test";import assert from "node:assert/strict";import {findSustainLoop,sustainSample,sustainedInstrument} from "../src/audio/zk-next/instrumentSustain.ts";import {renderPattern,DEFAULT_PATTERN,DEFAULT_MELODY} from "../src/audio/zk-next/sequencer.ts";
const sr=48000,stable=()=>Float32Array.from({length:Math.round(sr*.45)},(_,i)=>.35*Math.sin(2*Math.PI*440*i/sr)*Math.min(1,i/1200));
test("matched stereo sustain extends phase-continuous sound without modifying sample",()=>{const a=stable(),b=a.map(x=>x*.6),sample={root:69,channels:[a,b]},before=a.slice(),loop=findSustainLoop(sample);assert.ok(loop);assert.ok(loop.start>=4800&&loop.end<a.length&&loop.fade>0);assert.equal(findSustainLoop(sample),loop);let maxJump=0;for(let i=loop.end-5;i<sr;i++){const x=sustainSample(a,i,loop),y=sustainSample(a,i-1,loop);maxJump=Math.max(maxJump,Math.abs(x-y));assert.ok(Number.isFinite(x));assert.ok(Math.abs(sustainSample(b,i,loop)-x*.6)<1e-6);}assert.ok(maxJump<.06);assert.deepEqual(a,before);});
test("reject short, noisy and rapidly decaying material; exclude plucked/custom",()=>{let seed=17;const noise=Float32Array.from({length:24000},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return .3*(seed/2147483648-1);});assert.equal(findSustainLoop({root:69,channels:[noise]}),null);assert.equal(findSustainLoop({root:69,channels:[stable().slice(0,5000)]}),null);assert.equal(findSustainLoop({root:69,channels:[stable().map((x,i)=>x*Math.exp(-i/500))]}),null);for(const id of ["guitar","piano","harp","custom"])assert.equal(sustainedInstrument(id),false);});
test("renderer holds eligible winds beyond sample end, but does not loop piano",()=>{const sample={root:69,channels:[stable()]},p={...DEFAULT_PATTERN,bpm:120,bars:1,bass:false,drums:Object.fromEntries(["kick","snare","hat","clap"].map(d=>[d,Array(16).fill(false)])),humanize:0,melody:{...DEFAULT_MELODY,enabled:true,volume:80,steps:Array.from({length:16},(_,i)=>i===0?[69]:[]),durations:{"0:69":8}}};const a=renderPattern({...p,melody:{...p.melody,instrument:"flute"}},{flute:[sample]}).channels[0],b=renderPattern({...p,melody:{...p.melody,instrument:"piano"}},{piano:[sample]}).channels[0];assert.ok(a.slice(28000,38000).some(x=>Math.abs(x)>.01));assert.ok(b.slice(28000,38000).every(x=>x===0));assert.ok(a.every(Number.isFinite));});

import {planSustainGesture} from "../src/audio/zk-next/instrumentExpression.ts";
test("long sustained notes gain bounded expression, but pitch motion begins only after the loop",()=>{
 const gesture=planSustainGesture("violin",1.2,1,1,.4,0);
 assert.deepEqual(gesture(0),{gain:1,sourceOffset:0});
 assert.equal(gesture(.3).sourceOffset,0);assert.ok(gesture(.3).gain>1);
 let motion=0;
 for(let t=0;t<1.4;t+=.001){const g=gesture(t);assert.ok(g.gain>.85&&g.gain<1.15);assert.ok(Math.abs(g.sourceOffset)<7);motion=Math.max(motion,Math.abs(g.sourceOffset));}
 assert.ok(motion>1);
 const original=planSustainGesture("violin",1.2,1,1,null,0);
 assert.equal(original(.8).sourceOffset,0);
});
test("zero humanization, short notes and unsupported instruments stay neutral",()=>{
 for(const args of [["flute",.2,1,1,.1,0],["violin",1.2,0,1,.4,0],["custom",1.2,1,1,.4,0],["piano",1.2,1,1,.4,0]])assert.deepEqual(planSustainGesture(...args)(.8),{gain:1,sourceOffset:0});
 const release=planSustainGesture("trumpet",1,1,1,null,0),linked=planSustainGesture("trumpet",1,1,1,null,0,true);
 assert.ok(release(1).gain<linked(1).gain);assert.equal(linked(1).gain,1);
});
test("sustained expression renders deterministic stereo audio with original sample untouched",()=>{
 const a=stable(),b=a.map(x=>x*.5),before=a.slice(),sample={root:69,channels:[a,b]};
 const p={...DEFAULT_PATTERN,bpm:120,bars:1,bass:false,drums:Object.fromEntries(["kick","snare","hat","clap"].map(d=>[d,Array(16).fill(false)])),humanize:100,melody:{...DEFAULT_MELODY,enabled:true,volume:70,instrument:"violin",steps:Array.from({length:16},(_,i)=>i===0?[69]:[]),durations:{"0:69":9}}};
 const bank={violin:[sample]},out=renderPattern(p,bank);
 assert.deepEqual(out.channels,renderPattern(p,bank).channels);
 assert.ok(out.channels.every(c=>c.every(x=>Number.isFinite(x)&&Math.abs(x)<=.881)));
 assert.ok(out.channels[0].slice(30000,40000).some(x=>Math.abs(x)>.01));
 assert.deepEqual(a,before);
});
