import {test} from "node:test";
import assert from "node:assert/strict";
import {balanceVocalLayers} from "../src/audio/zk-next/vocalLayerBalance.ts";
const lead={role:"lead",rmsDb:-19,peakDb:-5,gainDb:0};
const backing={role:"backing",rmsDb:-29,peakDb:-6,gainDb:0};
test("combined backing amplitudes stay below lead budget without touching the lead or input",()=>{
 const input=[lead,backing,{...backing,rmsDb:-30},{...backing,rmsDb:-26}],before=JSON.stringify(input);
 const r=balanceVocalLayers(input);
 assert.equal(r.gains[0],0);assert.equal(r.report.status,"adjusted");assert.ok(r.report.estimatedRelativeDb<=-9+1e-8);
 assert.ok(r.gains.slice(1).every(g=>g<0));assert.equal(JSON.stringify(input),before);
});
test("a single quiet layer is unchanged, while a sparse layer cannot be boosted past its peak budget",()=>{
 const a=balanceVocalLayers([lead,backing]);assert.deepEqual(a.gains,[0,0]);assert.equal(a.report.status,"unchanged");
 const b=balanceVocalLayers([lead,{...backing,rmsDb:-50,peakDb:-1,gainDb:8}]);assert.equal(b.gains[1],-2);assert.equal(b.gains[0],0);
});
test("no measurable lead preserves input and invalid metrics are rejected",()=>{
 const a=balanceVocalLayers([{...lead,rmsDb:-90},backing]);assert.deepEqual(a.gains,[0,0]);assert.equal(a.report.status,"unmeasurable");
 assert.deepEqual(balanceVocalLayers([]).gains,[]);assert.throws(()=>balanceVocalLayers([lead,{...backing,rmsDb:NaN}]));assert.throws(()=>balanceVocalLayers([lead,{...backing,peakDb:-40}]));
});
