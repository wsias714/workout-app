/* Pure helpers for the workout in progress (device-local, never synced). */

export interface SessionSet {
  weight: number;
  reps: number;
  done?: boolean;
  /** When the set was checked. Ties a rest timer to the set that started it; never saved to history. */
  doneAt?: number;
}
export interface SessionExercise { id: string; name: string; sets: SessionSet[] }
export interface Session { exercises: SessionExercise[]; [k: string]: unknown }

const saveable = (s: SessionSet) => !!s.done && s.reps > 0;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What Finish saves: checked sets with reps, without session-only fields. */
export function completedExercises(s: Session) {
  return s.exercises
    .map((e) => ({ name: e.name, sets: e.sets.filter(saveable).map(({ doneAt: _doneAt, ...set }) => set) }))
    .filter((e) => e.sets.length);
}

export function setCounts(s: Session | null) {
  const sets = s ? s.exercises.flatMap((e) => e.sets) : [];
  const done = sets.filter((x) => x.done).length;
  return { total: sets.length, done, unchecked: sets.length - done, noReps: done - sets.filter(saveable).length };
}

/** One sentence per kind of set that Finish leaves out; "" when everything is saved. */
export function unsavedNote(s: Session): string {
  const { unchecked, noReps } = setCounts(s);
  return [
    unchecked && `${plural(unchecked, "unchecked set", "unchecked sets")} won't be saved.`,
    noReps && `${plural(noReps, "checked set", "checked sets")} with no reps won't be saved.`,
  ].filter(Boolean).join(" ");
}

function insertAt<T>(xs: T[], i: number, x: T): T[] {
  const at = Math.min(i, xs.length);
  return [...xs.slice(0, at), x, ...xs.slice(at)];
}

/* Undo puts the removed item back into the session as it is now, so sets checked since the delete are kept. */
export const restoreExercise = (s: Session, ei: number, ex: SessionExercise): Session =>
  ({ ...s, exercises: insertAt(s.exercises, ei, ex) });
export const restoreSet = (s: Session, exId: string, si: number, set: SessionSet): Session =>
  ({ ...s, exercises: s.exercises.map((e) => (e.id === exId ? { ...e, sets: insertAt(e.sets, si, set) } : e)) });

/** `name`, or "name 2", "name 3"... when it is taken. */
export function uniqueName(name: string, taken: string[]): string {
  if (!taken.includes(name)) return name;
  let n = 2;
  while (taken.includes(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}
