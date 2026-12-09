import {test} from "node:test";import assert from "node:assert/strict";import {deessVoice,duckBacking,stereoDouble} from "../src/audio/zk-next/vocalFinish.ts";
const sr=48000;
const tone=(f,seconds=1)=>({sampleRate:sr,channels:[Float32Array.from({length:sr*seconds},(_,i)=>.25*Math.sin(2*Math.PI*f*i/sr))]});
const rms=(x,a=0,b=x.length)=>Math.sqrt(x.slice(a,b).reduce((n,v)=>n+v*v,0)/(b-a));
test("de-esser attenuates high-frequency energy more than low voice fundamental",()=>{const lo=tone(220),hi=tone(8000),a=deessVoice(lo),b=deessVoice(hi);assert.ok(b.reductionDb>3);assert.ok(a.reductionDb<.1);assert.ok(rms(b.take.channels[0])<rms(hi.channels[0])*.85);assert.ok(Math.abs(rms(a.take.channels[0])-rms(lo.channels[0]))<.001);assert.ok(b.take.channels[0].every(Number.isFinite));});
test("backing attenuation follows voice offset and recovers with silence",()=>{const beat=tone(110,3),v=tone(220),result=duckBacking(beat,[{take:v,offset:1}],4);assert.ok(result.reductionDb>3.5);assert.deepEqual(result.take.channels[0].slice(0,sr),beat.channels[0].slice(0,sr));assert.ok(rms(result.take.channels[0],sr+12000,sr+36000)<rms(beat.channels[0],sr+12000,sr+36000)*.75);assert.ok(rms(result.take.channels[0],sr*2+36000,sr*3)>rms(beat.channels[0],sr*2+36000,sr*3)*.97);});
test("stereo double has independent channels and original is not altered",()=>{const original=tone(220),copy=original.channels[0].slice(),d=stereoDouble(original);assert.equal(d.channels.length,2);assert.equal(d.channels[0].length,sr);assert.notDeepEqual(d.channels[0],d.channels[1]);assert.deepEqual(original.channels[0],copy);assert.equal(d.channels[0][0],0);assert.ok(d.channels.every(c=>c.every(Number.isFinite)));});

test("generated double limits aggregate side energy without changing source PCM",()=>{
 for(const frequency of [70,220,440,880,2300]){
  const source=tone(frequency),before=source.channels[0].slice(),d=stereoDouble(source),[l,r]=d.channels;
  let mid=0,side=0;for(let i=0;i<l.length;i++){mid+=((l[i]+r[i])*.5)**2;side+=((l[i]-r[i])*.5)**2;}
  assert.ok(side<=mid+Math.max(1e-8,mid*1e-6));assert.deepEqual(source.channels[0],before);assert.ok(mid>0);
 }
});
