import test from "node:test";
import assert from "node:assert/strict";
import { extendRest } from "./restTimer.ts";

test("extending rest adds 30 seconds to both remaining and total duration", () => {
  const extended = extendRest({ left: 30, total: 90, end: 120000 });
  assert.equal(extended.left, 60);
  assert.equal(extended.total, 120);
  assert.equal(extended.left / extended.total, 0.5);
  assert.equal(extended.end, 150000);
});
