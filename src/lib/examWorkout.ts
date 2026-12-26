/* Finishing an exam saves the lifts done in it as one workout, so they show in History, Progress and PRs. Pure.
   Workouts are never edited in place (docs/sync.md): a correction is a tombstone plus a new id, and one that was
   deleted or changed by hand in History is left alone. */
import { withTomb } from "../sync/merge.ts";
import type { Exam, ExamResult, GymExercise, Meta, Workout } from "../sync/types.ts";
import { finishExam, saveResult } from "./bodyMeta.ts";
import { EXAM_TESTS, filled } from "./exam.ts";
import { examOf, examWorkoutId } from "./examId.ts";
import { fixWorkout } from "./fixWorkout.ts";
import { LOG_AS, type TestId } from "./levels.ts";
import { convert } from "./standards.ts";

type Lib = { workouts: Workout[]; meta: Meta };
const unitOf = (meta: Meta) => (meta.settings.unit === "kg" ? "kg" : "lb");

/** Tests done in the exam that count as a lift: never one filled in from the log, which History already has. */
function liftsDone(exam: Exam) {
  return EXAM_TESTS.flatMap((t) => {
    const r = exam.results[t.id];
    const name = t.id === "pushups" ? (r?.variant === "knees" ? undefined : "Push Up") : LOG_AS[t.id as TestId];
    return name && filled(r) && r.src === "exam" && (t.kind !== "lift" || (r.reps ?? 0) > 0) && r.value > 0 ? [{ name, r, lift: t.kind === "lift" }] : [];
  });
}
export const examExercises = (exam: Exam, unit: "lb" | "kg"): GymExercise[] =>
  liftsDone(exam).map(({ name, r, lift }) => ({
    name,
    sets: [lift ? { weight: +convert(r.value, r.unit === "kg" ? "kg" : "lb", unit).toFixed(1), reps: r.reps! } : { weight: 0, reps: r.value }],
  }));

const key = (xs: GymExercise[]) => JSON.stringify(xs.map((e) => [e.name, e.sets.map((s) => [s.weight, s.reps])]));

/** Add the workout if this exam never had one. A tombstone for any version means it did. */
function addWorkout<L extends Lib>(d: L, exam: Exam): L {
  const lifts = liftsDone(exam);
  const had = [...d.workouts.map((w) => w.id), ...Object.keys(d.meta.tomb?.workouts ?? {})].some((id) => examOf(id) === exam.id);
  if (!lifts.length || had) return d;
  const w: Workout = {
    id: examWorkoutId(exam.id), name: "Fitness exam", gym: d.meta.activeGym || "main",
    // from the results, not the clock, so two phones finishing the same exam agree
    date: new Date(Math.max(...lifts.map(({ r }) => Date.parse(r.date)))).toISOString(),
    exercises: examExercises(exam, unitOf(d.meta)),
  };
  return { ...d, workouts: [w, ...d.workouts].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)) };
}

export function finishExamInLog<L extends Lib>(d: L, examId: string, now: number): L {
  const exam = d.meta.exams?.find((e) => e.id === examId);
  if (!exam) return d;
  return addWorkout(exam.finished ? d : { ...d, meta: finishExam(d.meta, examId, now) }, exam);
}

/** Save one result. In a finished exam, its workout follows as long as it still holds exactly what the exam put there. */
export function saveResultInLog<L extends Lib>(d: L, examId: string, test: string, result: Omit<ExamResult, "at">, now: number): L {
  const find = (m: Meta) => m.exams?.find((e) => e.id === examId);
  const old = find(d.meta);
  if (!old) return d;
  const next = { ...d, meta: saveResult(d.meta, examId, test, result, now) };
  if (!old.finished) return next;

  const before = examExercises(old, unitOf(d.meta));
  const after = examExercises(find(next.meta)!, unitOf(d.meta));
  if (key(before) === key(after)) return next;
  if (!before.length) return addWorkout(next, find(next.meta)!);
  const w = d.workouts.find((x) => examOf(x.id) === examId);
  if (!w || w.compact || key(w.exercises) !== key(before)) return next;
  if (after.length) return { ...next, ...fixed(next, w.id, after, now) };
  return { ...next, workouts: next.workouts.filter((x) => x !== w), meta: withTomb(next.meta, "workouts", w.id, now) };
}
function fixed(d: Lib, id: string, exercises: GymExercise[], now: number): Lib {
  const { workouts, meta } = fixWorkout(d, id, exercises, now)!;
  return { workouts, meta };
}
