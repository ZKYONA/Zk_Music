import {test} from "node:test";
import assert from "node:assert/strict";
import {decodeNativeClip,nativeWavInfo} from "../src/audio/zk-next/nativeClip.ts";
import {readPcmWav} from "../src/audio/zk-next/wavReader.ts";
import {wav24} from "../src/audio/zk-next/pcm.ts";
const sr=48000,source=(channels=2,rate=sr)=>({sampleRate:rate,channels:Array.from({length:channels},(_,c)=>Float32Array.from({length:rate},(_,i)=>Math.sin(i*.12+c)*.5))});
test("native clip reads precisely the requested frames with no change to source",async()=>{
 for(const count of [1,2]){
  const buffer=wav24(source(count)),blob=new Blob([buffer]),full=readPcmWav(buffer),range={duration:1,offset:0,trimStart:.2,trimEnd:.37},clip=await decodeNativeClip(blob,range);
  assert.equal(clip.sampleRate,sr);assert.deepEqual(clip.channels,full.channels.map(c=>c.slice(9600,17760)));
  assert.equal(blob.size,buffer.byteLength);
 }
});
test("only canonical 48k PCM24 qualifies; padded mono data remains valid",async()=>{
 const other=new Blob([wav24(source(1,44100))]);assert.equal(await decodeNativeClip(other,{duration:1,offset:0}),null);
 const odd=wav24({sampleRate:sr,channels:[Float32Array.of(.25)]});
 assert.equal(nativeWavInfo(odd.slice(0,44),odd.byteLength).frames,1);
 assert.ok(Math.abs((await decodeNativeClip(new Blob([odd]),{duration:1/sr,offset:0})).channels[0][0]-.25)<1e-6);
 const broken=odd.slice(0);new DataView(broken).setUint32(40,999,true);assert.equal(nativeWavInfo(broken.slice(0,44),broken.byteLength),null);
});
test("checks selected PCM budget before reading the data region",async()=>{
 const blob=new Blob([wav24(source())]),clip={duration:1,offset:0,trimStart:.1,trimEnd:.2};
 await assert.rejects(()=>decodeNativeClip(blob,clip,1000),/presupuesto/);
 assert.equal((await decodeNativeClip(blob,clip,4800*2*4)).channels[0].length,4800);
 await assert.rejects(()=>decodeNativeClip(blob,{...clip,trimEnd:.1}),/vacío/);
});
