import test from "node:test";
import assert from "node:assert/strict";
import { finishExamInLog, saveResultInLog } from "./examWorkout.ts";
import { deleteExam } from "./bodyMeta.ts";
import { prefill } from "./exam.ts";
import { fixWorkout } from "./fixWorkout.ts";
import { allMarks, type Body } from "./levels.ts";
import { lastSession, lastWorkoutAt } from "./prefill.ts";
import { mergeData, withTomb } from "../sync/merge.ts";
import type { ExamResult, GymData, Workout } from "../sync/types.ts";

/* Invented numbers throughout. */
const NOW = Date.parse("2026-03-10T12:00:00Z");
const r = (value: number | null, over: Partial<ExamResult> = {}): ExamResult => ({ value, date: "2026-03-05T10:00:00.000Z", src: "exam", at: 1, ...over });
const lift = (weight: number, reps: number, over: Partial<ExamResult> = {}) => r(weight, { reps, unit: "lb", ...over });
const normal: Workout = { id: "n1", name: "Push", date: "2026-03-01T10:00:00.000Z", gym: "main", exercises: [{ name: "Overhead Press (Barbell)", sets: [{ weight: 70, reps: 8 }, { weight: 70, reps: 8 }] }] };
const data = (results: Record<string, ExamResult>): GymData => ({
  workouts: [normal], activity: [],
  meta: { gyms: [], activeGym: "main", routines: [], customExercises: [], settings: { unit: "lb" }, exams: [{ id: "ex_1", started: "2026-03-02T10:00:00.000Z", results, updated: 1 }] },
});
const base = () => data({
  press: lift(95, 5, { date: "2026-03-08T10:00:00.000Z" }), row: lift(115, 8), pullups: r(6), pushups: r(20),
  bench: lift(150, 6, { src: "log", workoutId: "n1" }), plank: r(90), squat: r(null),
});
const exams = (d: { workouts: Workout[] }) => d.workouts.filter((w) => w.id.startsWith("exam_"));
const done = finishExamInLog(base(), "ex_1", NOW);

test("finishing saves the lifts done in the exam, never the ones filled in from the log", () => {
  assert.deepEqual(done.workouts[0], {
    id: "exam_ex_1", name: "Fitness exam", date: "2026-03-08T10:00:00.000Z", gym: "main",
    exercises: [
      { name: "Bent Over Row (Barbell)", sets: [{ weight: 115, reps: 8 }] },
      { name: "Overhead Press (Barbell)", sets: [{ weight: 95, reps: 5 }] },
      { name: "Pull Up", sets: [{ weight: 0, reps: 6 }] },
      { name: "Push Up", sets: [{ weight: 0, reps: 20 }] },
    ],
  });
  assert.ok(done.meta.exams![0].finished);
  assert.deepEqual(done.workouts[1], normal);
});

test("nothing to save: no reps, knee push-ups, or everything from the log", () => {
  const d = finishExamInLog(data({ pullups: r(0), pushups: r(12, { variant: "knees" }), squat: lift(200, 5, { src: "log" }) }), "ex_1", NOW);
  assert.equal(exams(d).length, 0);
  assert.ok(d.meta.exams![0].finished);
});

test("kg results are saved in the app's unit", () => {
  assert.equal(exams(finishExamInLog(data({ press: r(50, { reps: 5, unit: "kg" }) }), "ex_1", NOW))[0].exercises[0].sets[0].weight, 110.2);
});

test("finishing again, or on two phones, leaves one workout", () => {
  assert.equal(finishExamInLog(done, "ex_1", NOW + 1), done);
  const other = finishExamInLog(base(), "ex_1", NOW + 5000);
  assert.equal(exams(mergeData(done, other)).length, 1);
});

