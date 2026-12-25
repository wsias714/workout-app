import test from "node:test";
import assert from "node:assert/strict";
import { yAxis } from "./chartAxis.ts";

test("axis hugs the data with round ticks", () => {
  assert.deepEqual(yAxis([412, 490, 455]), { domain: [400, 500], ticks: [400, 425, 450, 475, 500] });
});

test("axis covers every value, stays readable, and copes with one repeated value", () => {
  for (const v of [[100, 100], [0, 0], [3, 4], [20, 1310], [0, 9000]]) {
    const { domain: [a, b], ticks } = yAxis(v);
    assert.ok(a <= Math.min(...v) && b >= Math.max(...v) && b > a, String(v));
    assert.ok(a >= 0 && ticks.length >= 2 && ticks.length <= 6, String(v));
    assert.equal(ticks.at(-1), b);
  }
});
