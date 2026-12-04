import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detectPitchYin} from '../src/audio/zk-next/pitch.ts';
test('YIN detects A4 and A3 from synthetic sine waves',()=>{for(const f of [220,440]){const sr=48000;const r=detectPitchYin(Float32Array.from({length:2048},(_,i)=>.4*Math.sin(2*Math.PI*f*i/sr)),sr);assert.ok(r);assert.ok(Math.abs(r.frequency-f)<2);assert.equal(r.note,'A');assert.ok(r.confidence>.9);}});
test('YIN rejects silence',()=>assert.equal(detectPitchYin(new Float32Array(2048),48000),null));
