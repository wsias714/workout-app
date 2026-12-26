import { test } from "node:test";
import assert from "node:assert/strict";
import type { Exam, ExamResult, Workout } from "../sync/types.ts";
import { DAY, closest, muscleStatuses, muscleTrend, testForExercise, weightNear, type Body } from "./levels.ts";
import { countFilled, fillFromLog, openExam, prefill, previousResult, readResult } from "./exam.ts";

/* Invented people and numbers throughout. */
const NOW = Date.parse("2026-06-30T12:00:00Z");
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();
const wk = (days: number, name: string, sets: [number, number][], gym = "main"): Workout =>
  ({ id: `${name}-${days}-${gym}`, name: "W", date: ago(days), gym, exercises: [{ name, sets: sets.map(([weight, reps]) => ({ weight, reps })) }] });
const body = (over: Partial<Body> = {}): Body => ({
  profile: { birthYear: 1996, table: "m", compare: "age", updated: 1 },
  bodyweight: [{ id: "bw_2026-06-01", date: "2026-06-01", weight: 200, unit: "lb", updated: 1 }],
  exams: [], unit: "lb", step: 5, now: NOW, ...over,
});
const res = (value: number | null, over: Partial<ExamResult> = {}): ExamResult => ({ value, date: ago(1), src: "exam", at: 1, ...over });
const exam = (id: string, days: number, results: Record<string, ExamResult>, over: Partial<Exam> = {}): Exam => ({ id, started: ago(days), results, updated: 1, ...over });

test("only barbell and bodyweight names set a level", () => {
  assert.equal(testForExercise("Overhead Press (Barbell)"), "press");
  assert.equal(testForExercise("Barbell Row"), "row");
  assert.equal(testForExercise("Pull-Up"), "pullups");
  for (const n of ["Deadlift (Smith Machine)", "Dumbbell Bench Press", "Seated Press - Plate", "Shoulder Press (Plate Loaded)", "Pull Up (Band)", "Seated Row (Home Cable)", "Hack Squat"])
    assert.equal(testForExercise(n), undefined, n);
});

test("bench sets the chest level from the best set of 1 to 10 reps; 12-rep sets don't count", () => {
  const s = muscleStatuses([wk(3, "Bench Press (Barbell)", [[190, 12], [180, 8]])], body());
  assert.equal(s.chest.mark!.weight, 180);
  assert.equal(s.chest.scored!.level, 2); // 228 / 200 = 1.14
  assert.deepEqual(s.chest.target!.sets, [{ weight: 200, reps: 8 }, { weight: 215, reps: 5 }]);
  assert.equal(s.chest.target!.longTerm, false);
  assert.equal(s.triceps.scored, undefined);
});

test("machines never produce a level", () => {
  const s = muscleStatuses([wk(3, "Leg Press", [[400, 8]]), wk(3, "Lat Pulldown (Home Cable)", [[120, 8]])], body());
  assert.ok(Object.values(s).every((x) => !x.scored));
});

test("no answers in About you: no levels, and nothing is assumed", () => {
  const w = [wk(3, "Bench Press (Barbell)", [[180, 8]]), wk(3, "Pull Up", [[0, 6]])];
  assert.equal(muscleStatuses(w, body({ profile: undefined })).chest.scored, undefined);
  assert.equal(muscleStatuses(w, body({ profile: { birthYear: 1996, compare: "age", updated: 1 } })).lats.scored, undefined);
  assert.equal(muscleStatuses(w, body({ profile: { table: "m", compare: "age", updated: 1 } })).lats.scored, undefined);
  const noWeight = muscleStatuses(w, body({ bodyweight: [] }));
  assert.equal(noWeight.chest.scored, undefined);
  assert.equal(noWeight.lats.scored!.level, 1); // reps need no body weight
});

test("peak-age setting raises the bar for an older lifter", () => {
  const w = [wk(3, "Bench Press (Barbell)", [[180, 8]])];
  const older = { birthYear: 1966, table: "m" as const, updated: 1 };
  assert.equal(muscleStatuses(w, body({ profile: { ...older, compare: "age" } })).chest.scored!.level, 4); // 1.14 vs 1.25 * 0.747 and 1.5 * 0.747
  assert.equal(muscleStatuses(w, body({ profile: { ...older, compare: "peak" } })).chest.scored!.level, 2);
});

test("a lift not done for 12 weeks keeps its old level, marked stale; however long ago that was", () => {
  assert.equal(muscleStatuses([wk(100, "Squat (Barbell)", [[250, 5]])], body()).quads.stale, true);
  const old = muscleStatuses([wk(700, "Squat (Barbell)", [[250, 5]])], body()).quads;
  assert.ok(old.scored);
  assert.equal(old.stale, true);
});

