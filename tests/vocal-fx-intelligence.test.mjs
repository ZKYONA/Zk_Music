import {test} from "node:test";import assert from "node:assert/strict";import {planVocalFx} from "../src/audio/zk-next/vocalFxIntelligence.ts";import {validEq} from "../src/audio/zk-next/trackEq.ts";import {validFx} from "../src/audio/zk-next/track-fx.worklet.js";import {validCompressor} from "../src/audio/zk-next/track-compressor.worklet.js";
const take=(hz,amp=.2)=>({sampleRate:48000,channels:[Float32Array.from({length:48000},(_,i)=>amp*Math.sin(2*Math.PI*hz*i/48000))]});
test("editable genre and tempo settings with bounded EQ and unchanged input",()=>{const a=take(220),before=a.channels[0].slice(),rap=planVocalFx(a,"dembow","energetic",120,"rap",true),song=planVocalFx(a,"rnb","romantic",90,"melodic",true);assert.equal(rap.profile,"dry");assert.equal(rap.fx.delayMs,250);assert.equal(song.profile,"ambient");assert.equal(song.fx.delayMs,500);assert.ok(rap.fx.reverb<song.fx.reverb);assert.equal(rap.fx.wetDuck,.8);assert.equal(song.fx.wetDuck,.6);assert.equal(planVocalFx(a,"rnb","romantic",90,"melodic",false).fx.wetDuck,0);assert.ok(rap.measured);assert.equal(rap.eq.low,-1.5);assert.deepEqual(a.channels[0],before);for(const x of [rap,song]){assert.ok(validEq(x.eq));assert.ok(validFx(x.fx));if(x.compressor)assert.ok(validCompressor(x.compressor));}});
test("bright signal is not boosted; silence gets no wet effects",()=>{const bright=planVocalFx(take(8000),"trap","dark",140,"melodic",true);assert.ok(bright.eq.high<0);assert.equal(bright.eq.mid,0);const silent=planVocalFx(take(220,0),"rnb","romantic",90,"melodic",true);assert.equal(silent.measured,false);assert.equal(silent.fx.reverb,0);assert.equal(silent.fx.echo,0);assert.equal(silent.fx.wetDuck,0);assert.equal(silent.compressor,undefined);});

test("phrase echo is selected only for suitable lead vocals with pauses",()=>{const a=take(220);a.channels[0].fill(0,24000);const lead=planVocalFx(a,"rnb","romantic",90,"melodic",true);assert.equal(lead.fx.phraseEcho,.24);assert.equal(planVocalFx(a,"rnb","romantic",90,"melodic",false).fx.phraseEcho,0);assert.equal(planVocalFx(take(220),"rnb","romantic",90,"melodic",true).fx.phraseEcho,0);assert.equal(planVocalFx(a,"dembow","energetic",150,"rap",true).fx.phraseEcho,0);});

test("automatic wet tone is bounded, genre-aware and disabled on unmeasured vocals",()=>{
 const a=take(220),rap=planVocalFx(a,"dembow","energetic",150,"rap",true),ambient=planVocalFx(a,"rnb","romantic",90,"melodic",true);
 assert.equal(rap.fx.wetTone,.75);assert.equal(ambient.fx.wetTone,.45);
 assert.equal(planVocalFx(a,"rnb","romantic",90,"melodic",false).fx.wetTone,.55);
 assert.equal(planVocalFx(take(220,0),"rnb","romantic",90,"melodic",true).fx.wetTone,0);
 assert.ok(validFx(rap.fx)&&validFx(ambient.fx));
});
