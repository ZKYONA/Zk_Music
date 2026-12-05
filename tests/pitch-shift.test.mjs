import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const src=readFileSync(new URL("../src/audio/zk-next/pitch-shift.worklet.js",import.meta.url),"utf8");
const sr=48000;
function processor(){let C;class Base{constructor(){this.port={onmessage:null};}}vm.runInNewContext(src,{AudioWorkletProcessor:Base,sampleRate:sr,Float32Array,registerProcessor(n,ctor){assert.equal(n,"zk-pitch-shift-v1");C=ctor;}});return new C();}
test("disabled pitch shifter is sample-transparent",()=>{const p=processor();const data=Float32Array.from({length:128},(_,i)=>Math.sin(i*.2));const out=new Float32Array(128);p.process([[data]],[[out]]);assert.deepEqual(out,data);});
test("enabled pitch shifter changes frequency, not output length",()=>{
 const p=processor(),source=220,target=233.08188,ratio=target/source;
 const data=new Float32Array(sr*2);
 for(let offset=0;offset<data.length;offset+=128){
  if(offset%4096===0)p.port.onmessage({data:{type:"target",enabled:true,ratio,frequency:source,speedMs:20}});
  const n=Math.min(128,data.length-offset),input=Float32Array.from({length:n},(_,i)=>.5*Math.sin(2*Math.PI*source*(i+offset)/sr)),out=new Float32Array(n);
  p.process([[input]],[[out]]);data.set(out,offset);
 }
 function energy(f){let re=0,im=0;for(let i=sr;i<data.length;i++){const angle=2*Math.PI*f*i/sr;re+=data[i]*Math.cos(angle);im+=data[i]*Math.sin(angle);}return re*re+im*im;}
 assert.ok(energy(target)>energy(source)*10);
 assert.ok(data.every(Number.isFinite));assert.equal(data.length,sr*2);
});
test("stale targets release towards neutral",()=>{const p=processor();p.port.onmessage({data:{type:"target",enabled:true,ratio:1.1,frequency:220,speedMs:10}});for(let i=0;i<400;i++)p.process([[new Float32Array(128)]],[[new Float32Array(128)]]);assert.ok(Math.abs(p.ratio-1)<.001);});
