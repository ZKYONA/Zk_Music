import {test} from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";import vm from "node:vm";
const code=readFileSync(new URL("../src/audio/zk-next/deesser.worklet.js",import.meta.url),"utf8");
function render(f,amount){let C;vm.runInNewContext(code,{AudioWorkletProcessor:class{},sampleRate:48000,registerProcessor(n,ctor){C=ctor;}});const p=new C(),inData=new Float32Array(24000),out=new Float32Array(24000);for(let i=0;i<inData.length;i++)inData[i]=.2*Math.sin(2*Math.PI*f*i/48000);p.process([[inData]],[[out]],{amount:[amount]});return {inData,out};}
function rms(x){return Math.sqrt(x.slice(12000).reduce((s,v)=>s+v*v,0)/12000);}
test("zero de-esser amount leaves PCM unchanged",()=>{const r=render(6500,0);assert.deepEqual(r.out,r.inData);});
test("dynamic de-esser attenuates sibilant band more than low tone",()=>{const low=render(300,9),high=render(6500,9);assert.ok(rms(high.out)<rms(high.inData)*.65);assert.ok(rms(low.out)>rms(low.inData)*.95);assert.ok(high.out.every(Number.isFinite));});
