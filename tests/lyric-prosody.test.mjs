import {test} from "node:test";
import assert from "node:assert/strict";
import {wordProsody,analyzeLyricMeter} from "../src/creative/lyricProsody.ts";
import {rhymeIdeas} from "../src/creative/lyrics.ts";
test("Spanish written prosody accounts for stressed hiatus, diphthongs and silent u",()=>{
 assert.equal(wordProsody("canción").syllables,2);
 assert.equal(wordProsody("canción").consonant,"on");
 assert.equal(wordProsody("guitarra").syllables,3);
 assert.equal(wordProsody("poeta").syllables,3);
 assert.equal(wordProsody("río").syllables,2);
 assert.equal(wordProsody("música").finalStress,"esdrujula");
 assert.equal(wordProsody("vida").finalStress,"llana");
 assert.equal(wordProsody("123"),null);
});
test("rhyme suggestions prioritize stressed consonance and exclude the source",()=>{
 const words=rhymeIdeas("corazón");assert.ok(words.includes("canción"));assert.ok(!words.includes("corazón"));
 assert.equal(wordProsody("cielo").consonant,wordProsody("vuelo").consonant);
 assert.equal(wordProsody("vida").assonant,wordProsody("brisa").assonant);
 assert.notEqual(wordProsody("vida").consonant,wordProsody("brisa").consonant);
});
test("meter respects sections, tempo, line budget and final stress",()=>{
 const lyrics="[Verso 1]\nMi corazón\nLa música\nEsta noche quiero caminar sin miedo por toda la ciudad\n\n[Coro]\nVida";
 const slow=analyzeLyricMeter(lyrics,60,2,"melodic"),fast=analyzeLyricMeter(lyrics,180,1,"melodic");
 assert.equal(slow.length,4);assert.equal(slow[0].line,2);assert.equal(slow[0].syllables,4);assert.equal(slow[0].poeticSyllables,5);
 assert.equal(slow[1].poeticSyllables,3);assert.equal(slow[3].section,"Coro");
 assert.equal(slow[2].dense,false);assert.equal(fast[2].dense,true);
 assert.ok(fast[2].syllablesPerBeat>slow[2].syllablesPerBeat);
 assert.throws(()=>analyzeLyricMeter(lyrics,201,1,"rap"));assert.deepEqual(analyzeLyricMeter("",100,1,"rap"),[]);
});
