import test from "node:test";
import assert from "node:assert/strict";
import { completedExercises, restoreExercise, restoreSet, setCounts, uniqueName, unsavedNote, type Session } from "./session.ts";

const make = (): Session => ({
  name: "A",
  exercises: [
    { id: "x", name: "Row", sets: [{ weight: 50, reps: 8, done: true, doneAt: 5 }, { weight: 50, reps: 8, done: false }] },
    { id: "y", name: "Plank", sets: [{ weight: 0, reps: 0, done: true }] },
  ],
});

test("only checked sets with reps are saved, without the session-only timestamp", () => {
  assert.deepEqual(completedExercises(make()), [{ name: "Row", sets: [{ weight: 50, reps: 8, done: true }] }]);
});

test("counts and note say what finishing leaves out", () => {
  assert.deepEqual(setCounts(make()), { total: 3, done: 2, unchecked: 1, noReps: 1 });
  assert.equal(unsavedNote(make()), "1 unchecked set won't be saved. 1 checked set with no reps won't be saved.");
  assert.equal(unsavedNote({ exercises: [{ id: "x", name: "Row", sets: [{ weight: 1, reps: 1, done: true }] }] }), "");
  assert.equal(setCounts(null).done, 0);
});

test("undo puts a removed exercise back in place and keeps later changes", () => {
  const s = make();
  const now = { ...s, exercises: [{ ...s.exercises[1], name: "Plank (edited)" }] };
  assert.deepEqual(restoreExercise(now, 0, s.exercises[0]).exercises.map((e) => e.name), ["Row", "Plank (edited)"]);
  assert.deepEqual(restoreExercise({ exercises: [] }, 3, s.exercises[0]).exercises.length, 1);
});

test("undo puts a deleted set back in its exercise only", () => {
  const s = make();
  const out = restoreSet(s, "x", 1, { weight: 99, reps: 1 });
  assert.deepEqual(out.exercises[0].sets.map((x) => x.weight), [50, 99, 50]);
  assert.equal(out.exercises[1], s.exercises[1]);
});

test("saving as new never reuses a routine name", () => {
  assert.equal(uniqueName("Legs", []), "Legs");
  assert.equal(uniqueName("Legs", ["Legs", "Legs 2"]), "Legs 3");
});
