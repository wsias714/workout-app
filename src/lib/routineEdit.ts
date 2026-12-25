/* Routine edits. Every write stamps `updated` so sync keeps it. `setAt` marks an exercise whose sets, reps or
   weight were changed on purpose; the next workout then starts at them (lib/prefill.ts). Pure. */
import type { RoutineExercise } from "./prefill.ts";

export interface EditRoutine { id: string; name: string; gym?: string; exercises: RoutineExercise[]; updated?: number; [k: string]: unknown }
/** `was`: the numbers when the editor opened or the exercise was added. `key`: list key while editing. */
export type DraftExercise = RoutineExercise & { key: string; was: string };
export interface Draft { id: string; name: string; gym: string; isNew: boolean; exercises: DraftExercise[] }

const numbers = (e: RoutineExercise) => `${e.sets}|${e.reps}|${e.weight || 0}`;
export const draftExercise = (e: RoutineExercise, key: string): DraftExercise => ({ ...e, key, was: numbers(e) });

/** Rename, reorder and move leave `setAt` alone; only changed numbers get a new one. */
export function saveDraft<R extends EditRoutine>(routines: R[], d: Draft, now: number): R[] {
  const exercises = d.exercises.map(({ key: _key, was, ...e }) => (numbers(e) === was ? e : { ...e, setAt: now }));
  const patch = { name: d.name.trim(), gym: d.gym, exercises, updated: now };
  if (routines.some((r) => r.id === d.id)) return routines.map((r) => (r.id === d.id ? { ...r, ...patch } : r));
  return [...routines, { id: d.id, ...patch } as R];
}
