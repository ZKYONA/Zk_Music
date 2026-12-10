import {test} from "node:test";import assert from "node:assert/strict";
import {DEFAULT_FX,validFx,fxEnabled,createFx,processFx,applyTrackFx} from "../src/audio/zk-next/track-fx.worklet.js";
test("legacy settings remain valid and optional controls are bounded",()=>{const legacy={reverb:0,roomMs:200,echo:0,delayMs:250,feedback:.3,saturation:0};assert.ok(validFx(legacy));assert.equal(fxEnabled(legacy),false);assert.equal(validFx({...legacy,chorusDepth:9}),false);assert.equal(validFx({...legacy,limiter:NaN}),false);});
test("chorus adds a modulated delayed voice and streaming matches one-shot",()=>{const f={...DEFAULT_FX,reverb:0,chorus:.8};const x=Float32Array.from({length:12000},(_,i)=>Math.sin(i*.08)*.4);const a=new Float32Array(x.length),b=new Float32Array(x.length);processFx([x],[a],createFx(f,48000,1));const state=createFx(f,48000,1);for(let i=0;i<x.length;i+=128)processFx([x.subarray(i,i+128)],[b.subarray(i,i+128)],state);assert.deepEqual(a,b);assert.notDeepEqual(a,x);});
test("stereo-linked limiter controls peaks without changing channel ratio",()=>{const f={...DEFAULT_FX,reverb:0,limiter:.4},a=Float32Array.from({length:4800},(_,i)=>Math.sin(i*.2)*2),b=Float32Array.from(a,x=>x*.5);applyTrackFx([a,b],48000,f);const ceiling=10**(-3/20);assert.ok(a.every(x=>Math.abs(x)<=ceiling+1e-6));assert.ok(a.every((x,i)=>Math.abs(b[i]-.5*x)<1e-6));});

test("adaptive wet duck reduces delay under active voice, restores tails during pauses and preserves dry path",()=>{const sr=48000,n=sr*2,x=Float32Array.from({length:n},(_,i)=>i<sr?.3:0),f={...DEFAULT_FX,reverb:0,echo:.5,delayMs:250,feedback:0},base=new Float32Array(n),a=new Float32Array(n);processFx([x],[base],createFx(f,sr,1));processFx([x],[a],createFx({...f,wetDuck:.8},sr,1));assert.ok(Math.abs(a[1000]-base[1000])<1e-7);assert.ok(a[24000]<base[24000]-.05);assert.ok(a[sr+10000]>a[sr+100]);assert.ok(a[sr+10000]<=base[sr+10000]+1e-7);assert.ok(a.every(Number.isFinite));assert.equal(validFx({...f,wetDuck:1.1}),false);assert.equal(validFx({...f,wetDuck:NaN}),false);});
test("adaptive stereo detector is linked, in-place safe and independent of render block size",()=>{const f={...DEFAULT_FX,reverb:.15,echo:.3,wetDuck:.7},x=Float32Array.from({length:24003},(_,i)=>i<15000?.4*Math.sin(i*.07):0),y=x.map(v=>v*.2),a=[new Float32Array(x.length),new Float32Array(x.length)],b=a.map(c=>c.slice()),inplace=[x.slice(),y.slice()];processFx([x,y],a,createFx(f,48000,2));const s=createFx(f,48000,2);for(let i=0;i<x.length;i+=128)processFx([x.subarray(i,i+128),y.subarray(i,i+128)],b.map(c=>c.subarray(i,i+128)),s);assert.deepEqual(a,b);processFx(inplace,inplace,createFx(f,48000,2));assert.deepEqual(a,inplace);const bypass={...DEFAULT_FX,reverb:0,wetDuck:1};assert.equal(fxEnabled(bypass),false);});

