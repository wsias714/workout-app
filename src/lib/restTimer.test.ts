import test from "node:test";
import assert from "node:assert/strict";
import { extendRest, restLeft, startRest } from "./restTimer.ts";

test("extending rest adds 30 seconds to both remaining and total duration", () => {
  const extended = extendRest({ total: 90, end: 120000 });
  assert.equal(restLeft(extended, 90000), 60);
  assert.equal(extended.total, 120);
  assert.equal(restLeft(extended, 90000) / extended.total, 0.5);
  assert.equal(extended.end, 150000);
});

test("remaining time comes from the clock and never goes below zero", () => {
  const rest = startRest(120, 1000);
  assert.equal(rest.by, 1000);
  assert.equal(restLeft(rest, 1000), 120);
  assert.equal(restLeft(rest, 61500), 60);
  assert.equal(restLeft(rest, 999999), 0);
});
