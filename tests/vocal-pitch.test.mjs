import {test} from "node:test";import assert from "node:assert/strict";import {analyzeVocalNotes,correctVocalNotes,validatePitchEdits,suggestPitchEdits,planAdaptivePitch} from "../src/audio/zk-next/vocalPitch.ts";
const sr=48000;
test("monophonic analysis detects a stable detuned tone and rejects silence",()=>{const a=Float32Array.from({length:sr},(_,i)=>.2*Math.sin(2*Math.PI*445*i/sr));const notes=analyzeVocalNotes({sampleRate:sr,channels:[a]});assert.ok(notes.length>0);assert.ok(Math.abs(notes[0].midi-(69+12*Math.log2(445/440)))<.2);assert.deepEqual(analyzeVocalNotes({sampleRate:sr,channels:[new Float32Array(sr)]}),[]);});
test("correction preserves duration, stereo relationship and untouched regions",()=>{const a=Float32Array.from({length:sr},(_,i)=>.2*Math.sin(2*Math.PI*220*i/sr)),b=a.map(v=>v*.5),take={sampleRate:sr,channels:[a,b]};const out=correctVocalNotes(take,[{start:.2,end:.8,sourceMidi:57,semitones:1}]);assert.equal(out.channels[0].length,sr);assert.deepEqual(out.channels[0].slice(0,9600),a.slice(0,9600));assert.deepEqual(out.channels[0].slice(38400),a.slice(38400));assert.notDeepEqual(out.channels[0],a);assert.ok(out.channels[0].every((v,i)=>Number.isFinite(v)&&Math.abs(v*.5-out.channels[1][i])<1e-6));assert.throws(()=>validatePitchEdits([{start:0,end:1,semitones:4,sourceMidi:57}],1));});

test("scale-aware tuning respects key, amount and confidence",()=>{const notes=[{start:0,end:.5,midi:61.2,confidence:.95},{start:.5,end:1,midi:65.7,confidence:.83}];const e=suggestPitchEdits(notes,{root:0,scale:"major"},50,.9);assert.equal(e.length,1);assert.ok(Math.abs(e[0].semitones-.4)<1e-8);assert.deepEqual(suggestPitchEdits(notes,{root:0,scale:"major"},0),[]);assert.throws(()=>suggestPitchEdits(notes,{root:15,scale:"major"},50));});

test("pitch-synchronous grains change fundamental without resampling source waveforms",()=>{const input=Float32Array.from({length:sr},(_,i)=>.12*Math.sin(2*Math.PI*220*i/sr)+.07*Math.sin(2*Math.PI*440*i/sr)+.035*Math.sin(2*Math.PI*660*i/sr));const take={sampleRate:sr,channels:[input]};const out=correctVocalNotes(take,[{start:.05,end:.95,sourceMidi:57,semitones:2}]);const expected=220*2**(2/12);let best=0,bestPower=-1;for(let f=205;f<=260;f+=.5){let re=0,im=0;for(let i=12000;i<36000;i+=4){const a=2*Math.PI*f*i/sr;re+=out.channels[0][i]*Math.cos(a);im+=out.channels[0][i]*Math.sin(a);}const power=re*re+im*im;if(power>bestPower){bestPower=power;best=f;}}assert.ok(Math.abs(best-expected)<2,"fundamental "+best);assert.ok(out.channels[0].every(Number.isFinite));assert.deepEqual(out.channels[0].slice(0,2400),input.slice(0,2400));});

const region=(start,end,midi,confidence=.99)=>({start,end,midi,confidence});
test("adaptive melodic tuning preserves passing, ambiguous, uncertain and nearly in-tune notes",()=>{
 const p=planAdaptivePitch([region(0,.08,60.3),region(.1,.6,61),region(.6,1,64.2,.83),region(1,1.4,64.02),region(1.4,2,65.25)],{root:0,scale:"major"},100,"melodic");
 assert.equal(p.edits.length,1);assert.equal(p.edits[0].start,1.4);assert.ok(p.edits[0].semitones<-.23&&p.edits[0].semitones>=-.25);
 assert.equal(p.report.shortOrUncertain,2);assert.equal(p.report.ambiguous,1);assert.equal(p.report.withinTolerance,1);
 validatePitchEdits(p.edits,2);
});
test("rap tuning uses chromatic targets and caps intensity below melodic tuning",()=>{
 const n=[region(0,.5,61.25)],key={root:0,scale:"major"};
 const a=planAdaptivePitch(n,key,100,"rap"),b=planAdaptivePitch(n,key,100,"melodic");
 assert.equal(a.edits.length,1);assert.ok(a.edits[0].semitones<0&&Math.abs(a.edits[0].semitones)<=.25*.35);
 assert.ok(b.edits[0].semitones>0);
 assert.equal(planAdaptivePitch([region(0,.19,61.25)],key,100,"rap").edits.length,0);
});
test("adaptive strength is monotonic and skips invalid or overlapping regions",()=>{
 const n=[region(0,.5,60.25),region(.3,.6,62.2),region(.6,1,NaN)],key={root:0,scale:"major"};
 const a=planAdaptivePitch(n,key,50,"melodic"),b=planAdaptivePitch(n,key,100,"melodic");
 assert.equal(a.edits.length,1);assert.equal(a.report.shortOrUncertain,2);assert.ok(Math.abs(b.edits[0].semitones-2*a.edits[0].semitones)<1e-9);
 assert.equal(planAdaptivePitch(n,key,0,"melodic").edits.length,0);
 assert.throws(()=>planAdaptivePitch(n,key,101,"melodic"));
});