test("a correction replaces the workout under a new id, with the same date, on every phone", () => {
  const fix = () => saveResultInLog(done, "ex_1", "press", lift(90, 5, { date: "2026-04-01T10:00:00.000Z" }), NOW + 9);
  const d = fix();
  assert.deepEqual(exams(d).map((w) => [w.id, w.date]), [["exam_ex_1~2", "2026-03-08T10:00:00.000Z"]]);
  assert.equal(d.meta.tomb!.workouts.exam_ex_1, NOW + 9);
  assert.equal(exams(d)[0].exercises[1].sets[0].weight, 90);
  assert.deepEqual(exams(mergeData(d, done)).map((w) => w.id), ["exam_ex_1~2"]); // a phone with the old copy
  assert.equal(exams(mergeData(d, fix())).length, 1);
  const again = saveResultInLog(d, "ex_1", "squat", lift(200, 5), NOW + 10);
  assert.deepEqual(exams(again).map((w) => [w.id, w.exercises.length]), [["exam_ex_1~3", 5]]);
  assert.equal(finishExamInLog(again, "ex_1", NOW + 11), again);
});

test("a correction that isn't a lift, or in an exam still open, leaves History alone", () => {
  assert.equal(saveResultInLog(done, "ex_1", "plank", r(100), NOW + 9).workouts, done.workouts);
  const open = base();
  assert.equal(saveResultInLog(open, "ex_1", "press", lift(90, 5), NOW).workouts, open.workouts);
});

test("a deleted workout is not brought back by a correction or a second finish", () => {
  const gone = { ...done, workouts: [normal], meta: withTomb(done.meta, "workouts", "exam_ex_1", NOW + 1) };
  const d = saveResultInLog(gone, "ex_1", "press", lift(90, 5), NOW + 9);
  assert.equal(exams(d).length, 0);
  assert.equal(d.meta.exams![0].results.press.value, 90);
  assert.equal(exams(finishExamInLog(gone, "ex_1", NOW + 9)).length, 0);
  // the tombstone expires after 180 days
  assert.equal(exams(saveResultInLog({ ...gone, meta: { ...gone.meta, tomb: undefined } }, "ex_1", "press", lift(90, 5), NOW + 9)).length, 0);
});

test("a workout fixed by hand is not overwritten", () => {
  const hand = fixWorkout(done, "exam_ex_1", [{ name: "Pull Up", sets: [{ weight: 0, reps: 5 }] }], NOW + 1)!;
  const d = saveResultInLog({ ...done, workouts: hand.workouts, meta: hand.meta }, "ex_1", "press", lift(90, 5), NOW + 9);
  assert.deepEqual(exams(d), exams(hand));
});

test("clearing the only lift removes the workout; a first lift added later creates it", () => {
  const one = finishExamInLog(data({ press: lift(95, 5) }), "ex_1", NOW);
  const cleared = saveResultInLog(one, "ex_1", "press", r(null), NOW + 1);
  assert.equal(exams(cleared).length, 0);
  assert.ok(cleared.meta.tomb!.workouts.exam_ex_1);
  const none = finishExamInLog(data({ plank: r(60) }), "ex_1", NOW);
  assert.deepEqual(exams(saveResultInLog(none, "ex_1", "press", lift(95, 5), NOW + 1)).map((w) => w.id), ["exam_ex_1"]);
});

test("exam sets are never 'last time', the workout to repeat, or another exam's prefill", () => {
  const fixed = saveResultInLog(done, "ex_1", "press", lift(90, 5), NOW + 9);
  for (const d of [done, fixed]) {
    assert.equal(lastSession(d.workouts, "Overhead Press (Barbell)", "main")!.sets[0].weight, 70);
    assert.equal(lastSession(d.workouts, "Pull Up", "main"), null);
    assert.equal(lastWorkoutAt(d.workouts, "main")!.id, "n1");
    assert.deepEqual(Object.keys(prefill(d.workouts, "lb", NOW)), ["press"]);
    assert.equal(prefill(d.workouts, "lb", NOW).press!.value, 70);
  }
});

test("levels count an exam lift once; deleting the exam keeps the workout, which then counts", () => {
  const marks = (d: GymData) => allMarks(d.workouts, { exams: d.meta.exams ?? [], bodyweight: [], unit: "lb", step: 5, now: NOW } as Body, "row");
  assert.deepEqual(marks(done).map((m) => m.src), ["exam"]);
  const d = { ...done, meta: deleteExam(done.meta, "ex_1", NOW + 1) };
  assert.equal(exams(d).length, 1);
  assert.deepEqual(marks(d).map((m) => m.src), ["log"]);
});