test("phrase echo returns only a short delayed ending after a sustained phrase",()=>{const sr=48000,x=Float32Array.from({length:sr*2},(_,i)=>i<sr*.7?.3:0),f={...DEFAULT_FX,reverb:0,echo:0,delayMs:300,phraseEcho:.6},a=new Float32Array(x.length);processFx([x],[a],createFx(f,sr,1));assert.deepEqual(a.subarray(0,sr*.7),x.subarray(0,sr*.7));assert.ok(a.subarray(sr*.86,sr*.96).some(v=>v>.06));assert.ok(a.subarray(sr*1.15).every(v=>Math.abs(v)<1e-6));assert.equal(validFx({...f,phraseEcho:NaN}),false);assert.equal(validFx({...f,phraseEcho:1.1}),false);assert.equal(fxEnabled(f),true);const short=Float32Array.from({length:sr},(_,i)=>i<sr*.03?.3:0),b=new Float32Array(short.length);processFx([short],[b],createFx(f,sr,1));assert.deepEqual(b,short);});
test("phrase echo cancels on next onset, is stereo linked, block consistent and in-place safe",()=>{const sr=48000,x=Float32Array.from({length:sr*2+3},(_,i)=>i<sr*.7||i>=sr*.95&&i<sr*1.2?.3:0),y=x.map(v=>v*.5),f={...DEFAULT_FX,reverb:0,echo:0,delayMs:300,phraseEcho:.8},a=[new Float32Array(x.length),new Float32Array(x.length)],b=a.map(c=>c.slice()),copy=[x.slice(),y.slice()];processFx([x,y],a,createFx(f,sr,2));assert.ok(a[0].subarray(sr*.93,sr*.95).some(v=>v>.06));assert.ok(Math.abs(a[0][Math.round(sr*.99)]-.3)<.0001);assert.ok(a[0].every((v,i)=>Math.abs(a[1][i]-v*.5)<1e-6));const state=createFx(f,sr,2);for(let i=0;i<x.length;i+=127)processFx([x.subarray(i,i+127),y.subarray(i,i+127)],b.map(c=>c.subarray(i,i+127)),state);assert.deepEqual(a,b);processFx(copy,copy,createFx(f,sr,2));assert.deepEqual(a,copy);});

test("wet tone filters low and high delay returns while preserving the direct signal",()=>{
 const sr=48000,n=sr*2,f={...DEFAULT_FX,reverb:0,echo:.5,delayMs:250,feedback:0};
 for(const hz of [50,900,12000]){
  const x=Float32Array.from({length:n},(_,i)=>.2*Math.sin(2*Math.PI*hz*i/sr)),base=new Float32Array(n),filtered=new Float32Array(n);
  processFx([x],[base],createFx(f,sr,1));processFx([x],[filtered],createFx({...f,wetTone:1},sr,1));
  assert.deepEqual(base.subarray(0,12000),filtered.subarray(0,12000));
  let a=0,b=0;for(let i=sr;i<n;i++){const direct=x[i]*.75;a+=(base[i]-direct)**2;b+=(filtered[i]-direct)**2;}
  assert.ok(b/a<(hz===900?1:.25));if(hz===900)assert.ok(b/a>.6);
 }
 assert.equal(validFx({...f,wetTone:NaN}),false);assert.equal(validFx({...f,wetTone:1.01}),false);
});
test("wet tone is deterministic with phrase echo and wet duck across blocks and in-place processing",()=>{
 const sr=48000,n=sr*2+3,x=Float32Array.from({length:n},(_,i)=>i<sr*.7?.3*Math.sin(i*.08):0),y=x.map(v=>v*.4);
 const f={...DEFAULT_FX,reverb:.12,echo:.18,wetDuck:.6,phraseEcho:.3,wetTone:.65},a=[new Float32Array(n),new Float32Array(n)],b=a.map(c=>c.slice()),copy=[x.slice(),y.slice()];
 processFx([x,y],a,createFx(f,sr,2));const state=createFx(f,sr,2);
 for(let i=0;i<n;i+=127)processFx([x.subarray(i,i+127),y.subarray(i,i+127)],b.map(c=>c.subarray(i,i+127)),state);
 assert.deepEqual(a,b);processFx(copy,copy,createFx(f,sr,2));assert.deepEqual(a,copy);
 assert.ok(a.every(c=>c.every(Number.isFinite)));
 const bypass={...DEFAULT_FX,reverb:0,wetTone:1};assert.equal(fxEnabled(bypass),false);
});
