/* Which gym an exercise's own trend is shown for. The same machine or cable name is a different stack in another gym,
   so those are only ever compared within one gym. Free weights weigh the same everywhere. Pure. */

const FREE = /\((barbell|dumbbell|band|kb|kettlebell|bodyweight|stability ball)\)/i;
const MACHINE = /machine|cable|smith|\bplated?\b|pull ?down|push ?down|\bleg (press|curl|extension)|hack squat|pec deck|vertical row|high row|calf press|face pull|bench attachment/i;
export const isMachine = (name: string) => MACHINE.test(name) && !FREE.test(name);

interface WorkoutLike { date: string; gym?: string; exercises: { name: string; sets: { reps: number }[] }[] }
const gymOf = (w: { gym?: string }) => w.gym || "main";

export const atGym = <W extends { gym?: string }>(workouts: W[], gym: string | null): W[] => (gym === null ? workouts : workouts.filter((w) => gymOf(w) === gym));

/** Gyms this exercise was done at, the latest used first. */
export function gymsFor(workouts: WorkoutLike[], name: string): string[] {
  const last = new Map<string, number>();
  for (const w of workouts) {
    if (!w.exercises.some((e) => e.name === name && e.sets.some((s) => s.reps > 0))) continue;
    last.set(gymOf(w), Math.max(last.get(gymOf(w)) ?? 0, Date.parse(w.date)));
  }
  return [...last].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([g]) => g);
}

/** Chips to offer (null = all gyms; none when there is nothing to choose) and the one that starts selected. */
export function gymChoice(workouts: WorkoutLike[], name: string, activeGym: string): { options: (string | null)[]; start: string | null } {
  const gyms = gymsFor(workouts, name);
  const machine = isMachine(name);
  const options = gyms.length < 2 ? [] : machine ? gyms : [null, ...gyms];
  return { options, start: !machine || !gyms.length ? null : gyms.includes(activeGym) ? activeGym : gyms[0] };
}
