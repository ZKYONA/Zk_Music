import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sanitizeStudioPreferences} from '../src/preferences.ts';
test('corrupted local settings cannot inject invalid profiles or numbers',()=>{
 const p=sanitizeStudioPreferences({profile:'__proto__',enhancement:'wrong',fx:{low:999,output:NaN},ambience:{feedback:Infinity},tuning:{root:99,scale:'bad'},bpm:-1,monitor:true});
 assert.equal(p.profile,undefined);assert.equal(p.enhancement,undefined);assert.equal(p.fx.low,8);assert.equal(p.fx.output,-1);assert.equal(p.ambience.feedback,18);assert.equal(p.tuning.root,11);assert.equal(p.tuning.scale,'chromatic');assert.equal(p.bpm,50);assert.equal(p.monitor,false);
});
test('valid saved values survive; monitoring never auto-enables',()=>{const p=sanitizeStudioPreferences({profile:'high',voiceCharacter:'warm',enhancement:'clean',beatVolume:63,tuning:{root:7,scale:'minor'},metronome:true,monitor:true,inputDeviceId:'default'});assert.equal(p.profile,'high');assert.equal(p.beatVolume,63);assert.deepEqual(p.tuning,{root:7,scale:'minor'});assert.equal(p.metronome,true);assert.equal(p.monitor,false);assert.equal(p.inputDeviceId,'default');});
test('null and arrays yield safe defaults',()=>{for(const x of [null,[],4,'broken']){const p=sanitizeStudioPreferences(x);assert.equal(p.bpm,120);assert.equal(p.fx.highPass,80);}});

test("parallel vocal blend is bounded and legacy settings default to bypass",()=>{assert.equal(sanitizeStudioPreferences({fx:{parallel:150}}).fx.parallel,100);assert.equal(sanitizeStudioPreferences({fx:{parallel:-1}}).fx.parallel,0);assert.equal(sanitizeStudioPreferences({fx:{}}).fx.parallel,0);});
