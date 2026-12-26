import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/* Invented person and numbers. */
const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
const born = new Date().getFullYear() - 47;
const wk = (name, weight, reps) => ({ id: name, name: "W", date: ago(3), gym: "main", exercises: [{ name, sets: [{ weight, reps }] }] });
const r = (value, over = {}) => ({ value, date: ago(2), src: "exam", at: 1, ...over });
const data = (over = {}) => ({
  activity: [],
  workouts: [wk("Bench Press (Barbell)", 171, 7), wk("Deadlift (Barbell)", 263, 4), wk("Lat Pulldown (Cable)", 133, 9)],
  meta: {
    settings: { unit: "lb", increment: 5 }, routines: [], gyms: [], customExercises: [],
    profile: { birthYear: born, table: "m", compare: "age", updated: 1 },
    bodyweight: [{ id: "bw", date: ago(4).slice(0, 10), weight: 187.4, unit: "lb", updated: 1 }],
    exams: [{ id: "x", started: ago(5), finished: ago(1), bw: 187.4, bwUnit: "lb", updated: 1, results: {
      squat: r(219, { reps: 6, unit: "lb" }), pullups: r(7), pushups: r(23), plank: r(94), oneleg: r(8), sitrise: r(8.5),
      grip: r(46, { variant: "dyno", unit: "kg" }), walk: r(873, { hr: 131, variant: "walk1mi", unit: "s" }),
    } }],
    ...over,
  },
});
const run = (content) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "levels-"));
  const file = path.join(dir, "data.json");
  fs.writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
  const out = spawnSync(process.execPath, [path.join(import.meta.dirname, "coach-levels.mjs"), file], { encoding: "utf8" });
  fs.rmSync(dir, { recursive: true });
  return out;
};

test("prints levels per muscle and dimension, and the exam date", () => {
  const { stdout, status } = run(data());
  assert.equal(status, 0);
  assert.match(stdout, /^- Chest: (Beginner|Novice|Intermediate|Advanced|Elite) \(bench press\)$/m);
  assert.match(stdout, /^- Quads: \w+ \(squat\)$/m);
  for (const d of ["Cardio", "Grip", "Core", "Mobility", "Balance", "Lower-body strength"]) assert.match(stdout, new RegExp(`^- ${d}: [A-Z]`, "m"));
  assert.ok(stdout.includes(`Last fitness exam: ${ago(5).slice(0, 10)}`));
});

test("no number of any kind except the exam date, and nothing about age, table, ratio or distance", () => {
  for (const d of [data(), data({ profile: { birthYear: born, table: "w", compare: "peak", updated: 1 } })]) {
    const { stdout } = run(d);
    assert.ok(stdout);
    assert.doesNotMatch(stdout.replace(`Last fitness exam: ${ago(5).slice(0, 10)}`, ""), /\d/);
    assert.doesNotMatch(stdout, /[×%]|\b(lbs?|kg|wom[ae]n|m[ae]n|male|female|age|aged|born|year|peak|body weight|bw|ratio|vo2|away|next|more|to go)\b/i);
    for (const v of ["187", String(born)]) assert.ok(!stdout.includes(v));
  }
});

test("prints nothing without a profile, a body weight or a level", () => {
  const none = [data({ profile: undefined }), data({ bodyweight: [] }), data({ profile: { birthYear: born, compare: "age", updated: 1 } }), { ...data({ exams: [] }), workouts: [] }];
  for (const d of none) assert.deepEqual([run(d).stdout, run(d).status], ["", 0]);
});

test("a broken file fails without quoting its contents", () => {
  const { stdout, stderr, status } = run('{"weight": 187.4, oops');
  assert.equal(status, 1);
  assert.doesNotMatch(stdout + stderr, /187|oops/);
});
