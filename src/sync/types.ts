/* Shapes that sync reads and writes. The app itself is plain JS; these mirror what
   App.jsx keeps in `gym:workouts`, `gym:meta` and `gym:activity`. */

export interface GymSet {
  weight: number;
  reps: number;
  done?: boolean;
}
export interface GymExercise {
  name: string;
  sets: GymSet[];
  /** Set count before roll-up (compact workouts keep only the best set). */
  n?: number;
}
export interface Workout {
  id: string;
  name: string;
  date: string; // ISO
  gym?: string;
  exercises: GymExercise[];
  /** True once rolled up to each exercise's best set; the full sets live in archive/<year>.json. */
  compact?: boolean;
}
export interface Routine {
  id: string;
  gym?: string;
  name: string;
  exercises: unknown[];
  coach?: boolean;
  /** ms epoch of the last edit; later wins on merge. Missing means "old", treated as 0. */
  updated?: number;
}
export interface Activity {
  id: string;
  date: string;
  type: string;
  duration?: number;
  calories?: number;
  /** Monthly roll-up entries: how many sessions they stand for. */
  count?: number;
}
/** Who the strength levels compare with. Nothing here has a default except `compare`: it is all asked in the app. */
export interface Profile {
  birthYear?: number;
  table?: "m" | "w";
  compare: "age" | "peak";
  /** Exercise name -> muscle, for names the built-in table can't place. */
  sorted?: Record<string, string>;
  updated: number;
}
/** One entry a day; a second one the same day replaces the first. */
export interface BodyWeight {
  id: string; // bw_YYYY-MM-DD
  date: string; // YYYY-MM-DD, local
  weight: number;
  unit: "lb" | "kg";
  updated: number;
}
/** Raw numbers only; levels are always computed from src/lib/standards.ts. */
export interface ExamResult {
  /** null means cleared by the person: it wins over an older value and is not filled from the log again. */
  value: number | null;
  reps?: number;
  unit?: string;
  /** Heart rate at the end of the walk. */
  hr?: number;
  /** How the test was done (walk1mi, dyno, hang, knees...). Different variants are never compared. */
  variant?: string;
  date: string; // ISO
  src: "exam" | "log";
  workoutId?: string;
  /** ms epoch of this entry; later wins, per test. */
  at: number;
}
export interface Exam {
  id: string;
  started: string; // ISO
  finished?: string;
  bw?: number;
  bwUnit?: "lb" | "kg";
  results: Record<string, ExamResult>;
  updated: number;
}
export type TombKind = "workouts" | "routines" | "bodyweight" | "exams";
/** `bodyweight` and `exams` are only present once something was deleted, so an older app version sees no change until then. */
export type Tomb = Record<"workouts" | "routines", Record<string, number>> & Partial<Record<TombKind, Record<string, number>>>;

export interface Meta {
  gyms: { id: string; name: string }[];
  /** Per device. Never taken from the other side on merge. */
  activeGym: string;
  routines: Routine[];
  customExercises: { name: string; group?: string; type?: string }[];
  settings: Record<string, unknown>;
  /** ms epoch of the last settings edit; the whole settings object, later wins. */
  settingsAt?: number;
  /** Deletes, as id -> ms epoch. Expire after TOMBSTONE_DAYS. */
  tomb?: Tomb;
  /* Body levels and exam. Missing in older files: read them with a fallback, and leave them out while empty. */
  profile?: Profile;
  bodyweight?: BodyWeight[];
  exams?: Exam[];
}
export interface GymData {
  workouts: Workout[];
  meta: Meta;
  activity: Activity[];
}