test("same lift in kg gives the same level", () => {
  const lb = muscleStatuses([wk(3, "Squat (Barbell)", [[300, 5]])], body());
  const kg = muscleStatuses([wk(3, "Squat (Barbell)", [[300 * 0.45359237, 5]])], body({ unit: "kg", step: 2.5 }));
  assert.equal(lb.quads.scored!.level, kg.quads.scored!.level);
  assert.ok(Math.abs(lb.quads.scored!.score - kg.quads.scored!.score) < 1e-9);
});

test("uses the body weight logged nearest the set, not the latest one", () => {
  const list = [{ id: "bw_2026-01-01", date: "2026-01-01", weight: 180, unit: "lb" as const, updated: 1 }, { id: "bw_2026-06-01", date: "2026-06-01", weight: 200, unit: "lb" as const, updated: 1 }];
  assert.equal(weightNear(list, Date.parse("2026-02-01"), "lb")!.weight, 180);
  assert.equal(weightNear(list, NOW, "lb")!.weight, 200);
  assert.equal(weightNear([], NOW, "lb"), null);
});

test("closest to a level up: one row per lift, nearest first, stale ones left out", () => {
  const s = muscleStatuses([wk(3, "Deadlift (Barbell)", [[300, 5]]), wk(3, "Bench Press (Barbell)", [[195, 8]]), wk(100, "Squat (Barbell)", [[250, 5]])], body());
  const rows = closest(s);
  assert.deepEqual(rows.map((r) => r.muscles), [["chest"], ["lowerback", "hams"]]);
});

test("trend compares 12 weeks with the 12 before, in one gym only", () => {
  const w = [wk(100, "Leg Press", [[200, 10]]), wk(5, "Leg Press", [[220, 10]]), wk(10, "Leg Press", [[210, 10]]), wk(100, "Leg Press", [[500, 10]], "hoa"), wk(4, "Leg Press", [[500, 10]], "hoa")];
  const t = muscleTrend(w, "quads", NOW)!;
  assert.equal(t.gym, "main");
  assert.ok(Math.abs(t.pct! - 10) < 1e-9);
  assert.equal(muscleTrend([w[1]], "quads", NOW)!.pct, null);
  assert.equal(muscleTrend([], "quads", NOW), null);
});

test("pre-fill: best barbell set of 3 to 8 reps in 28 days, and pull-ups; nothing older", () => {
  const p = prefill([
    wk(5, "Squat (Barbell)", [[230, 10], [225, 6]]), wk(40, "Bench Press (Barbell)", [[200, 5]]), wk(2, "Pull Up", [[0, 7]]),
    wk(2, "Shoulder Press (Machine)", [[100, 8]]),
  ], "lb", NOW);
  assert.deepEqual(Object.keys(p).sort(), ["pullups", "squat"]);
  assert.equal(p.squat!.value, 225);
  assert.equal(p.squat!.src, "log");
  assert.equal(p.squat!.workoutId, "Squat (Barbell)-5-main");
});

test("filling from the log never touches a test already answered or cleared", () => {
  const w = [wk(5, "Squat (Barbell)", [[225, 6]]), wk(5, "Bench Press (Barbell)", [[150, 6]])];
  const e = fillFromLog(exam("e1", 1, { squat: res(null) }), w, "lb", NOW);
  assert.equal(e.results.squat.value, null);
  assert.equal(e.results.bench.value, 150);
  assert.equal(countFilled(e), 1);
  assert.equal(fillFromLog(e, w, "lb", NOW), e);
});

test("an exam closes on Finish or after 14 days", () => {
  assert.equal(openExam([exam("e1", 3, {})], NOW)!.id, "e1");
  assert.equal(openExam([exam("e1", 15, {})], NOW), undefined);
  assert.equal(openExam([exam("e1", 3, {}, { finished: ago(1) })], NOW), undefined);
});

test("reading results: walk needs a heart rate, a hang is never a level, zero pull-ups is a real result", () => {
  const r = (x: ExamResult) => x as ExamResult & { value: number };
  assert.equal(readResult("walk", r(res(900)), body()).scored, null);
  assert.match(readResult("walk", r(res(900, { hr: 130 })), body()).detail, /VO2 max \d+/);
  assert.equal(readResult("grip", r(res(70, { variant: "hang", unit: "s" })), body()).scored, null);
  assert.equal(readResult("grip", r(res(110.2, { variant: "dyno", unit: "lb" })), body()).scored!.level, 3); // about 50 kg
  assert.equal(readResult("pullups", r(res(0)), body()).scored!.level, 0);
  assert.equal(readResult("bench", r(res(100, { reps: 5, unit: "kg" })), body()).text, "220.5 × 5");
});

test("the earlier exam is only compared when the test was done the same way", () => {
  const old = exam("e1", 90, { grip: res(40, { variant: "hang" }), plank: res(60) });
  const now = exam("e2", 1, { grip: res(50, { variant: "dyno" }), plank: res(80) });
  assert.equal(previousResult("grip", [old, now], now), null);
  assert.equal(previousResult("plank", [old, now], now)!.result.value, 60);
  assert.equal(previousResult("plank", [old], old), null);
});
