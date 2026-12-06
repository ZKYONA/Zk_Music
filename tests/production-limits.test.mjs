import {test} from "node:test";import assert from "node:assert/strict";import {checkProductionBudget,MAX_PRODUCTION_SECONDS} from "../src/audio/zk-next/productionLimits.ts";
test("three minute lead and stereo backing fit mixer budget",()=>{assert.equal(MAX_PRODUCTION_SECONDS,180);assert.equal(checkProductionBudget([180],180),103680000);assert.equal(checkProductionBudget([],180),69120000);assert.ok(checkProductionBudget([90],90,90)<128*1024*1024);});
test("multiple long tracks or stereo doubles are rejected before rendering",()=>{assert.throws(()=>checkProductionBudget([180,180,180],180));assert.throws(()=>checkProductionBudget([180],180,180));assert.throws(()=>checkProductionBudget([],181));assert.throws(()=>checkProductionBudget([NaN],30));});

test("harmony is counted as another mono track",()=>{assert.equal(checkProductionBudget([90],90,0,90),69120000);assert.throws(()=>checkProductionBudget([180],180,0,180));assert.throws(()=>checkProductionBudget([30],30,0,-1));});
