import test from "node:test";
import assert from "node:assert/strict";
import { fixWorkout, keptExercises, newestWorkout, nextFixId } from "./fixWorkout.ts";
import { mergeData } from "../sync/merge.ts";
import type { GymData, Workout } from "../sync/types.ts";

const wk = (id: string, date: string, weight = 100): Workout =>
  ({ id, name: "Legs", date, gym: "hoa", exercises: [{ name: "Squat", sets: [{ weight, reps: 5, done: true }, { weight, reps: 5, done: true }] }] });
const data = (workouts: Workout[]): GymData =>
  ({ workouts, activity: [], meta: { gyms: [{ id: "hoa", name: "HOA" }], activeGym: "hoa", routines: [], customExercises: [], settings: {} } });
const old = data([wk("b", "2026-02-02T00:00:00.000Z"), wk("a", "2026-01-01T00:00:00.000Z")]);
const edit = (weight: number) => [{ name: "Squat", sets: [{ weight, reps: 5, done: true }] }];

test("a fix keeps date, name, gym and place in the list, under a new id with the old one tombstoned", () => {
  const out = fixWorkout(old, "b", edit(90), 1234)!;
  assert.deepEqual(out.workouts.map((w) => w.id), ["b~2", "a"]);
  assert.deepEqual(out.workouts[0], { ...old.workouts[0], id: "b~2", exercises: edit(90) });
  assert.equal(out.meta.tomb!.workouts.b, 1234);
  assert.equal(out.id, "b~2");
  assert.equal(old.workouts[0].id, "b"); // input untouched
});

test("a stale remote copy does not bring the old workout back, in either merge order", () => {
  const fixed: GymData = { ...old, ...fixWorkout(old, "b", edit(90), 1234)! };
  for (const m of [mergeData(fixed, old), mergeData(old, fixed)]) {
    assert.deepEqual(m.workouts.map((w) => w.id), ["b~2", "a"]);
    assert.equal(m.workouts[0].exercises[0].sets[0].weight, 90);
  }
  // fixed a second time, while Dropbox still has the first fix
  const twice: GymData = { ...fixed, ...fixWorkout(fixed, "b~2", edit(95), 2000)! };
  assert.deepEqual(mergeData(twice, mergeData(fixed, old)).workouts.map((w) => w.id), ["b~3", "a"]);
});

test("the same workout fixed on two phones ends up as one workout", () => {
  const p1: GymData = { ...old, ...fixWorkout(old, "b", edit(90), 1)! };
  const p2: GymData = { ...old, ...fixWorkout(old, "b", edit(80), 2)! };
  assert.equal(mergeData(p1, p2).workouts.length, 2);
  assert.deepEqual(mergeData(p1, p2).workouts, mergeData(p2, p1).workouts);
});

test("nothing is written when the workout is gone or the result is empty", () => {
  assert.equal(fixWorkout(old, "zz", edit(1), 1), null);
  assert.equal(fixWorkout(old, "b", [{ name: "Squat", sets: [{ weight: 5, reps: 0 }] }], 1), null);
  assert.deepEqual(keptExercises([{ name: "X", sets: [] }]), []);
});

test("newest is by date, not by position", () => {
  assert.equal(newestWorkout([wk("a", "2026-01-01"), wk("b", "2026-02-01")])!.id, "b");
  assert.equal(newestWorkout([]), null);
  assert.equal(nextFixId("strong_2026-01-01T10:00_Legs"), "strong_2026-01-01T10:00_Legs~2");
});
