import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_PATTERN,renderPattern,renderPatternStems,BEAT_STEMS} from "../src/audio/zk-next/sequencer.ts";
const wave=Float32Array.from({length:48000},(_,i)=>.6*Math.sin(2*Math.PI*261.625*i/48000));
const bank=[{root:60,channels:[wave]}];
const banks={piano:bank,guitar:bank,flute:bank,harp:bank};
const base={...DEFAULT_PATTERN,bpm:120,bars:1,bass:false,drums:Object.fromEntries(Object.keys(DEFAULT_PATTERN.drums).map(k=>[k,Array(16).fill(false)])),melody:{enabled:true,voice:"keys",length:1,volume:70,steps:Array.from({length:16},(_,i)=>i===0?[60]:[])}};
function render(instrument,humanize=0,steps=base.melody.steps){return renderPattern({...base,humanize,melody:{...base.melody,instrument,steps}},banks).channels[0];}
function energy(x,start,end){return x.subarray(start,end).reduce((sum,v)=>sum+v*v,0);}
test("acoustic articulation distinguishes flute attack and harp tail",()=>{
 const piano=render("piano"),flute=render("flute"),harp=render("harp");
 assert.ok(energy(piano,0,500)>energy(flute,0,500)*2);
 assert.ok(energy(harp,24000,28000)>0);
 assert.equal(energy(flute,24000,28000),0);
 for(const x of [piano,flute,harp])assert.ok(x.every(v=>Number.isFinite(v)&&Math.abs(v)<=.881));
});
test("transposed guitar chord remains deterministic with humanization",()=>{
 const steps=Array.from({length:16},(_,i)=>i===0?[60,64,67]:[]);
 const a=render("guitar",100,steps),b=render("guitar",100,steps);
 assert.deepEqual(a,b);
 assert.notDeepEqual(a,render("guitar",0,steps));
 assert.ok(a.every(Number.isFinite));
 assert.ok(energy(a,0,10000)>0);
});

test("expanded recorded instruments validate and render with distinct articulation",()=>{const ids=["guitar-electric","violin","saxophone","trumpet"];for(const instrument of ids){const p={...base,melody:{...base.melody,instrument}};const result=renderPattern(p,{[instrument]:bank});assert.ok(energy(result.channels[0],0,10000)>0);assert.ok(result.channels[0].every(Number.isFinite));}const a=renderPattern({...base,melody:{...base.melody,instrument:"guitar-electric"}},{"guitar-electric":bank}).channels[0],b=renderPattern({...base,melody:{...base.melody,instrument:"violin"}},{violin:bank}).channels[0];assert.ok(energy(a,0,500)>energy(b,0,500));});

test("linear bar rendering retains late instrument tails without wrapping into the beginning",()=>{
 const steps=Array.from({length:16},(_,i)=>i===15?[60]:[]);
 const p={...base,melody:{...base.melody,instrument:"harp",steps}};
 const linear=renderPattern(p,banks,{},undefined,{linearTail:true}).channels[0],loop=renderPattern(p,banks).channels[0];
 assert.equal(loop.length,96000);assert.equal(linear.length,168000);
 assert.equal(energy(linear,0,12000),0);assert.ok(energy(loop,0,12000)>0);
 assert.ok(energy(linear,96000,108000)>0);
 assert.ok(linear.every(Number.isFinite));
});
test("linear bar stems reconstruct combined output, while multi-bar use is rejected",()=>{
 const p={...base,melody:{...base.melody,instrument:"piano",steps:Array.from({length:16},(_,i)=>i===15?[60]:[])}};
 const combined=renderPattern(p,banks,{},undefined,{linearTail:true}),stems=renderPatternStems(p,banks,{},{linearTail:true});
 for(let c=0;c<2;c++)for(let i=0;i<combined.channels[c].length;i++)assert.ok(Math.abs(combined.channels[c][i]-BEAT_STEMS.reduce((n,r)=>n+stems[r].channels[c][i],0))<1e-5);
 assert.throws(()=>renderPattern({...p,bars:2},banks,{},undefined,{linearTail:true}),/compás independiente/);
});

import {chordGesture} from "../src/audio/zk-next/instrumentExpression.ts";
test("guitar strums alternate direction while zero humanization keeps the score exact",()=>{
 const chord=[67,60,64],g=(n,s,b=0,h=1)=>chordGesture("guitar",chord,n,s,b,.125,h);
 assert.equal(g(60,0).delaySeconds,0);assert.ok(g(67,0).delaySeconds>g(64,0).delaySeconds);
 assert.equal(g(67,3).delaySeconds,0);assert.ok(g(60,3).delaySeconds>g(64,3).delaySeconds);
 assert.equal(g(67,4,1).delaySeconds,0);
 assert.deepEqual(g(67,0,0,0),{delaySeconds:0,velocityScale:1});
 assert.deepEqual(chord,[67,60,64]);
});
test("harp spreads and piano voice emphasis are bounded and custom samples stay unchanged",()=>{
 const chord=[60,64,67];
 assert.ok(chordGesture("harp",chord,67,0,0,.075,1).delaySeconds<=.024);
 assert.equal(chordGesture("piano",chord,67,0,0,.125,1).velocityScale,1);
 assert.ok(chordGesture("piano",chord,64,0,0,.125,1).velocityScale<1);
 assert.deepEqual(chordGesture("custom",chord,64,0,0,.125,1),{delaySeconds:0,velocityScale:1});
});
test("generated bars have reproducible variation while stem routing remains consistent",()=>{
 const p={...base,humanize:80,melody:{...base.melody,instrument:"guitar",steps:Array.from({length:16},(_,i)=>i===4?[60,64,67]:[])}};
 const opts={linearTail:true,performanceBar:1};
 const a=renderPattern(p,banks,{},undefined,opts),b=renderPattern(p,banks,{},undefined,opts);
 assert.deepEqual(a.channels,b.channels);
 assert.notDeepEqual(a.channels,renderPattern(p,banks,{},undefined,{...opts,performanceBar:0}).channels);
 const stems=renderPatternStems(p,banks,{},opts);
 assert.deepEqual(a.channels,stems.instruments.channels);
 assert.throws(()=>renderPattern(p,banks,{},undefined,{performanceBar:NaN}),/interpretación/);
});
