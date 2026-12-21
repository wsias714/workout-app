import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Regression guard: the swipe wrapper around set rows must not use overflow-x: hidden.
// That value makes the wrapper a scroll container around the weight/reps inputs, and iOS
// scrolls such containers when a field is focused (the set rows appeared to drop down).
test("SwipeableRow clips with overflow-x: clip, not hidden", () => {
  const src = readFileSync(new URL("../components/SwipeableRow.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /overflowX:\s*"hidden"/);
  assert.match(src, /overflowX:\s*"clip"/);
});
