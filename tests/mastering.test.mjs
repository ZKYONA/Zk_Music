import {test} from "node:test";
import assert from "node:assert/strict";
import {integratedLufs,masterMix,estimateInterSamplePeak} from "../.test-build/mastering.js";
function sine(amplitude,seconds=2){return {sampleRate:48000,channels:[Float32Array.from({length:48000*seconds},(_,i)=>amplitude*Math.sin(2*Math.PI*1000*i/48000))]};}
test("K-weighted loudness tracks a 6 dB amplitude change",()=>{const a=integratedLufs(sine(.1)),b=integratedLufs(sine(.2));assert.ok(a!==null&&b!==null);assert.ok(Math.abs(b-a-20*Math.log10(2))<.01);});
test("silence and insufficient duration return no LUFS",()=>{assert.equal(integratedLufs(sine(0)),null);assert.equal(integratedLufs(sine(.1,.25)),null);});
test("master reaches target when there is sufficient headroom",()=>{const t=sine(.05);const m=masterMix(t,"balanced");assert.ok(Math.abs(m.outputLufs+14)<.05);assert.ok(t.channels[0].every(x=>Math.abs(x)<=10**(-1/20)+1e-6));});
test("master ceiling limits transients and keeps silence finite",()=>{const t=sine(.001);t.channels[0][1000]=1;const m=masterMix(t,"loud");assert.ok(m.peakLimited);assert.ok(t.channels[0].every(x=>Number.isFinite(x)&&Math.abs(x)<=10**(-1/20)+1e-6));const z=sine(0);assert.equal(masterMix(z,"dynamic").outputLufs,null);});
test("oversampling detects intersample peaks missed by sample meter",()=>{const t={sampleRate:48000,channels:[Float32Array.from({length:4800},(_,i)=>.95*Math.sin(2*Math.PI*12000*i/48000+Math.PI/4))]};assert.ok(Math.max(...t.channels[0])<.68);assert.ok(estimateInterSamplePeak(t)>.90);const result=masterMix(t,"loud");assert.ok(result.estimatedPeakDbtp<=-1+1e-8);assert.ok(estimateInterSamplePeak(t)<=10**(-1/20)+1e-6);});
