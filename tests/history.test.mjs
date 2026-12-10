import {test} from "node:test";import assert from "node:assert/strict";
import {initialHistory,commitHistory,undoHistory,redoHistory} from "../src/audio/zk-next/history.ts";
test("undo redo and branching",()=>{let h=initialHistory(0);h=commitHistory(h,1);h=commitHistory(h,2);h=undoHistory(h);assert.equal(h.present,1);h=redoHistory(h);assert.equal(h.present,2);h=commitHistory(undoHistory(h),3);assert.deepEqual(h.future,[]);assert.equal(h.present,3);});
test("history is bounded and no-op does not add entry",()=>{let h=initialHistory(0);for(let i=1;i<40;i++)h=commitHistory(h,i);assert.equal(h.past.length,24);assert.equal(commitHistory(h,39),h);});
