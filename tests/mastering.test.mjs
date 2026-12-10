import {test} from "node:test";
import assert from "node:assert/strict";
import {integratedLufs,masterMix,estimateInterSamplePeak,limitMasterPeaks,reviewMaster,measureStereoSafety,stereoSafetyAccepts} from "../.test-build/mastering.js";
function sine(amplitude,seconds=2){return {sampleRate:48000,channels:[Float32Array.from({length:48000*seconds},(_,i)=>amplitude*Math.sin(2*Math.PI*1000*i/48000))]};}
test("K-weighted loudness tracks a 6 dB amplitude change",()=>{const a=integratedLufs(sine(.1)),b=integratedLufs(sine(.2));assert.ok(a!==null&&b!==null);assert.ok(Math.abs(b-a-20*Math.log10(2))<.01);});
test("silence and insufficient duration return no LUFS",()=>{assert.equal(integratedLufs(sine(0)),null);assert.equal(integratedLufs(sine(.1,.25)),null);});
test("master reaches target when there is sufficient headroom",()=>{const t=sine(.05);const m=masterMix(t,"balanced");assert.ok(Math.abs(m.outputLufs+14)<.05);assert.ok(t.channels[0].every(x=>Math.abs(x)<=10**(-1/20)+1e-6));});
test("master ceiling limits transients and keeps silence finite",()=>{const t=sine(.001);t.channels[0][1000]=1;const m=masterMix(t,"loud");assert.ok(m.peakLimited);assert.ok(t.channels[0].every(x=>Number.isFinite(x)&&Math.abs(x)<=10**(-1/20)+1e-6));const z=sine(0);assert.equal(masterMix(z,"dynamic").outputLufs,null);});
test("oversampling detects intersample peaks missed by sample meter",()=>{const t={sampleRate:48000,channels:[Float32Array.from({length:4800},(_,i)=>.95*Math.sin(2*Math.PI*12000*i/48000+Math.PI/4))]};assert.ok(Math.max(...t.channels[0])<.68);assert.ok(estimateInterSamplePeak(t)>.90);const result=masterMix(t,"loud");assert.ok(result.estimatedPeakDbtp<=-1+1e-8);assert.ok(estimateInterSamplePeak(t)<=10**(-1/20)+1e-6);});

test("look-ahead limiter preserves stereo linking and sample count",()=>{const t=sine(.09);t.channels[0][24000]=.98;t.channels.push(Float32Array.from(t.channels[0],x=>x*.5));const original=t.channels[0].slice(),reduction=limitMasterPeaks(t,2,4);assert.ok(reduction>1&&reduction<=4+1e-6);assert.equal(t.channels[0].length,original.length);assert.ok(t.channels[0].every((x,i)=>Number.isFinite(x)&&Math.abs(t.channels[1][i]-x*.5)<1e-6));assert.ok(Math.abs(t.channels[0][48000]-original[48000]*10**(.1))<1e-5);});
test("master reports bounded limiting and honest target review",()=>{const t=sine(.015);t.channels[0][24000]=.99;const r=masterMix(t,"loud");assert.equal(r.targetLufs,-11);assert.ok(r.limiterReductionDb>=0&&r.limiterReductionDb<=4+1e-6);assert.ok(r.estimatedPeakDbtp<=-1+1e-7);assert.ok(estimateInterSamplePeak(t)<=10**(-1/20)+1e-6);assert.equal(reviewMaster(r).status,"review");const a=masterMix(sine(.05),"balanced");assert.equal(reviewMaster(a).status,"ready");assert.equal(reviewMaster(masterMix(sine(0),"dynamic")).status,"unmeasurable");});

test("mono compatibility distinguishes centered, uncorrelated and inverted stereo",()=>{
 const t=sine(.1),l=t.channels[0],center={sampleRate:48000,channels:[l,l.slice()]};
 const a=measureStereoSafety(center);assert.ok(Math.abs(a.monoLossDb)<1e-8);assert.equal(a.badWindowPercent,0);
 const independent={sampleRate:48000,channels:[l,Float32Array.from(l,(_,i)=>.1*Math.sin(2*Math.PI*1600*i/48000))]};
 assert.ok(Math.abs(measureStereoSafety(independent).monoLossDb+3.0103)<.01);
 const inverted={sampleRate:48000,channels:[l,l.map(x=>-x)]};
 const b=measureStereoSafety(inverted);assert.equal(b.monoLossDb,-120);assert.equal(b.badWindowPercent,100);
 assert.equal(stereoSafetyAccepts(a,b),false);assert.equal(stereoSafetyAccepts(b,a),true);
 assert.equal(measureStereoSafety(t).monoLossDb,null);
});
test("opposite-phase bass is detected even when centered higher frequencies survive",()=>{
 const n=48000,l=Float32Array.from({length:n},(_,i)=>.12*Math.sin(2*Math.PI*60*i/48000)+.2*Math.sin(2*Math.PI*1000*i/48000)),r=Float32Array.from({length:n},(_,i)=>-.12*Math.sin(2*Math.PI*60*i/48000)+.2*Math.sin(2*Math.PI*1000*i/48000));
 const t={sampleRate:48000,channels:[l,r]},before=l.slice(),m=measureStereoSafety(t);
 assert.ok(m.monoLossDb>-4.5);assert.ok(m.lowMonoLossDb< -3);assert.deepEqual(l,before);
 const mastered=masterMix(t,"balanced");assert.ok(mastered.stereo.lowMonoLossDb< -3);assert.match(reviewMaster(mastered).message,/mono/);
});
test("active window detection ignores silence and rejects missing or invalid candidate diagnostics",()=>{
 const l=new Float32Array(48000);l.set(sine(.1,.5).channels[0],24000);
 const a=measureStereoSafety({sampleRate:48000,channels:[l,l.slice()]});
 assert.equal(a.activeWindows,5);assert.equal(a.badWindowPercent,0);
 assert.equal(stereoSafetyAccepts(a,undefined),false);assert.equal(stereoSafetyAccepts(undefined,undefined),true);
 assert.equal(stereoSafetyAccepts(a,{...a,badWindowPercent:NaN}),false);
 assert.equal(measureStereoSafety({sampleRate:48000,channels:[new Float32Array(4800),new Float32Array(4800)]}).monoLossDb,null);
});
