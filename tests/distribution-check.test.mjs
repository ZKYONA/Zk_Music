import {test} from "node:test";
import assert from "node:assert/strict";
import {wav24} from "../src/audio/zk-next/pcm.ts";
import {cleanDeliveryMetadata,inspectDeliveryWav,deliveryManifest} from "../src/audio/zk-next/distributionCheck.ts";
const sr=48000;
const stereo=(seconds,amplitude)=>({sampleRate:sr,channels:Array.from({length:2},()=>Float32Array.from({length:sr*seconds},(_,i)=>amplitude*Math.sin(2*Math.PI*440*i/sr)))});
const metadata={title:" Canción ",artist:" ZK ",credits:"",isrc:"CL-ABC-26-12345",explicit:false};
test("canonical final WAV inspection reports actual encoded peak, frame count and format",()=>{
 const wav=wav24(stereo(1,.5)),original=wav.slice(0),result=inspectDeliveryWav(wav,null);
 assert.equal(result.frames,sr);assert.equal(result.duration,1);assert.equal(result.bits,24);assert.equal(result.channels,2);assert.ok(Math.abs(result.peakDb+6.0206)<.001);assert.equal(result.nearClipSamples,0);assert.ok(result.warnings.some(w=>w.includes("sin master")));assert.deepEqual(wav,original);
});
test("silence, near clipping and damaged headers are detected",()=>{
 const silent=inspectDeliveryWav(wav24(stereo(3,0)),null);assert.ok(silent.warnings.some(w=>w.includes("señal suficiente")));assert.equal(silent.leadingQuietSeconds,3);
 const loud=inspectDeliveryWav(wav24(stereo(1,1)),null);assert.ok(loud.nearClipSamples>0);
 const bad=wav24(stereo(1,.2));new DataView(bad).setUint16(34,16,true);assert.throws(()=>inspectDeliveryWav(bad,null));
 assert.throws(()=>inspectDeliveryWav(wav24(stereo(1,.2)).slice(0,-6),null));
});
test("metadata is normalized without inventing identifiers and invalid fields fail",()=>{
 const clean=cleanDeliveryMetadata(metadata);assert.equal(clean.title,"Canción");assert.equal(clean.artist,"ZK");assert.equal(clean.isrc,"CLABC2612345");
 assert.equal(cleanDeliveryMetadata({...metadata,isrc:""}).isrc,"");
 for(const bad of [{title:" "},{artist:""},{isrc:"123"},{credits:"a\nb"}])assert.throws(()=>cleanDeliveryMetadata({...metadata,...bad}));
 const manifest=deliveryManifest(metadata,inspectDeliveryWav(wav24(stereo(1,.2)),null),null,94);
 assert.equal(manifest.audioFile,"master.wav");assert.equal(manifest.bpm,94);assert.equal(manifest.metadata.artist,"ZK");assert.match(manifest.notes,/No certifica/);
});
