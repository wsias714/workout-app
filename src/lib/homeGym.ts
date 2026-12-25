/* The Home Gym program: one gym and its routines, added only when the person taps the card on Today. Pure.
   Routine ids are fixed, so two phones that both add it merge into one copy. Weights stay 0 ("not set"):
   a workout opens at last time's numbers (lib/prefill.ts), and this repo is public. */
import type { Meta, Routine } from "../sync/types.ts";
import type { RoutineExercise } from "./prefill.ts";

export const HOME_GYM = { id: "home", name: "Home Gym" };

type Line = [name: string, sets: number, reps: number];
// The first one needs only a bench and dumbbells, so it works before the rack arrives. The last two are for busy weeks.
const PROGRAM: [id: string, name: string, lines: Line[]][] = [
  ["home_bench-dumbbells", "Home Bench + Dumbbells", [
    ["Dumbbell Bench Press", 3, 10], ["Bent Over One Arm Row (Dumbbell)", 3, 10], ["Goblet Squat (Dumbbell)", 3, 12],
    ["Romanian Deadlift (Dumbbell)", 3, 10], ["Lateral Raise (Dumbbell)", 2, 12], ["Triceps Extension (Dumbbell)", 2, 10], ["Plank", 2, 45],
  ]],
  ["home_upper-1", "Home Upper 1", [
    ["Bench Press (Barbell)", 3, 6], ["Bent Over Row (Barbell)", 3, 8], ["Seated Overhead Press (Dumbbell)", 2, 10],
    ["Lat Pulldown (Home Cable)", 2, 12], ["Lateral Raise (Dumbbell)", 3, 12], ["Triceps Pushdown (Home Cable)", 3, 12], ["Push Up", 2, 12],
  ]],
  ["home_lower-1", "Home Lower 1", [
    ["Squat (Barbell)", 3, 6], ["Romanian Deadlift (Barbell)", 3, 8], ["Leg Extension (Bench Attachment)", 2, 12],
    ["Leg Curl (Bench Attachment)", 2, 12], ["Standing Calf Raise (Smith Machine)", 3, 12], ["Hanging Leg Raise", 3, 10],
  ]],
  ["home_upper-2", "Home Upper 2", [
    ["Overhead Press (Barbell)", 3, 6], ["Pull Up", 3, 6], ["Incline Bench Press (Dumbbell)", 3, 10], ["Seated Row (Home Cable)", 2, 12],
    ["Face Pull (Home Cable)", 3, 15], ["Triceps Extension (Dumbbell)", 2, 10], ["Bicep Curl (Dumbbell)", 2, 10],
  ]],
  ["home_lower-2", "Home Lower 2", [
    ["Deadlift (Barbell)", 3, 5], ["Bulgarian Split Squat (Dumbbell)", 3, 10], ["Leg Curl (Bench Attachment)", 3, 12],
    ["Standing Calf Raise (Smith Machine)", 3, 12], ["Crunch (Home Cable)", 3, 12],
  ]],
  ["home_full-a", "Home Full Body A", [
    ["Squat (Barbell)", 3, 6], ["Bench Press (Barbell)", 3, 6], ["Bent Over Row (Barbell)", 3, 8],
    ["Romanian Deadlift (Barbell)", 2, 8], ["Lateral Raise (Dumbbell)", 2, 12], ["Triceps Pushdown (Home Cable)", 2, 12],
  ]],
  ["home_full-b", "Home Full Body B", [
    ["Deadlift (Barbell)", 3, 5], ["Overhead Press (Barbell)", 3, 6], ["Pull Up", 3, 6],
    ["Incline Bench Press (Dumbbell)", 3, 10], ["Bulgarian Split Squat (Dumbbell)", 2, 10], ["Hanging Leg Raise", 2, 10],
  ]],
];

export const HOME_ROUTINES: { id: string; name: string; exercises: RoutineExercise[] }[] = PROGRAM.map(([id, name, lines]) => ({
  id, name, exercises: lines.map(([name, sets, reps]) => ({ name, sets, reps, weight: 0 })),
}));

/** How to run it, for the Today screen. Must match what lib/prefill.ts does. */
export const HOME_GUIDE: [title: string, text: string][] = [
  ["First time on a lift", "It opens at your numbers from another gym, so tap Lighter. A lift you have never logged opens at 0: pick a weight that feels easy. Plank reps are seconds."],
  ["Weeks 1 to 3", "Do only 2 sets of each exercise, with about 3 good reps left in each. Leave extra sets unchecked and they won't come back next time. Three workouts a week, four in week 3."],
  ["Week 4 on", "Workouts open with last time's number of sets. Tap + Add Set once on every exercise the Routines tab lists at 3 sets. Stop each set with 1 or 2 good reps left."],
  ["Going up", "Tap + Reps until every set reaches the top: 8 for barbell lifts, 12 for dumbbells, 15 for cables, raises and calves. Then tap + Weight on that exercise and lower the reps to 5, 8 or 12."],
  ["Light weeks and exam", "Tap Lighter in weeks 8 and 11, or after more than 10 days off. The workout after that opens at the lighter weights, so type your old ones back in. Week 12: take the exam in Coach."],
  ["Which workout", "Four days: Upper 1, Lower 1, Upper 2, Lower 2. Three days: do the next three in that order and carry on from there. Two days: Full Body A and B. No rack yet: Bench + Dumbbells."],
];

export const hasHomeGym = (meta: Pick<Meta, "gyms">) => meta.gyms.some((g) => g.id === HOME_GYM.id);

/** Adds the gym and any of its routines that are missing, and switches to it. Routines already there keep their edits. */
export function addHomeGym(meta: Meta, now: number): Meta {
  const have = new Set(meta.routines.map((r) => r.id));
  const fresh: Routine[] = HOME_ROUTINES.filter((r) => !have.has(r.id)).map((r) => ({
    id: r.id, gym: HOME_GYM.id, name: r.name,
    // an earlier delete, even one stamped by a phone whose clock runs ahead, must not win over this tap
    updated: Math.max(now, (meta.tomb?.routines[r.id] ?? 0) + 1),
    exercises: r.exercises.map((e) => ({ ...e })),
  }));
  return {
    ...meta,
    gyms: hasHomeGym(meta) ? meta.gyms : [...meta.gyms, { ...HOME_GYM }],
    activeGym: HOME_GYM.id,
    routines: [...meta.routines, ...fresh],
  };
}
