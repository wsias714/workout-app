import test from "node:test";
import assert from "node:assert/strict";
import { adjust, currentMode, heaviestSet, lastSession, planFor, refill, repeatExercises, setWeight } from "./prefill.ts";

const s = (...xs: [number, number][]) => xs.map(([weight, reps]) => ({ weight, reps }));
const wk = (date: string, gym: string | undefined, sets: { weight: number; reps: number }[], name = "Squat", n?: number) =>
  ({ name: "Legs", date: `${date}T10:00:00.000Z`, gym, exercises: [{ name, sets, n }] });

test("starts at last time's weights, reps and set count, not the routine's", () => {
  const p = planFor([wk("2026-01-01", "main", s([100, 5])), wk("2026-01-08", "main", s([225, 8], [275, 8], [295, 6]))], { name: "Squat", sets: 5, reps: 12, weight: 100 }, "main", 8);
  assert.deepEqual(p.base, s([225, 8], [275, 8], [295, 6]));
  assert.equal(p.from, "last");
});

test("prefers the same gym over a newer session elsewhere, in any order; falls back to any gym", () => {
  const a = wk("2026-01-01", undefined, s([200, 5])); // no gym = main
  const b = wk("2026-02-01", "hoa", s([150, 5]));
  for (const ws of [[a, b], [b, a]]) {
    assert.equal(lastSession(ws, "Squat", "main")!.sets[0].weight, 200);
    assert.equal(lastSession(ws, "Squat", "hoa")!.sets[0].weight, 150);
    assert.equal(lastSession(ws, "Squat", "home")!.sets[0].weight, 150);
  }
  assert.equal(lastSession([a], "Bench", "main"), null);
});

test("no history: the routine's numbers, then plain defaults", () => {
  assert.deepEqual(planFor([], { name: "Row", sets: 2, reps: 10, weight: 50 }, "main", 8), { base: s([50, 10], [50, 10]), from: "routine" });
  assert.deepEqual(planFor([], { name: "Row" }, "main", 8), { base: s([0, 8], [0, 8], [0, 8]), from: "none" });
});

test("numbers edited after the last session win once, until the next session is logged", () => {
  const re = { name: "Squat", sets: 2, reps: 5, weight: 300, setAt: Date.parse("2026-01-10") };
  const before = wk("2026-01-08", "main", s([225, 8], [275, 8], [295, 6]));
  assert.deepEqual(planFor([before], re, "main", 8).base, s([300, 5], [300, 5]));
  assert.deepEqual(planFor([wk("2026-01-12", "main", s([300, 4])), before], re, "main", 8).base, s([300, 4]));
});

test("an edited routine with no weight keeps last time's weights", () => {
  const re = { name: "Squat", sets: 3, reps: 5, weight: 0, setAt: Date.parse("2026-02-01") };
  assert.deepEqual(planFor([wk("2026-01-08", "main", s([225, 8], [275, 8]))], re, "main", 8).base, s([225, 5], [275, 5], [275, 5]));
});

test("a rolled-up session gets its set count back; sets with no reps are ignored", () => {
  assert.equal(lastSession([wk("2026-01-01", "main", s([200, 5]), "Squat", 3)], "Squat", "main")!.sets.length, 3);
  assert.deepEqual(lastSession([wk("2026-01-01", "main", s([200, 0], [190, 5]))], "Squat", "main")!.sets, s([190, 5]));
});

test("repeat last carries numbers edited in the routine of the same name and gym", () => {
  const w = { ...wk("2026-01-01", "main", s([200, 5])), exercises: [{ name: "Squat", sets: s([200, 5]) }, { name: "Row", sets: s([90, 5], [90, 5]) }] };
  const edited = { name: "Squat", sets: 3, reps: 5, weight: 210, setAt: 9 };
  const routines = [{ name: "Legs", gym: "hoa", exercises: [{ ...edited, weight: 1 }] }, { name: "Legs", exercises: [edited, { name: "Row", sets: 9, reps: 9, weight: 9 }] }];
  assert.deepEqual(repeatExercises(w, routines), [edited, { name: "Row", sets: 2 }]);
});

test("more weight, more reps, lighter", () => {
  const b = s([200, 8], [62.5, 5], [5, 5], [0, 20]);
  assert.deepEqual(adjust(b, "weight", 5), s([205, 8], [67.5, 5], [10, 5], [0, 20]));
  assert.deepEqual(adjust(b, "weight", 5, true)[3], { weight: 5, reps: 20 });
  assert.deepEqual(adjust(b, "reps", 5), s([200, 9], [62.5, 6], [5, 6], [0, 21]));
  assert.deepEqual(adjust(b, "lighter", 5), s([180, 8], [55, 5], [5, 5], [0, 20]));
  assert.deepEqual(adjust(b, "same", 5), b);
});

test("refill changes unchecked sets only and never stacks; the current choice is read from the sets", () => {
  const base = s([100, 8], [110, 6]);
  const sets = [{ weight: 97, reps: 3, done: true }, { weight: 1, reps: 1, done: false }, { weight: 1, reps: 1, done: false }];
  const once = refill(sets, base, "weight", 5);
  assert.deepEqual(once.map((x) => [x.weight, x.reps]), [[97, 3], [115, 6], [115, 6]]);
  assert.deepEqual(refill(once, base, "weight", 5), once);
  assert.equal(currentMode([{ sets: once, base }], ["same", "weight"], 5), "weight");
  assert.equal(currentMode([{ sets, base }], ["same", "weight"], 5), null);
  assert.equal(currentMode([{ sets: sets.map((x) => ({ ...x, done: true })), base }], ["same"], 5), null);
});

test("a weight change carries to later unchecked sets that had the same weight, so a pyramid stays a pyramid", () => {
  const sets = [{ weight: 100, reps: 8 }, { weight: 100, reps: 8 }, { weight: 100, reps: 8, done: true }, { weight: 120, reps: 8 }, { weight: 100, reps: 8 }];
  assert.deepEqual(setWeight(sets, 1, 105, sets.map((x) => x.weight)).map((x) => x.weight), [100, 105, 100, 120, 105]);
  // typing "120" passes through 1 and 12: compare with the weights before typing began, not the last keystroke
  const was = [100, 12, 100];
  let t = s([100, 8], [12, 8], [100, 8]);
  for (const v of [1, 12, 120]) t = setWeight(t, 0, v, was);
  assert.deepEqual(t.map((x) => x.weight), [120, 12, 120]);
});

test("a routine remembers the heaviest set, most reps at that weight", () => {
  assert.deepEqual(heaviestSet(s([135, 8], [160, 3], [160, 4], [150, 9])), { weight: 160, reps: 4 });
  assert.deepEqual(heaviestSet(s([0, 12], [0, 15])), { weight: 0, reps: 15 });
});
