import {test} from "node:test";import assert from "node:assert/strict";
import {suggestBeat,BEAT_GENRES,BEAT_MOODS} from "../src/audio/zk-next/beatAssistant.ts";
import {validatePattern} from "../src/audio/zk-next/sequencer.ts";
test("all genre and mood combinations stay valid, reproducible and honor tempo",()=>{
 for(const genre of BEAT_GENRES)for(const mood of BEAT_MOODS)for(let root=0;root<12;root++){
  const a=suggestBeat(genre,root,19,123,mood);
  assert.deepEqual(validatePattern(a),a);assert.deepEqual(a,suggestBeat(genre,root,19,123,mood));assert.equal(a.bpm,123);
 }
});
test("mood changes harmony, note duration and drum density",()=>{
 const relaxed=suggestBeat("trap",0,19,120,"relaxed"),energetic=suggestBeat("trap",0,19,120,"energetic"),cinematic=suggestBeat("trap",0,19,120,"cinematic");
 assert.ok(relaxed.drums.hat.filter(Boolean).length<energetic.drums.hat.filter(Boolean).length);
 assert.equal(relaxed.melody.length,4);assert.equal(energetic.melody.length,1);assert.equal(cinematic.melody.steps[0].length,4);
 assert.notDeepEqual(relaxed.melody.steps,energetic.melody.steps);
 assert.throws(()=>suggestBeat("trap",0,19,120,"invalid"));
});
