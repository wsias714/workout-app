import test from "node:test";
import assert from "node:assert/strict";
import { atGym, gymChoice, gymsFor, isMachine } from "./gymTrend.ts";

const wk = (date: string, gym: string | undefined, name: string) => ({ date, gym, exercises: [{ name, sets: [{ weight: 50, reps: 8 }] }] });

test("machines, cables, plate-loaded and Smith are machines; free weights are not", () => {
  for (const n of ["Leg Extension (Machine)", "Lat Pulldown", "Triceps Pushdown (Cable - Straight Bar)", "Seated Press - Plate", "High Row (Plated)", "Leg Press", "Deadlift (Smith Machine)", "Vertical Row", "Seated Row (Home Cable)"]) assert.equal(isMachine(n), true, n);
  for (const n of ["Squat (Barbell)", "Bicep Curl (Dumbbell)", "Pull Up", "Plank", "Barbell Row", "Push Up", "Chest Fly (Band)"]) assert.equal(isMachine(n), false, n);
});

test("a machine starts at the active gym, else the latest used, and never offers all gyms", () => {
  const ws = [wk("2026-03-01", "hoa", "Leg Press"), wk("2026-02-01", undefined, "Leg Press")];
  assert.deepEqual(gymChoice(ws, "Leg Press", "main"), { options: ["hoa", "main"], start: "main" });
  assert.deepEqual(gymChoice(ws, "Leg Press", "home"), { options: ["hoa", "main"], start: "hoa" });
  assert.deepEqual(gymChoice(ws.slice(0, 1), "Leg Press", "main"), { options: [], start: "hoa" });
});

test("a free weight starts at all gyms; no choice with one gym or no data", () => {
  const ws = [wk("2026-03-01", "hoa", "Squat"), wk("2026-02-01", "main", "Squat")];
  assert.deepEqual(gymChoice(ws, "Squat", "hoa"), { options: [null, "hoa", "main"], start: null });
  assert.deepEqual(gymChoice([], "Leg Press", "hoa"), { options: [], start: null });
  assert.deepEqual(gymsFor(ws, "Bench"), []);
});

test("atGym: a workout with no gym is the main gym's", () => {
  const ws = [wk("2026-03-01", "hoa", "Squat"), wk("2026-02-01", undefined, "Squat")];
  assert.deepEqual(atGym(ws, "main"), [ws[1]]);
  assert.equal(atGym(ws, null), ws);
});
