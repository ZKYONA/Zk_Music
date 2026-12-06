import {test} from "node:test";import assert from "node:assert/strict";
import {BEAT_GENRES,BEAT_GENRE_NAMES,BEAT_MOODS,BEAT_TEMPOS,beatPalette,suggestBeat,suggestedArrangement} from "../src/audio/zk-next/beatAssistant.ts";
import {validatePattern,songBars,RECORDED_INSTRUMENTS,DRUM_KITS,encodePattern,decodePattern} from "../src/audio/zk-next/sequencer.ts";
test("all styles have a valid playable palette and portable arrangement",()=>{
 assert.equal(BEAT_GENRES.length,14);
 for(const genre of BEAT_GENRES)for(const mood of BEAT_MOODS){
  const p=suggestBeat(genre,11,23,BEAT_TEMPOS[genre],mood),palette=beatPalette(genre,mood);
  assert.ok(BEAT_GENRE_NAMES[genre]);assert.ok(RECORDED_INSTRUMENTS.includes(palette.instrument));assert.ok(RECORDED_INSTRUMENTS.includes(palette.layer));assert.ok(DRUM_KITS.includes(palette.drumKit));
  const song={...p,arrangement:suggestedArrangement(genre),drumKit:palette.drumKit,humanize:palette.humanize,melody:{...p.melody,instrument:palette.instrument,layer:palette.layer}};
  assert.deepEqual(validatePattern(song),song);assert.deepEqual(decodePattern(encodePattern(song)),song);
  assert.ok(songBars(song)>=28&&songBars(song)<=32);
 }
});
test("house keeps four-on-the-floor; R&B uses extended chords",()=>{
 for(let seed=0;seed<20;seed++){const p=suggestBeat("house",0,seed);assert.deepEqual(p.drums.kick.map((v,i)=>v?i:-1).filter(i=>i>=0),[0,4,8,12]);}
 assert.equal(suggestBeat("rnb",0,1).melody.steps[0].length,4);
});

test("Latin palette variants keep distinct rhythms and signature instruments in dark mood",()=>{const genres=["reggaeton-classic","dembow","latin-trap","latin-guitar"];const patterns=genres.map(g=>suggestBeat(g,9,11,BEAT_TEMPOS[g],"dark"));assert.equal(new Set(patterns.map(p=>JSON.stringify(p.drums))).size,4);assert.equal(beatPalette("latin-guitar","dark").instrument,"guitar");assert.equal(beatPalette("dembow","dark").instrument,"trumpet");assert.equal(beatPalette("latin-trap","dark").layer,"guitar-electric");assert.notDeepEqual(patterns[0].drums,suggestBeat("reggaeton",9,11,92,"dark").drums);});
