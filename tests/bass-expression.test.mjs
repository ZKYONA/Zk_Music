import {test} from "node:test";import assert from "node:assert/strict";import {bassGateSteps,bassVelocity,bassSample,planBassGlide,bassGlidePhase,kickClearance} from "../src/audio/zk-next/bassExpression.ts";import {renderPattern,renderPatternStems,DEFAULT_PATTERN,encodePattern,decodePattern,validatePattern} from "../src/audio/zk-next/sequencer.ts";import {suggestBeat,BEAT_GENRES} from "../src/audio/zk-next/beatAssistant.ts";
test("bass style gates account for swing, following note and bar boundary",()=>{const n=Array(16).fill(null);n[0]=36;n[4]=36;n[15]=38;assert.equal(bassGateSteps(n,0,0),.92);assert.ok(bassGateSteps(n,0,0,"808")>3);assert.ok(bassGateSteps(n,0,0,"pluck")<1.5);assert.ok(bassGateSteps(n,15,50,"808",100)<.5);assert.ok(bassVelocity(0,"808")>bassVelocity(3,"808"));});
test("bass synthesis has finite bounded envelopes and distinct timbres",()=>{for(const style of ["808","sub","pluck"]){assert.equal(bassSample(style,1,0,.4,1),0);assert.equal(bassSample(style,1,.4,.4,1),0);for(let i=0;i<1000;i++)assert.ok(Math.abs(bassSample(style,i*.4,i/4800,.4,1.12))<.5);}assert.notEqual(bassSample("808",1,.1,.4,1),bassSample("sub",1,.1,.4,1));});
test("generated bass sustains beyond a legacy step, stays deterministic and is routed to bass stem",()=>{const notes=Array(16).fill(null);notes[0]=36;notes[8]=36;const p={...DEFAULT_PATTERN,bpm:120,bars:1,bass:true,notes,drums:Object.fromEntries(["kick","snare","hat","clap"].map(d=>[d,Array(16).fill(false)]))};const legacy=renderPattern(p).channels[0],modern={...p,bassStyle:"808"},a=renderPattern(modern),parts=renderPatternStems(modern);assert.ok(legacy.slice(12000,18000).every(v=>v===0));assert.ok(a.channels[0].slice(12000,18000).some(v=>Math.abs(v)>.01));assert.deepEqual(a.channels,renderPattern(modern).channels);assert.deepEqual(a.channels,parts.bass.channels);assert.deepEqual(decodePattern(encodePattern(modern)),modern);assert.throws(()=>validatePattern({...modern,bassStyle:"unknown"}));});
test("all automatic genres select portable bass articulations",()=>{for(const g of BEAT_GENRES){const p=suggestBeat(g,9,42);assert.ok(["808","sub","pluck"].includes(p.bassStyle));assert.deepEqual(validatePattern(p),p);}assert.equal(suggestBeat("latin-trap",9,42).bassStyle,"808");assert.equal(suggestBeat("reggaeton",9,42).bassStyle,"sub");});

import {vocalBarPatterns} from "../src/audio/zk-next/voiceProducer.ts";
test("808 glide reaches the written pitch with continuous oscillator phase",()=>{
 const notes=Array(16).fill(null);notes[2]=36;notes[4]=43;notes[8]=48;
 const g=planBassGlide(notes,4,0,.125,.35);assert.ok(g);
 assert.ok(g.seconds<=.085&&g.seconds>0);assert.equal(bassGlidePhase(g,0),0);
 const epsilon=1e-6,frequency=t=>(bassGlidePhase(g,t+epsilon)-bassGlidePhase(g,t))/(2*Math.PI*epsilon);
 assert.ok(Math.abs(frequency(0)-g.fromHz)<.01);assert.ok(Math.abs(frequency(g.seconds)-g.toHz)<.01);
 assert.ok(Math.abs(frequency(g.seconds-epsilon)-frequency(g.seconds))<.01);
 assert.equal(planBassGlide(notes,8,0,.125,.35),null);
 assert.equal(planBassGlide(notes,2,0,.125,.35),null);
});
test("kick clearance is bounded, local and returns smoothly to unity",()=>{
 assert.equal(kickClearance(0,[0]),.62);assert.equal(kickClearance(.2,[0]),1);
 assert.equal(kickClearance(-.02,[0]),1);assert.equal(kickClearance(.1,[]),1);
 for(let t=-.02;t<.2;t+=.001)assert.ok(kickClearance(t,[0,.05])>=.62&&kickClearance(t,[0,.05])<=1);
});
test("expressive 808 remains portable and reconstructs from stems",()=>{
 const notes=Array(16).fill(null);notes[0]=36;notes[2]=43;const drums=Object.fromEntries(["kick","snare","hat","clap"].map(d=>[d,Array.from({length:16},(_,i)=>d==="kick"&&i===0)]));
 const p={...DEFAULT_PATTERN,bpm:120,bars:1,bass:true,notes,drums,bassStyle:"808",bassMotion:true};
 const a=renderPattern(p),b=renderPatternStems(p),old=renderPatternStems({...p,bassMotion:false});
 assert.notDeepEqual(b.bass.channels,old.bass.channels);assert.deepEqual(a.channels,renderPattern(p).channels);
 assert.deepEqual(decodePattern(encodePattern(p)),p);
 assert.throws(()=>validatePattern({...p,bassMotion:"yes"}),/Movimiento/);
 for(let c=0;c<2;c++)for(let i=0;i<a.channels[c].length;i++)assert.ok(Math.abs(a.channels[c][i]-b.bass.channels[c][i]-b.drums.channels[c][i]-b.instruments.channels[c][i])<1e-5);
});
test("automatic urban octave pickups preserve pitch classes and existing attack positions",()=>{
 const args=[[],{root:9,scale:"minor",coverage:0},"trap","dark",120,16,42];
 const p=vocalBarPatterns(...args),bar=p[3],active=bar.notes.filter(n=>n!==null);
 assert.equal(bar.bassMotion,true);assert.ok(active.every(n=>n%12===active[0]%12));
 assert.ok(active.at(-1)>=active[0]);assert.equal(suggestBeat("reggaeton",0,42).bassMotion,false);
 assert.equal(suggestBeat("trap",0,42,120,"relaxed").bassMotion,false);
});
