import {test} from "node:test";import assert from "node:assert/strict";import {planImprovement,acceptImprovement,improveProduction,validImprovementMetrics} from "../src/audio/zk-next/autoImprove.ts";
const track=(id,group)=>({id,name:id,group,gainDb:0,pan:0,offset:0,duration:10,blob:new Blob(["pcm"]),mute:false,solo:false});
const render=(lufs=-17,extra={},stats={})=>({master:{targetLufs:-14,outputLufs:lufs,inputLufs:-20,gainDb:3,peakLimited:true,estimatedPeakDbtp:-1,limiterReductionDb:1,...extra},stats:{peakDb:-1,rmsDb:-16,duration:10,...stats},blob:new Blob(["wav"]),analysis:{duration:10},attenuationDb:0});
test("plan prefers individual rhythm stems, preserves vocal and existing compressors",()=>{const tracks=[track("voz","vocals"),track("batería","drums"),{...track("bajo","bass"),compressor:{threshold:-20,ratio:2,attack:3,release:100,makeup:0}},track("melodía","instruments")];const p=planImprovement(tracks,render());assert.deepEqual(p.changed,["batería"]);assert.equal(p.tracks[0],tracks[0]);assert.equal(p.tracks[2],tracks[2]);assert.equal(p.tracks[3],tracks[3]);assert.equal(p.tracks[1].blob,tracks[1].blob);assert.equal(tracks[1].compressor,undefined);assert.equal(planImprovement(tracks,render(-14)),null);assert.equal(planImprovement(tracks,render(-18,{peakLimited:false})),null);});
test("acceptance requires closer same target and protects peak, dynamics and limiting",()=>{const a=render();assert.equal(acceptImprovement(a,render(-16)),true);assert.equal(acceptImprovement(a,render(-16.8)),false);assert.equal(acceptImprovement(a,render(-15,{targetLufs:-16})),false);assert.equal(acceptImprovement(a,render(-16,{estimatedPeakDbtp:-.5})),false);assert.equal(acceptImprovement(a,render(-16,{limiterReductionDb:2})),false);assert.equal(acceptImprovement(a,render(-15,{}, {rmsDb:-12})),false);assert.equal(acceptImprovement(a,render(null)),false);});
test("optimizer accepts an improved render, rejects worse or failed renders without source mutations",async()=>{const t=[track("drum","drums")],a=render();const candidate=render(-16);let calls=0;const good=await improveProduction(t,a,async p=>{calls++;assert.ok(p[0].compressor);return candidate;});assert.equal(calls,1);assert.equal(good.result,candidate);assert.match(good.message,/aceptado/);assert.equal(t[0].compressor,undefined);const bad=await improveProduction(t,a,async()=>render(-19));assert.equal(bad.result,a);assert.equal(bad.tracks,t);const failed=await improveProduction(t,a,async()=>{throw Error("DSP")});assert.equal(failed.result,a);const ready=await improveProduction(t,render(-14),async()=>{throw Error("should not render")});assert.match(ready.message,/sin cambios/);});

test("invalid, silent or physically inconsistent measurements are rejected before rendering",async()=>{
 const tracks=[track("drums","drums")];
 const invalid=[
  render(-17,{}, {duration:0}),
  render(-17,{}, {duration:NaN}),
  render(-17,{}, {duration:121}),
  render(-17,{}, {rmsDb:-70}),
  render(-17,{}, {peakDb:0.1}),
  render(-17,{}, {peakDb:-20,rmsDb:-16}),
  render(-17,{limiterReductionDb:-1}),
  render(-17,{estimatedPeakDbtp:Infinity})
 ];
 for(const bad of invalid){
  assert.equal(validImprovementMetrics(bad),false);
  assert.equal(planImprovement(tracks,bad),null);
  assert.equal(acceptImprovement(render(),bad),false);
  assert.equal(acceptImprovement(bad,render(-14)),false);
  const result=await improveProduction(tracks,bad,async()=>assert.fail("Invalid baseline must not render"));
  assert.equal(result.result,bad);
 }
});
test("improvement rejects excessive absolute limiter reduction even if the baseline was heavily limited",()=>{
 assert.equal(acceptImprovement(render(-17,{limiterReductionDb:5}),render(-15,{limiterReductionDb:4.5})),false);
 assert.equal(acceptImprovement(render(-17,{limiterReductionDb:5}),render(-15,{limiterReductionDb:3.5})),true);
});
test("invalid clip end cannot trigger an improvement render",async()=>{
 const baseline=render();
 const result=await improveProduction([{...track("bass","bass"),offset:NaN}],baseline,async()=>assert.fail("Invalid clip must not render"));
 assert.equal(result.result,baseline);
});

test("automatic candidate must preserve mono compatibility when diagnostics are available",()=>{
 const stereo={monoLossDb:-.2,lowMonoLossDb:-.1,badWindowPercent:0,activeWindows:50};
 const baseline=render(-17,{stereo});
 const good=render(-14.5,{stereo});
 const bad=render(-14.5,{stereo:{...stereo,lowMonoLossDb:-8,badWindowPercent:35}});
 const absent=render(-14.5);
 assert.equal(acceptImprovement(baseline,good),true);assert.equal(acceptImprovement(baseline,bad),false);assert.equal(acceptImprovement(baseline,absent),false);
});
