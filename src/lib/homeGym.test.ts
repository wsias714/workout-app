import { test } from "node:test";
import assert from "node:assert/strict";
import { HOME_ROUTINES, addHomeGym, hasHomeGym } from "./homeGym.ts";
import { inTable } from "./muscles.ts";
import { lastWorkoutAt, planFor } from "./prefill.ts";
import { mergeData, sameData, withTomb } from "../sync/merge.ts";
import type { GymData, Meta } from "../sync/types.ts";

const meta = (): Meta => ({
  gyms: [{ id: "main", name: "Main Gym" }, { id: "hoa", name: "HOA Gym" }], activeGym: "hoa",
  routines: [{ id: "r1", gym: "hoa", name: "Mine", exercises: [], updated: 5 }], customExercises: [], settings: {},
});
const data = (m: Meta): GymData => ({ workouts: [], activity: [], meta: m });
const homeIds = (m: Meta) => m.routines.filter((r) => r.gym === "home").map((r) => r.id);
const ids = HOME_ROUTINES.map((r) => r.id);

test("adds the gym and its routines in order, switches to it, and leaves everything else alone", () => {
  const before = meta();
  const m = addHomeGym(before, 1000);
  assert.deepEqual(before, meta());
  assert.equal(hasHomeGym(before), false);
  assert.equal(hasHomeGym(m), true);
  assert.equal(m.activeGym, "home");
  assert.deepEqual(m.routines[0], before.routines[0]);
  assert.deepEqual(m.routines.slice(1).map((r) => r.name), [
    "Home Bench + Dumbbells", "Home Upper 1", "Home Lower 1", "Home Upper 2", "Home Lower 2", "Home Full Body A", "Home Full Body B",
  ]);
  assert.ok(m.routines.slice(1).every((r) => r.updated === 1000 && r.gym === "home"));
  assert.equal(new Set(ids).size, ids.length);
});

test("every exercise is in the muscle table itself, and no weight is committed", () => {
  for (const e of HOME_ROUTINES.flatMap((r) => r.exercises)) {
    assert.ok(inTable(e.name), e.name);
    assert.equal(e.weight, 0, e.name);
    assert.ok(e.sets! > 0 && e.reps! > 0, e.name);
  }
});

test("two phones adding it end up with one copy, whichever syncs first", () => {
  const a = data(addHomeGym(meta(), 1000));
  const b = data(addHomeGym(meta(), 2000));
  const ab = mergeData(a, b);
  assert.deepEqual(homeIds(ab.meta), ids);
  assert.equal(ab.meta.gyms.filter((g) => g.id === "home").length, 1);
  assert.ok(sameData(ab, mergeData(b, a)));
});

test("a deleted routine stays deleted on merge, and adding again brings it back everywhere", () => {
  const added = addHomeGym(meta(), 1000);
  const id = ids[1];
  const deleted = withTomb({ ...added, routines: added.routines.filter((r) => r.id !== id) }, "routines", id, 2000);
  assert.ok(!homeIds(mergeData(data(deleted), data(added)).meta).includes(id));
  for (const now of [3000, 2000, 1500]) { // also when the delete came from a clock running ahead
    const again = addHomeGym(deleted, now);
    assert.deepEqual(homeIds(again).sort(), [...ids].sort());
    assert.ok(homeIds(mergeData(data(again), data(deleted)).meta).includes(id));
    assert.ok(homeIds(mergeData(data(deleted), data(again)).meta).includes(id));
  }
});

test("adding again keeps routines that were edited", () => {
  const m = addHomeGym(meta(), 1000);
  m.routines[1] = { ...m.routines[1], name: "My version", updated: 1500 };
  assert.deepEqual(addHomeGym(m, 2000).routines, m.routines);
});

test("what the guide says about sets is what a workout opens with", () => {
  const bench = HOME_ROUTINES[1].exercises[0];
  const wk = (gym: string, date: string, sets: number) =>
    ({ name: "x", gym, date, exercises: [{ name: bench.name, sets: Array.from({ length: sets }, () => ({ weight: 100, reps: 6 })) }] });
  const never = planFor([], bench, "home", 8).base;
  assert.deepEqual([never.length, never[0].weight], [3, 0]);
  const elsewhere = planFor([wk("hoa", "2026-01-01T10:00:00Z", 4)], bench, "home", 8);
  assert.deepEqual([elsewhere.base.length, elsewhere.base[0].weight, elsewhere.gym], [4, 100, "hoa"]);
  assert.equal(planFor([wk("home", "2026-01-02T10:00:00Z", 2), wk("hoa", "2026-01-03T10:00:00Z", 4)], bench, "home", 8).base.length, 2);
});

test("Repeat last offers only a workout from the active gym", () => {
  const ws = [{ id: "c", gym: "hoa" }, { id: "b" }, { id: "a", gym: "hoa" }]; // newest first; no gym = main
  assert.equal(lastWorkoutAt(ws, "hoa")?.id, "c");
  assert.equal(lastWorkoutAt(ws, "main")?.id, "b");
  assert.equal(lastWorkoutAt(ws, "home"), null);
});
