/* What a set starts at. Rule: whatever was lifted last time, set by set. A routine's own numbers are used only
   when there is no history, or once after they were edited on purpose (`setAt`, see docs/sync.md). Pure. */

import { isExamWorkout } from "./examId.ts";

export interface PlanSet { weight: number; reps: number }
export interface Plan { base: PlanSet[]; from: "last" | "routine" | "none"; date?: string; gym?: string }
export interface RoutineExercise { name: string; sets?: number; reps?: number; weight?: number; setAt?: number }
interface WorkoutLike { id?: string; name: string; date: string; gym?: string; exercises: { name: string; n?: number; sets: PlanSet[] }[] }
interface RoutineLike { name: string; gym?: string; exercises: unknown[] }

/** same = last time, weight = one increment more, reps = one rep more, lighter = about 10% off. */
export type Mode = "same" | "weight" | "reps" | "lighter";

const gymOf = (x: { gym?: string }) => x.gym || "main";
const round2 = (n: number) => +n.toFixed(2);

/** The latest logged session of an exercise: at this gym if there is one, otherwise anywhere. Exam sets don't count. */
export function lastSession(workouts: WorkoutLike[], name: string, gym: string): { sets: PlanSet[]; date: string; gym: string } | null {
  let best: { sets: PlanSet[]; date: string; gym: string } | null = null;
  for (const w of workouts) {
    if (isExamWorkout(w)) continue;
    const ex = w.exercises.find((e) => e.name === name && e.sets.some((s) => s.reps > 0));
    if (!ex) continue;
    const here = gymOf(w) === gym;
    const bestHere = best?.gym === gym;
    if (best && (here !== bestHere ? bestHere : Date.parse(w.date) <= Date.parse(best.date))) continue;
    const sets = ex.sets.filter((s) => s.reps > 0).map((s) => ({ weight: s.weight || 0, reps: s.reps }));
    // a rolled-up workout keeps only its best set, plus how many there were
    while (sets.length < (ex.n ?? 0)) sets.push({ ...sets[0] });
    best = { sets, date: w.date, gym: gymOf(w) };
  }
  return best;
}

export function planFor(workouts: WorkoutLike[], re: RoutineExercise, gym: string, defaultReps: number): Plan {
  const last = lastSession(workouts, re.name, gym);
  if (last && !((re.setAt ?? 0) > Date.parse(last.date))) return { base: last.sets, from: "last", date: last.date, gym: last.gym };
  const n = re.sets || last?.sets.length || 3;
  const base = Array.from({ length: n }, (_, i) => ({
    // weight 0 in a routine means "not set", so keep last time's
    weight: re.weight || last?.sets[Math.min(i, last.sets.length - 1)].weight || 0,
    reps: re.reps || defaultReps,
  }));
  return { base, from: re.reps || re.weight ? "routine" : "none" };
}

/** The newest workout done at this gym, exams aside; never another gym's, or repeating it would log it in the wrong place. */
export const lastWorkoutAt = <W extends { id?: string; gym?: string }>(newestFirst: W[], gym: string): W | null => newestFirst.find((w) => gymOf(w) === gym && !isExamWorkout(w)) ?? null;

/** Repeat last: the workout's exercises, carrying numbers edited since in the routine it came from (same name and gym). */
export function repeatExercises(w: WorkoutLike, routines: RoutineLike[]): RoutineExercise[] {
  const source = routines.find((r) => r.name === w.name && gymOf(r) === gymOf(w));
  const edited = ((source?.exercises ?? []) as RoutineExercise[]).filter((e) => e?.setAt);
  return w.exercises.map((e) => edited.find((x) => x.name === e.name) ?? { name: e.name, sets: e.sets.length });
}

/** `unloaded`: also add weight to sets at 0. Off for a whole workout, so "more weight" doesn't put 5 lb on a plank. */
export function adjust(base: PlanSet[], mode: Mode, inc: number, unloaded = false): PlanSet[] {
  return base.map(({ weight, reps }) => {
    if (mode === "reps") return { weight, reps: reps + 1 };
    if (mode === "weight") return { weight: weight || unloaded ? round2(weight + inc) : 0, reps };
    if (mode === "lighter") {
      const w = round2(Math.min(weight - inc, Math.round((weight * 0.9) / inc) * inc));
      return { weight: w > 0 ? w : weight, reps };
    }
    return { weight, reps };
  });
}

/** Re-fill the unchecked sets. Checked sets and the number of sets stay as they are. */
export function refill<S extends PlanSet & { done?: boolean }>(sets: S[], base: PlanSet[], mode: Mode, inc: number, unloaded = false): S[] {
  const to = adjust(base, mode, inc, unloaded);
  return sets.map((s, i) => (s.done || !to.length ? s : { ...s, ...to[Math.min(i, to.length - 1)] }));
}

/** Which choice the unchecked sets match right now, or null once they were changed by hand (or all are checked). */
export function currentMode(
  exercises: { sets: (PlanSet & { done?: boolean })[]; base: PlanSet[] }[], modes: Mode[], inc: number, unloaded = false,
): Mode | null {
  if (!exercises.some((e) => e.sets.some((s) => !s.done))) return null;
  return modes.find((m) => exercises.every((e) => {
    const to = refill(e.sets, e.base, m, inc, unloaded);
    return e.sets.every((s, i) => s.weight === to[i].weight && s.reps === to[i].reps);
  })) ?? null;
}

/** Change one set's weight; later unchecked sets follow only if they had the same weight (`was`: weights before the edit). */
export function setWeight<S extends PlanSet & { done?: boolean }>(sets: S[], si: number, weight: number, was: number[]): S[] {
  return sets.map((s, i) => (i === si || (i > si && !s.done && was[i] === was[si]) ? { ...s, weight } : s));
}

/** The set a routine should remember: the heaviest, with the most reps done at that weight. */
export function heaviestSet(sets: PlanSet[]): PlanSet {
  return sets.reduce((a, s) => (s.weight > a.weight || (s.weight === a.weight && s.reps > a.reps) ? s : a), { weight: 0, reps: 0 });
}
