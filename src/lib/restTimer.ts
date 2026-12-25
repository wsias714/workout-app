/* `end` is the clock time rest is over (a locked phone pauses the app, so never count ticks).
   `by` is the doneAt of the set that started it. */
export interface Rest { end: number; total: number; by?: number }

export const startRest = (seconds: number, now: number): Rest => ({ end: now + seconds * 1000, total: seconds, by: now });
export const restLeft = (rest: Rest, now: number) => Math.max(0, Math.ceil((rest.end - now) / 1000));
export const extendRest = (rest: Rest): Rest => ({ ...rest, total: rest.total + 30, end: rest.end + 30000 });
