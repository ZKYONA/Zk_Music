import {test} from "node:test";import assert from "node:assert/strict";
import {inferMixRole,measureClip,smartSettings,MIX_STYLES,MIX_ROLES} from "../src/audio/zk-next/smartMix.ts";
import {validEq} from "../src/audio/zk-next/trackEq.ts";
import {validCompressor} from "../src/audio/zk-next/track-compressor.worklet.js";
test("role hints are accent-insensitive and distinguish backing vocals",()=>{
 assert.equal(inferMixRole("Batería acústica"),"drums");assert.equal(inferMixRole("Voz principal"),"voice");assert.equal(inferMixRole("Voz coros"),"backing");assert.equal(inferMixRole("Bajo 01"),"bass");assert.equal(inferMixRole("track 1"),"other");
});
test("active RMS ignores leading silence and respects trim without changing input",()=>{
 const c=new Float32Array(48000);c.fill(.1,24000);const before=c.slice();
 const all=measureClip([c],48000),trim=measureClip([c],48000,24000,48000);
 assert.ok(Math.abs(all.activeRmsDb+20)<.001);assert.deepEqual(all,trim);assert.deepEqual(c,before);
 assert.equal(measureClip([c],48000,0,24000).activeRmsDb,null);
});
test("all role presets are bounded and additional tracks reserve headroom",()=>{
 const level={peakDb:-9,activeRmsDb:-26};
 for(const role of MIX_ROLES)for(const style of MIX_STYLES){const s=smartSettings(level,role,style,8);assert.ok(s.gainDb>=-36&&s.gainDb<=12);assert.ok(validEq(s.eq));if(s.compressor)assert.ok(validCompressor(s.compressor));assert.ok(s.gainDb<=smartSettings(level,role,style,1).gainDb);}
 assert.equal(smartSettings({peakDb:-240,activeRmsDb:null},"voice","balanced",1),null);
});

test("large mixes and common stem filenames are supported",()=>{assert.equal(inferMixRole("voz_principal.wav"),"voice");assert.equal(inferMixRole("kick_01.wav"),"drums");assert.ok(smartSettings({peakDb:-12,activeRmsDb:-25},"voice","balanced",32));assert.throws(()=>smartSettings({peakDb:-12,activeRmsDb:-25},"voice","balanced",33));});
