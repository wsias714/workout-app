import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AGE_FACTOR, GRIP_KG, LIFT_RATIOS, PLANK, PUSHUPS_CSEP, REPS, VO2, ageFactor, convert, marksFor, oneLegStatus, place, scoredMax,
  sitRiseStatus, walkVo2, weightFor, type LiftId, type Table,
} from "./standards.ts";

const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const rising = (xs: number[], what: string, strict = true) =>
  xs.slice(1).forEach((x, i) => assert.ok(strict ? x > xs[i] : x > xs[i] || (x === 0 && xs[i] === 0), `${what}: ${xs}`));

test("every table rises from level to level", () => {
  for (const t of ["m", "w"] as Table[]) {
    for (const [id, r] of Object.entries(LIFT_RATIOS)) rising(r[t], `${id} ${t}`);
    for (const [name, tbl] of Object.entries({ PUSHUPS_CSEP, GRIP_KG, VO2 })) for (const [age, m] of tbl[t]) rising(m, `${name} ${t} ${age}`);
    for (const [id, r] of Object.entries(REPS)) for (const [age, m] of r[t] ?? []) rising(m, `${id} ${t} ${age}`, false);
    rising(PLANK[t], `plank ${t}`);
  }
});

test("rep marks never get harder with age", () => {
  for (const r of Object.values(REPS)) for (const rows of Object.values(r))
    rows.slice(1).forEach(([, m], i) => m.forEach((x, l) => assert.ok(x <= rows[i][1][l])));
});

test("age factor: flat from 25 to 40, straight line between ages, held at the ends", () => {
  assert.equal(ageFactor(32), 1);
  near(ageFactor(42.5), 0.974);
  near(ageFactor(62.5), 0.711);
  assert.equal(ageFactor(12), 0.98);
  assert.equal(ageFactor(99), AGE_FACTOR.at(-1)![1]);
});

test("a level starts exactly at its mark", () => {
  const marks = marksFor("bench", "m", 30);
  assert.equal(place(1.25, marks).level, 3);
  assert.equal(place(1.2499, marks).level, 2);
  near(place(1.125, marks).pos, 1.5);
  assert.deepEqual(place(0.4, marks), { level: 0, pos: 0, next: 0.5 });
  assert.deepEqual(place(2.6, marks), { level: 5, pos: 5, next: null });
});

test("rep tables where levels share zero: none is not a level, one rep meets every zero mark", () => {
  const at60 = marksFor("pullups", "m", 60);
  assert.deepEqual(at60, [0, 0, 3, 9, 15]);
  assert.equal(place(0, at60).level, 0);
  assert.equal(place(0, at60).next, 3);
  assert.equal(place(1, at60).level, 2);
  assert.equal(place(3, at60).level, 3);
});

test("plank stops at Advanced: its source has no higher mark", () => {
  const p = place(400, marksFor("plank", "m", 50));
  assert.equal(p.level, 4);
  assert.equal(p.next, null);
});

test("push-ups: men and knees use CSEP by decade, women on toes use the other table", () => {
  assert.deepEqual(marksFor("pushups", "m", 49), [0, 10, 13, 17, 25]);
  assert.deepEqual(marksFor("pushups_knees", "w", 50), [0, 2, 7, 11, 21]);
  assert.deepEqual(marksFor("pushups", "w", 50), [0, 3, 12, 24, 38]);
  assert.deepEqual(marksFor("pushups", "m", 75), [0, 5, 8, 11, 18]);
});

test("VO2 P20 and P80 sit on the straight line between published percentiles", () => {
  const [, p20, p50, p80] = marksFor("vo2", "m", 45);
  near(p20, 24.2 + (31.9 - 24.2) * 0.75);
  assert.equal(p50, 37.8);
  near(p80, 45 + (55.6 - 45) * 0.25);
});

test("only sets of 1 to 10 reps with weight are scored", () => {
  near(scoredMax(150, 8), 190);
  assert.equal(scoredMax(150, 12), 0);
  assert.equal(scoredMax(0, 5), 0);
  assert.equal(scoredMax(150, 0), 0);
});

test("the target set rounds up to a plate step and does reach the mark", () => {
  assert.equal(weightFor(212.5, 8, 5), 170);
  assert.equal(weightFor(212.5, 5, 5), 185);
  assert.equal(weightFor(190, 8, 5), 150); // already on a step: no extra plate
  for (const id of Object.keys(LIFT_RATIOS) as LiftId[]) {
    const max = marksFor(id, "m", 47)[2] * 173;
    for (const reps of [5, 8]) assert.ok(scoredMax(weightFor(max, reps, 2.5), reps) >= max - 1e-3);
  }
});

test("kg and lb give the same ratio", () => near(scoredMax(convert(100, "kg", "lb"), 5) / convert(80, "kg", "lb"), scoredMax(100, 5) / 80));

test("1-mile walk formula", () => {
  // 132.853 - 0.0769*180 - 0.3877*50 + 6.315 - 3.2649*15 - 0.1565*130
  near(walkVo2({ lb: 180, age: 50, table: "m", minutes: 15, hr: 130 }), 36.6225, 1e-3);
  near(walkVo2({ lb: 180, age: 50, table: "w", minutes: 15, hr: 130 }), 30.3075, 1e-3);
});

test("balance and mobility bands", () => {
  assert.equal(oneLegStatus(45, 45), "On target");
  assert.equal(oneLegStatus(30, 45), "Building");
  assert.equal(oneLegStatus(9, 45), "Below 10 s");
  assert.equal(sitRiseStatus(8), "On target");
  assert.equal(sitRiseStatus(7.5), "Building");
  assert.equal(sitRiseStatus(5.5), "Work on it");
});
