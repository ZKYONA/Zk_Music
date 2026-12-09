import {test} from "node:test";import assert from "node:assert/strict";import {autoMixImprovement,selectProductionMix} from "../src/audio/zk-next/autoMixSelect.ts";
const render=(lufs=-16,extra={},stats={})=>({master:{targetLufs:-14,outputLufs:lufs,estimatedPeakDbtp:-1,limiterReductionDb:1,...extra},stats:{peakDb:-1,rmsDb:-16,duration:10,...stats},blob:new Blob(["wav"])});
const track=(id,group)=>({id,name:id,group,gainDb:0,pan:0,offset:0,duration:10,blob:new Blob(["pcm"]),mute:false,solo:false});
test("guard enforces same target, duration, crest, safe peak and measurable improvement",()=>{const a=render();assert.ok(autoMixImprovement(a,render(-14.4))>=.35);for(const b of [render(-15.9),render(-14,{targetLufs:-16}),render(-14,{estimatedPeakDbtp:-.5}),render(-14,{limiterReductionDb:1.4}),render(-14,{}, {rmsDb:-12}),render(-14,{}, {duration:11}),render(null),render(-14,{}, {rmsDb:NaN})])assert.equal(autoMixImprovement(a,b),null);});
test("sequential mix selection keeps vocals and source blobs, chooses strongest safe variant",async()=>{const a=render(),t=[track("voice","vocals"),track("back","backing"),track("bass","bass")],b=render(-15),c=render(-14.1);let calls=0;const r=await selectProductionMix(t,a,async v=>{assert.equal(v[0],t[0]);assert.equal(v[1],t[1]);assert.equal(v[2].blob,t[2].blob);return calls++===0?b:c;});assert.equal(calls,2);assert.equal(r.profile,"natural");assert.equal(r.result,c);assert.equal(t[2].gainDb,0);assert.equal(r.tracks[2].gainDb,-1.5);});
test("ties, unsafe candidates, failures and long productions retain initial result",async()=>{const a=render(),t=[track("bass","bass")];const r=await selectProductionMix(t,a,async()=>a);assert.equal(r.result,a);assert.equal(r.tracks,t);let calls=0;const f=await selectProductionMix(t,a,async()=>{if(calls++===0)return render(-14);throw Error("DSP");});assert.equal(f.result,a);assert.equal(f.profile,"initial");const long=render(-16,{}, {duration:61});assert.equal((await selectProductionMix(t,long,async()=>{assert.fail("render");})).result,long);assert.equal((await selectProductionMix([track("voz","vocals")],a,async()=>{assert.fail("render");})).result,a);});

test("mix selection rejects an apparent improvement that is sensitive to dynamic and limiter weights",()=>{const a=render(-15.2,{}, {rmsDb:-17}),b=render(-14.3,{limiterReductionDb:1.3},{rmsDb:-15.6});assert.equal(autoMixImprovement(a,b),null);});
test("two near-equal improved alternatives retain the original rather than arbitrarily choosing",async()=>{const a=render(),t=[track("bass","bass")];let calls=0;const r=await selectProductionMix(t,a,async()=>render(calls++===0?-14.2:-14.1));assert.equal(r.result,a);assert.equal(r.profile,"initial");assert.match(r.message,/muy próximas/);});

test("automatic candidate must preserve mono compatibility when diagnostics are available",()=>{
 const stereo={monoLossDb:-.2,lowMonoLossDb:-.1,badWindowPercent:0,activeWindows:50};
 const baseline=render(-17,{stereo});
 const good=render(-14.5,{stereo});
 const bad=render(-14.5,{stereo:{...stereo,lowMonoLossDb:-8,badWindowPercent:35}});
 const absent=render(-14.5);
 assert.ok(autoMixImprovement(baseline,good)!==null);assert.equal(autoMixImprovement(baseline,bad),null);assert.equal(autoMixImprovement(baseline,absent),null);
});
