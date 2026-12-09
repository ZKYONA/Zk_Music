import {test} from "node:test";
import assert from "node:assert/strict";
import {drumGestures} from "../src/audio/zk-next/drumPerformance.ts";
import {suggestBeat,BEAT_GENRES,BEAT_MOODS} from "../src/audio/zk-next/beatAssistant.ts";
import {DEFAULT_PATTERN,renderPattern,renderPatternStems,BEAT_STEMS,encodePattern,decodePattern,validatePattern} from "../src/audio/zk-next/sequencer.ts";
test("urban hat fill respects adjacent attacks, phrase position and humanization",()=>{
 const get=(bar=3,h=1,next=false)=>drumGestures("urban","hat",14,bar,h,next);
 assert.equal(get().length,2);assert.deepEqual(get()[1],{offsetSteps:.5,gain:.36});
 assert.equal(get(2).length,1);assert.equal(get(3,1,true).length,1);assert.equal(get(3,.1).length,1);
 assert.deepEqual(get(3,0),[{offsetSteps:0,gain:1}]);
 for(const kind of ["kick","snare","clap"])assert.equal(drumGestures("urban",kind,14,3,1,false).length,1);
});
test("all genre grooves survive pattern serialization and reject unknown profiles",()=>{
 for(const genre of BEAT_GENRES)for(const mood of BEAT_MOODS){const p=suggestBeat(genre,0,8,100,mood);assert.equal(decodePattern(encodePattern(p)).drumGroove,p.drumGroove);}
 assert.throws(()=>validatePattern({...DEFAULT_PATTERN,drumGroove:"unknown"}),/Groove/);
});
test("drum groove changes playback reproducibly and retains stem reconstruction",()=>{
 const p={...DEFAULT_PATTERN,bars:1,bpm:120,humanize:100,drumGroove:"urban",drums:{kick:Array(16).fill(false),snare:Array(16).fill(false),clap:Array(16).fill(false),hat:Array.from({length:16},(_,i)=>i===14)},bass:false};
 const opts={linearTail:true,performanceBar:3},a=renderPattern(p,{}, {},undefined,opts);
 assert.deepEqual(a.channels,renderPattern(p,{}, {},undefined,opts).channels);
 assert.notDeepEqual(a.channels,renderPattern({...p,drumGroove:"straight"}, {}, {},undefined,opts).channels);
 const stems=renderPatternStems(p,{}, {},opts);
 for(let c=0;c<2;c++)for(let i=0;i<a.channels[c].length;i++)assert.ok(Math.abs(a.channels[c][i]-BEAT_STEMS.reduce((n,r)=>n+stems[r].channels[c][i],0))<1e-5);
});
