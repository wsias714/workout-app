import test from "node:test";
import assert from "node:assert/strict";
import { draftExercise, saveDraft, type Draft } from "./routineEdit.ts";

const routines = [
  { id: "r1", name: "Legs", gym: "main", coach: true, updated: 5, exercises: [{ name: "Squat", sets: 3, reps: 8, weight: 200, setAt: 4 }, { name: "Press", sets: 3, reps: 8, weight: 300 }] },
  { id: "r2", name: "Other", gym: "hoa", exercises: [] },
];
const draft = (): Draft => ({ id: "r1", name: "Legs", gym: "main", isNew: false, exercises: routines[0].exercises.map((e, i) => draftExercise(e, `k${i}`)) });

test("rename, move and reorder stamp the routine but no exercise", () => {
  const d = { ...draft(), name: " Leg Day ", gym: "home", exercises: draft().exercises.reverse() };
  const out = saveDraft(routines, d, 99);
  assert.deepEqual(out[0], { ...routines[0], name: "Leg Day", gym: "home", updated: 99, exercises: [routines[0].exercises[1], routines[0].exercises[0]] });
  assert.equal(out[1], routines[1]);
});

test("only the exercise whose numbers changed gets setAt", () => {
  const d = draft();
  d.exercises[1] = { ...d.exercises[1], weight: 310 };
  assert.deepEqual(saveDraft(routines, d, 99)[0].exercises, [routines[0].exercises[0], { name: "Press", sets: 3, reps: 8, weight: 310, setAt: 99 }]);
});

test("a new routine is added; one deleted elsewhere while editing is written back", () => {
  const d: Draft = { ...draft(), id: "new", isNew: true };
  assert.deepEqual(saveDraft(routines, d, 7).map((r) => r.id), ["r1", "r2", "new"]);
  assert.equal(saveDraft([routines[1]], draft(), 7)[1].updated, 7);
});
