import {test} from "node:test";import assert from "node:assert/strict";import {FLAT_EQ,applyTrackEq,eqCoefficients,validEq} from "../src/audio/zk-next/trackEq.ts";
const sr=48000;
function rms(c){let s=0;for(let i=sr/2;i<c.length;i++)s+=c[i]*c[i];return Math.sqrt(s/(c.length-sr/2));}
function ratio(f,eq){const c=Float32Array.from({length:sr},(_,i)=>.1*Math.sin(2*Math.PI*f*i/sr)),before=rms(c);applyTrackEq([c],sr,eq);return rms(c)/before;}
test("flat EQ is exactly transparent and center gain follows dB",()=>{const c=Float32Array.of(.5,-.3,0),copy=c.slice();applyTrackEq([c],sr,FLAT_EQ);assert.deepEqual(c,copy);assert.equal(eqCoefficients(undefined,sr).length,0);assert.ok(Math.abs(ratio(1000,{...FLAT_EQ,mid:6})-10**(.3))<.01);assert.ok(Math.abs(ratio(6000,{...FLAT_EQ,high:-6})-10**(-.3))<.01);});
test("high-pass removes rumble without attenuating midrange",()=>{const eq={...FLAT_EQ,highpass:100};assert.ok(ratio(25,eq)<.07);assert.ok(ratio(1000,eq)>.99);assert.equal(validEq({...FLAT_EQ,mid:Infinity}),false);assert.throws(()=>eqCoefficients({...FLAT_EQ,highpass:1},sr));});
test("stereo EQ preserves proportional channels and remains finite",()=>{const a=Float32Array.from({length:sr},(_,i)=>.2*Math.sin(i*.3)),b=a.map(v=>v*.5);applyTrackEq([a,b],sr,{low:12,mid:-12,high:12,highpass:250});assert.ok(a.every((v,i)=>Number.isFinite(v)&&Math.abs(v*.5-b[i])<1e-7));});
