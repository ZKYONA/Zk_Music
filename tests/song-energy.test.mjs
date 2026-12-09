import {test} from "node:test";
import assert from "node:assert/strict";
import {adaptSongEnergy} from "../src/audio/zk-next/songEnergy.ts";
import {DEFAULT_PATTERN,DEFAULT_MELODY,validatePattern} from "../src/audio/zk-next/sequencer.ts";
const bar=()=>({...DEFAULT_PATTERN,bars:1,bpm:120,drums:{...DEFAULT_PATTERN.drums,hat:Array(16).fill(true)},melody:{...DEFAULT_MELODY,enabled:true,instrument:"piano",layer:"flute",layerVolume:20,volume:50,steps:Array.from({length:16},(_,i)=>i===0?[60,64,67]:[])}});
const maskFor=(values,offset=0)=>{const m=new Uint8Array(offset+values.length*100);for(let i=0;i<values.length;i++)m.fill(1,offset+i*100,offset+i*100+values[i]);return m;};
test("two-bar activity sections shape contrast without changing primary drums, bass or harmony",()=>{
 const p=Array.from({length:6},bar),before=JSON.stringify(p),r=adaptSongEnergy(p,maskFor([0,0,40,40,90,90]),0,12);
 assert.equal(r.report.status,"adaptive");assert.deepEqual(r.report.roles,["space","space","verse","verse","lift","lift"]);assert.equal(r.report.transitions,2);
 assert.ok(r.patterns[0].melody.layerVolume<r.patterns[2].melody.layerVolume&&r.patterns[2].melody.layerVolume<r.patterns[4].melody.layerVolume);
 for(let i=0;i<p.length;i++){assert.deepEqual(r.patterns[i].notes,p[i].notes);assert.deepEqual(r.patterns[i].melody.steps,p[i].melody.steps);for(const d of ["kick","snare","clap"])assert.deepEqual(r.patterns[i].drums[d],p[i].drums[d]);assert.doesNotThrow(()=>validatePattern(r.patterns[i]));}
 assert.equal(JSON.stringify(p),before);
});
test("uniform vocals, silence and short takes keep original arrangement",()=>{
 const p=Array.from({length:4},bar);
 for(const values of [[0,0,0,0],[90,90,90,90],[10,10,10,10]]){const r=adaptSongEnergy(p,maskFor(values),0,8);assert.equal(r.patterns,p);assert.equal(r.report.status,"insufficient-contrast");}
 assert.equal(adaptSongEnergy(p.slice(0,2),maskFor([0,100]),0,4).report.status,"insufficient-contrast");
});
test("timeline offset respected and malformed activity rejected",()=>{
 const p=Array.from({length:4},bar),m=maskFor([0,0,100,100],50);
 assert.deepEqual(adaptSongEnergy(p,m,1,9).report.roles,["space","space","lift","lift"]);
 const bad=maskFor([0,0,100,100]);bad[0]=3;assert.throws(()=>adaptSongEnergy(p,bad,0,8),/inválido/);
});
