import {test} from "node:test";import assert from "node:assert/strict";import {renderPattern,renderPatternStems,BEAT_STEMS,DEFAULT_PATTERN,DEFAULT_MELODY} from "../src/audio/zk-next/sequencer.ts";import {chooseBeatTracks,checkProductionBudget} from "../src/audio/zk-next/productionLimits.ts";
test("beat stems reconstruct the same mix, including timing and shared peak ceiling",()=>{const p={...DEFAULT_PATTERN,bars:1,bass:true,humanize:40,melody:{...DEFAULT_MELODY,enabled:true,steps:Array.from({length:16},(_,i)=>i%4===0?[60,64,67]:[])}};const a=renderPattern(p),stems=renderPatternStems(p);for(const role of BEAT_STEMS){assert.equal(stems[role].channels[0].length,a.channels[0].length);assert.ok(stems[role].channels[0].some(v=>Math.abs(v)>.001));}let error=0;for(let c=0;c<2;c++)for(let i=0;i<a.channels[c].length;i++)error=Math.max(error,Math.abs(a.channels[c][i]-BEAT_STEMS.reduce((s,r)=>s+stems[r].channels[c][i],0)));assert.ok(error<.00001,error);});
test("stem capacity falls back to stereo without discarding vocals",()=>{assert.equal(chooseBeatTracks(true,[30],30),3);assert.equal(chooseBeatTracks(true,[180],180),1);assert.equal(chooseBeatTracks(false,[30],30),1);assert.throws(()=>chooseBeatTracks(true,[180,180,180],180));assert.equal(checkProductionBudget([],30,0,0,3),34560000);});

test("recorded drum and instrument samples retain their routing and shared mix balance",()=>{const sample=Float32Array.from({length:4800},(_,i)=>.5*Math.sin(i*.032)*Math.exp(-i/1800)),banks={piano:[{root:60,channels:[sample]}]},drums=Object.fromEntries(["kick","snare","hat","clap"].map(d=>[d,[[sample]]]));const p={...DEFAULT_PATTERN,bars:1,bass:true,drumKit:"808",humanize:60,melody:{...DEFAULT_MELODY,enabled:true,instrument:"piano",steps:Array.from({length:16},(_,i)=>i%4===0?[60]:[])}};const combined=renderPattern(p,banks,drums),parts=renderPatternStems(p,banks,drums);let diff=0;for(let c=0;c<2;c++)for(let i=0;i<combined.channels[c].length;i++)diff=Math.max(diff,Math.abs(combined.channels[c][i]-BEAT_STEMS.reduce((sum,r)=>sum+parts[r].channels[c][i],0)));assert.ok(diff<.00001,diff);assert.ok(parts.instruments.channels[0].some(x=>Math.abs(x)>.001));});

test("stem-only rendering is sample-exact against the legacy combined-output path",()=>{
 const sample=Float32Array.from({length:2400},(_,i)=>.5*Math.sin(i*.05)*Math.exp(-i/1600)),banks={piano:[{root:60,channels:[sample]}]};
 const base={...DEFAULT_PATTERN,bpm:180,bars:1,bass:true,humanize:35,melody:{...DEFAULT_MELODY,enabled:true,instrument:"piano",steps:Array.from({length:16},(_,i)=>i%4===0?[60,64,67]:[])}};
 for(const [p,options] of [[base,{}],[base,{linearTail:true,performanceBar:3}],[{...base,arrangement:[{role:"verse",bars:1},{role:"chorus",bars:1}]},{}]]){
  const legacy={};const mixed=renderPattern(p,banks,{},legacy,options),parts=renderPatternStems(p,banks,{},options);
  assert.equal(mixed.channels.length,2);
  for(const role of BEAT_STEMS)assert.deepEqual(parts[role].channels,legacy[role].channels);
 }
});
test("mono and identical dual-mono samples render identically",()=>{
 const sample=Float32Array.from({length:2400},(_,i)=>.4*Math.sin(i*.05));
 const p={...DEFAULT_PATTERN,bars:1,melody:{...DEFAULT_MELODY,enabled:true,instrument:"piano",steps:Array.from({length:16},(_,i)=>i%4===0?[60]:[])}};
 const mono=renderPattern(p,{piano:[{root:60,channels:[sample]}]}),dual=renderPattern(p,{piano:[{root:60,channels:[sample,sample.slice()]}]});
 assert.deepEqual(mono.channels,dual.channels);
});
