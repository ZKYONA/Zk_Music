import {test} from "node:test";import assert from "node:assert/strict";import {vocalActivity,adaptFlow,FLOW_HOP} from "../src/audio/zk-next/flowIntelligence.ts";import {DEFAULT_PATTERN,DEFAULT_MELODY,validatePattern} from "../src/audio/zk-next/sequencer.ts";
const sr=48000,source=(first,last)=>({sampleRate:sr,channels:[Float32Array.from({length:sr*2},(_,i)=>i/sr>=first&&i/sr<last?.15*Math.sin(2*Math.PI*220*i/sr):0)]});
test("activity aligns independent sources, preserves silence and inputs",()=>{const a=source(.2,.5),b=source(.2,.5),before=a.channels[0].slice(),mask=vocalActivity([{take:a,offset:0},{take:b,offset:1}],3);assert.equal(mask[Math.round(.35/FLOW_HOP)],1);assert.equal(mask[Math.round(1.35/FLOW_HOP)],1);assert.equal(mask[Math.round(.8/FLOW_HOP)],0);assert.deepEqual(a.channels[0],before);assert.ok(vocalActivity([{take:source(4,5),offset:0}],2).every(v=>v===0));});
const pattern=()=>({...DEFAULT_PATTERN,bpm:120,bars:1,bass:true,drums:{...DEFAULT_PATTERN.drums,hat:Array.from({length:16},(_,i)=>i===1||i===5||i%4===0)},melody:{...DEFAULT_MELODY,enabled:true,steps:Array.from({length:16},(_,i)=>i===1||i===3?[60,64]:[]),velocities:{"1:60":100,"1:64":80,"3:60":100,"3:64":80}}});
test("dense phrases soften secondary notes and hats while preserving primary rhythm, pitch and source",()=>{const p=pattern(),before=JSON.stringify(p),mask=new Uint8Array(100);mask.fill(1,0,22);const {patterns:[out],report}=adaptFlow([p],mask,0,2);assert.ok(report.softenedNotes>=2);assert.equal(out.melody.velocities["1:60"],80);assert.equal(out.drums.hat[1],false);assert.deepEqual(out.notes,p.notes);for(const d of ["kick","snare","clap"])assert.deepEqual(out.drums[d],p.drums[d]);assert.deepEqual(out.melody.steps,p.melody.steps);assert.equal(JSON.stringify(p),before);assert.doesNotThrow(()=>validatePattern(out));assert.ok(report.responseHats<=1);});
test("silence leaves arrangement intact; response hats require preceding activity and a real gap",()=>{const p=pattern(),mask=new Uint8Array(100);assert.equal(adaptFlow([p],mask,0,2).patterns[0],p);mask.fill(1,0,13);const {patterns:[out],report}=adaptFlow([p],mask,0,2);assert.equal(report.responseHats,1);assert.equal(out.drums.hat[3],true);assert.equal(out.drums.hat[15],false);});

const chordPattern=()=>{const p=pattern();p.melody={...p.melody,steps:Array.from({length:16},(_,i)=>i===0?[60,64,67]:[]),velocities:{"0:60":90,"0:64":85,"0:67":80},durations:{"0:60":1,"0:64":1,"0:67":1}};return p;};
test("melodic response is a soft chord tone in a real gap, never a new harmony",()=>{
 const p=chordPattern(),before=JSON.stringify(p),mask=new Uint8Array(100);mask.fill(1,0,12);
 const {patterns:[out],report}=adaptFlow([p],mask,0,2);
 assert.equal(report.responseNotes,1);
 const s=out.melody.steps.findIndex((row,i)=>i>0&&row.length);
 assert.equal(s,3);assert.deepEqual(out.melody.steps[s],[67]);
 assert.equal(out.melody.velocities[s+":67"],64);assert.equal(out.melody.durations[s+":67"],.65);
 assert.deepEqual(out.notes,p.notes);assert.equal(JSON.stringify(p),before);
});
test("no melodic reply under continuous vocals, over sustained accompaniment or outside the timeline",()=>{
 const p=chordPattern(),busy=new Uint8Array(100).fill(1);
 assert.equal(adaptFlow([p],busy,0,2).report.responseNotes,0);
 const held=chordPattern();held.melody.durations={"0:60":16,"0:64":16,"0:67":16};
 const gap=new Uint8Array(100);gap.fill(1,0,12);
 assert.equal(adaptFlow([held],gap,0,2).report.responseNotes,0);
 assert.equal(adaptFlow([p],new Uint8Array(15).fill(1,0,12),0,.3).report.responseNotes,0);
});
test("a phrase crossing the bar boundary can receive a reply in the following bar",()=>{
 const p=chordPattern(),mask=new Uint8Array(200);mask.fill(1,80,100);
 p.melody.durations={"0:60":.65,"0:64":.65,"0:67":.65};p.drums.hat[1]=false;
 const {patterns:out,report}=adaptFlow([p,p],mask,0,4);
 assert.equal(report.responseNotes,1);assert.deepEqual(out[1].melody.steps[1],[64]);
 assert.equal(out[1].drums.hat[1],true);assert.ok(report.responseHats>=1);
});
test("flow rejects malformed activity masks",()=>{
 const mask=new Uint8Array(100);mask[0]=2;assert.throws(()=>adaptFlow([pattern()],mask,0,2),/inválido/);
});
