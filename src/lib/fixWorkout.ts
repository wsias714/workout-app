/* Fix a saved workout. Sync never edits a workout in place (docs/sync.md), so a fix is a delete of the old id
   plus a new workout with the same date, name and gym. Pure. */
import { withTomb } from "../sync/merge.ts";
import type { GymExercise, Meta, Workout } from "../sync/types.ts";

/** "abc" -> "abc~2" -> "abc~3". Derived from the old id, so two phones fixing the same workout can't leave two copies. */
export function nextFixId(id: string): string {
  const m = id.match(/^(.*)~(\d+)$/);
  return m ? `${m[1]}~${+m[2] + 1}` : `${id}~2`;
}

export const newestWorkout = <W extends { date: string }>(ws: W[]): W | null =>
  ws.reduce<W | null>((a, w) => (a && Date.parse(a.date) >= Date.parse(w.date) ? a : w), null);

/** Sets with no reps and exercises with no sets are not kept. */
export const keptExercises = (xs: GymExercise[]): GymExercise[] =>
  xs.map((e) => ({ ...e, sets: e.sets.filter((s) => s.reps > 0) })).filter((e) => e.sets.length);

/** Null when the workout is gone (deleted or fixed on another device) or nothing would be left. */
export function fixWorkout(
  d: { workouts: Workout[]; meta: Meta }, id: string, exercises: GymExercise[], now: number,
): { workouts: Workout[]; meta: Meta; id: string } | null {
  const kept = keptExercises(exercises);
  if (!kept.length || !d.workouts.some((w) => w.id === id)) return null;
  const newId = nextFixId(id);
  return {
    id: newId,
    workouts: d.workouts.map((w) => (w.id === id ? { ...w, id: newId, exercises: kept } : w)),
    meta: withTomb(d.meta, "workouts", id, now),
  };
}
