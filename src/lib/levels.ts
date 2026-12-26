/* Turns the log, the exams and the "About you" answers into one status per muscle: a level (only from a free-weight,
   bodyweight or standard test with a published table) or the person's own trend. The two are never mixed. */
import type { BodyWeight, Exam, ExamResult, Profile, Workout } from "../sync/types.ts";
import { examOf } from "./examId.ts";
import { MUSCLES, muscleWork, type Muscle, type WorkOptions } from "./muscles.ts";
import {
  LEVEL_NAMES, PEAK_AGE, convert, marksFor, place, roundUpTo, scoredMax, walkVo2, weightFor,
  type LiftId, type Placed, type ScaleId, type Unit,
} from "./standards.ts";

export const DAY = 86_400_000;
export const FRESH_DAYS = 84; // a level counts sets this recent
export const UNTESTED_DAYS = 180; // past this the old level is dropped
const BW_NEAR_DAYS = 60;

export interface Body {
  profile?: Profile;
  bodyweight: BodyWeight[];
  exams: Exam[];
  unit: Unit;
  /** Plate step for suggested weights. */
  step: number;
  now: number;
}

const ms = (iso: string) => new Date(iso.length === 10 ? iso + "T12:00:00" : iso).getTime();

/* ---- who we compare with ---- */

export const ageOn = (profile: Profile | undefined, at: number) =>
  profile?.birthYear ? new Date(at).getFullYear() - profile.birthYear : null;
/** Age for the tables: the real one, or the peak-age setting. Null until there is enough to pick a row. */
export const tableAge = (profile: Profile | undefined, at: number) => (profile?.compare === "peak" ? PEAK_AGE : ageOn(profile, at));

export interface NearestWeight { weight: number; daysOff: number }
/** Body weight logged nearest a date, in `unit`. An old one is still used, but the screen says so. */
export function weightNear(list: BodyWeight[], at: number, unit: Unit): NearestWeight | null {
  let best: NearestWeight | null = null;
  for (const b of list) {
    const daysOff = Math.round(Math.abs(ms(b.date) - at) / DAY);
    if (!best || daysOff < best.daysOff) best = { weight: convert(b.weight, b.unit, unit), daysOff };
  }
  return best;
}
export const isWeightOld = (w: NearestWeight) => w.daysOff > BW_NEAR_DAYS;

/* ---- test lifts, by the names people log them under ---- */

export type TestId = LiftId | "pullups" | "dips" | "grip" | "plank";
export interface TestInfo { label: string; kind: "lift" | "reps" | "grip" | "seconds"; names?: string[] }

/* Barbell names only. A machine, cable, Smith or dumbbell version never sets a level. */
export const TESTS: Record<TestId, TestInfo> = {
  bench: { label: "Bench press", kind: "lift", names: ["bench press (barbell)", "barbell bench press", "bench press", "flat barbell bench press"] },
  squat: { label: "Squat", kind: "lift", names: ["squat (barbell)", "barbell squat", "squat", "back squat", "barbell back squat", "back squat (barbell)"] },
  deadlift: { label: "Deadlift", kind: "lift", names: ["deadlift (barbell)", "barbell deadlift", "deadlift"] },
  press: {
    label: "Overhead press", kind: "lift",
    names: ["overhead press (barbell)", "overhead press", "barbell overhead press", "standing overhead press (barbell)", "standing barbell press", "standing barbell overhead press", "strict press (barbell)", "military press (barbell)", "standing military press (barbell)"],
  },
  row: { label: "Barbell row", kind: "lift", names: ["bent over row (barbell)", "barbell row", "bent over row", "bent over barbell row", "barbell bent over row"] },
  hipthrust: { label: "Hip thrust", kind: "lift", names: ["hip thrust (barbell)", "barbell hip thrust"] },
  curl: { label: "Barbell curl", kind: "lift", names: ["bicep curl (barbell)", "barbell curl", "barbell bicep curl", "biceps curl (barbell)"] },
  rdl: { label: "Romanian deadlift", kind: "lift", names: ["romanian deadlift (barbell)", "romanian deadlift", "barbell romanian deadlift"] },
  pullups: { label: "Pull-ups", kind: "reps", names: ["pull up", "pull ups", "pull up (bodyweight)", "bodyweight pull up"] },
  dips: { label: "Dips", kind: "reps", names: ["chest dip", "dip", "dips", "triceps dip", "parallel bar dip", "dip (bodyweight)", "bodyweight dip"] },
  grip: { label: "Grip", kind: "grip" },
  plank: { label: "Plank", kind: "seconds" },
};
const nameKey = (n: string) => n.toLowerCase().replace(/-/g, " ").replace(/\s+/g, " ").trim();
const NAME_TO_TEST = new Map(Object.entries(TESTS).flatMap(([id, t]) => (t.names ?? []).map((n) => [n, id as TestId] as const)));
export const testForExercise = (name: string): TestId | undefined => NAME_TO_TEST.get(nameKey(name));

/** First one with a usable result sets the level. Muscles with no entry are always trend only. */
export const LEVEL_TESTS: Partial<Record<Muscle, TestId[]>> = {
  chest: ["bench"], frontdelt: ["press"], upperback: ["row"], lats: ["pullups"], lowerback: ["deadlift"], hams: ["deadlift", "rdl"],
  quads: ["squat"], glutes: ["hipthrust"], biceps: ["curl"], triceps: ["dips"], forearms: ["grip"], abs: ["plank"],
};

/* ---- marks from the log and the exams ---- */

export interface Mark {
  /** Estimated 1RM in the app's unit, reps, kg (grip) or seconds. */
  value: number;
  weight?: number;
  reps?: number;
  date: string;
  src: "log" | "exam";
  workoutId?: string;
}

/** Every scored set of a test in the log. `reps` narrows lifts to a rep range. */
export function logMarks(workouts: Workout[], id: TestId, reps: [number, number] = [1, 10]): Mark[] {
  const kind = TESTS[id].kind;
  const out: Mark[] = [];
  for (const w of workouts) {
    for (const e of w.exercises) {
      if (testForExercise(e.name) !== id) continue;
      for (const s of e.sets) {
        if (kind === "lift") {
          const value = s.reps >= reps[0] && s.reps <= reps[1] ? scoredMax(s.weight, s.reps) : 0;
          if (value) out.push({ value, weight: s.weight, reps: s.reps, date: w.date, src: "log", workoutId: w.id });
        } else if (s.reps > 0) out.push({ value: s.reps, reps: s.reps, date: w.date, src: "log", workoutId: w.id });
      }
    }
  }
  return out;
}

export const gripKg = (r: ExamResult) => convert(r.value ?? 0, r.unit === "lb" ? "lb" : "kg", "kg");

function examMarks(exams: Exam[], id: TestId, unit: Unit): Mark[] {
  const out: Mark[] = [];
  for (const ex of exams) {
    const r = ex.results[id];
    if (!r || r.value === null || (id === "grip" && r.variant === "hang")) continue;
    const base = { date: r.date, src: r.src, workoutId: r.workoutId };
    if (TESTS[id].kind === "lift") {
      const weight = convert(r.value, r.unit === "kg" ? "kg" : "lb", unit);
      const value = scoredMax(weight, r.reps ?? 0);
      if (value) out.push({ ...base, value, weight, reps: r.reps });
    } else out.push({ ...base, value: id === "grip" ? gripKg(r) : r.value, reps: TESTS[id].kind === "reps" ? r.value : undefined });
  }
  return out;
}
/** An exam still on file speaks for itself, so its workout copy is skipped. Delete the exam and the workout counts. */
export function allMarks(workouts: Workout[], body: Body, id: TestId): Mark[] {
  const exams = new Set(body.exams.map((e) => e.id));
  return [...logMarks(workouts.filter((w) => !exams.has(examOf(w.id) ?? "")), id), ...examMarks(body.exams, id, body.unit)];
}

/** Best mark in the 12 weeks up to now or, when there is none, in the 12 weeks up to the last time it was done. */
export function currentMark(marks: Mark[], now: number): { mark: Mark; stale: boolean } | null {
  const past = marks.filter((m) => ms(m.date) <= now + DAY);
  if (!past.length) return null;
  const last = Math.max(...past.map((m) => ms(m.date)));
  if (now - last > UNTESTED_DAYS * DAY) return null;
  const stale = now - last > FRESH_DAYS * DAY;
  const from = (stale ? last : now) - FRESH_DAYS * DAY;
  const mark = past.filter((m) => ms(m.date) >= from).reduce((a, b) => (b.value > a.value ? b : a));
  return { mark, stale };
}

/* ---- scoring ---- */

export interface Scored extends Placed {
  /** What the marks are in: body-weight ratio, reps, kg, seconds, or VO2 max. */
  score: number;
  marks: number[];
  weight?: NearestWeight;
}

const ABSOLUTE = new Set<ScaleId>(["pullups", "dips", "pushups", "pushups_knees", "grip", "plank", "vo2"]);

/** Score one value against its table. Null until "About you" has what the table needs. */
export function scoreValue(scale: ScaleId, value: number, date: string, body: Body, examWeight?: number): Scored | null {
  const at = ms(date);
  const table = body.profile?.table;
  const age = tableAge(body.profile, at);
  if (!table || age === null) return null;
  const marks = marksFor(scale, table, age);
  if (ABSOLUTE.has(scale)) return { ...place(value, marks), score: value, marks };
  const weight = weightNear(body.bodyweight, at, body.unit) ?? (examWeight ? { weight: examWeight, daysOff: 0 } : null);
  if (!weight || !(weight.weight > 0)) return null;
  const score = value / weight.weight;
  return { ...place(score, marks), score, marks, weight };
}

/** Estimated VO2 max from the 1-mile walk; null when anything it needs is missing. */
export function walkScore(seconds: number, hr: number, date: string, body: Body, examWeight?: number) {
  const at = ms(date);
  const age = ageOn(body.profile, at);
  const table = body.profile?.table;
  const lb = weightNear(body.bodyweight, at, "lb")?.weight ?? (examWeight ? convert(examWeight, body.unit, "lb") : null);
  if (!table || age === null || !lb || !(seconds > 0) || !(hr > 0)) return null;
  const vo2 = walkVo2({ lb, age, table, minutes: seconds / 60, hr });
  return vo2 > 0 ? vo2 : null;
}

export interface Target {
  level: number;
  /** The next mark: an estimated 1RM in the app's unit, reps, kg or seconds. */
  value: number;
  /** How far, in the same unit. */
  gap: number;
  /** 0.03 = 3% away. Ranks "closest to a level up". */
  share: number;
  /** Lifts only: sets that would reach it, and the next plate step from the best set. */
  sets: { weight: number; reps: number }[];
  step?: { weight: number; reps: number };
  /** More than 10% away: show the plate step first. */
  longTerm: boolean;
}

export function nextTarget(id: TestId, mark: Mark, scored: Scored, body: Body): Target | null {
  if (scored.next === null) return null;
  const level = scored.level + 1;
  const kind = TESTS[id].kind;
  if (kind !== "lift") {
    const gap = scored.next - mark.value;
    // One more rep is worth about 1/(30 + reps) of strength (Epley), which lets rep tests rank beside lifts.
    const share = kind === "reps" ? gap / (30 + mark.value) : gap / (mark.value || 1);
    return { level, value: scored.next, gap, share, sets: [], longTerm: share > 0.1 };
  }
  const today = weightNear(body.bodyweight, body.now, body.unit) ?? scored.weight!;
  const value = scored.next * today.weight;
  const share = value / mark.value - 1;
  return {
    level, value, gap: Math.max(0, value - mark.value), share,
    sets: [8, 5].map((reps) => ({ weight: weightFor(value, reps, body.step), reps })),
    step: { weight: roundUpTo(mark.weight! + body.step, body.step), reps: mark.reps! },
    longTerm: share > 0.1,
  };
}

/** A rep test with nothing done yet reads "Not yet", not a level. */
export const levelName = (s: Scored) => (s.score === 0 ? "Not yet" : LEVEL_NAMES[s.level]);

/* ---- own trend, for machines and everything else ---- */

export interface Trend {
  exercise: string;
  gym?: string;
  /** Percent change of the best result, last 12 weeks against the 12 before. Null when either side is empty. */
  pct: number | null;
  points: { date: string; value: number }[];
  /** "weight" is an estimated 1RM; "reps" is for bodyweight work logged with no weight. */
  measure: "weight" | "reps";
}
const FLAT = 2;
export const trendWord = (pct: number) => (Math.abs(pct) <= FLAT ? "flat" : `${pct > 0 ? "up" : "down"} ${Math.round(Math.abs(pct))}%`);

/** The exercise done most for this muscle in the last 12 weeks, in one gym: the same name is a different machine elsewhere. */
export function muscleTrend(workouts: Workout[], muscle: Muscle, now: number, opts: WorkOptions = {}): Trend | null {
  const from = now - FRESH_DAYS * DAY;
  const groups = new Map<string, { exercise: string; gym?: string; recent: number; rows: { date: string; e1rm: number; reps: number }[] }>();
  for (const w of workouts) {
    const t = ms(w.date);
    if (t < from - FRESH_DAYS * DAY || t > now + DAY) continue;
    for (const e of w.exercises) {
      if (!muscleWork(e.name, opts)?.full.includes(muscle)) continue;
      const done = e.sets.filter((s) => s.reps > 0);
      if (!done.length) continue;
      const key = `${w.gym || "main"}|${e.name}`;
      const g = groups.get(key) ?? { exercise: e.name, gym: w.gym, recent: 0, rows: [] };
      if (t >= from) g.recent++;
      g.rows.push({
        date: w.date,
        e1rm: Math.max(...done.map((s) => (s.reps <= 30 ? s.weight * (1 + s.reps / 30) : 0))),
        reps: Math.max(...done.map((s) => s.reps)),
      });
      groups.set(key, g);
    }
  }
  const main = [...groups.values()].filter((g) => g.recent).sort((a, b) => b.recent - a.recent || (a.exercise < b.exercise ? -1 : 1))[0];
  if (!main) return null;
  const measure = main.rows.some((r) => r.e1rm > 0) ? "weight" : "reps";
  const points = main.rows
    .map((r) => ({ date: r.date, value: measure === "weight" ? r.e1rm : r.reps }))
    .filter((p) => p.value > 0)
    .sort((a, b) => ms(a.date) - ms(b.date));
  const best = (ps: { value: number }[]) => (ps.length ? Math.max(...ps.map((p) => p.value)) : null);
  const recent = best(points.filter((p) => ms(p.date) >= from));
  const before = best(points.filter((p) => ms(p.date) < from));
  return { exercise: main.exercise, gym: main.gym, measure, points, pct: recent && before ? (recent / before - 1) * 100 : null };
}

/* ---- per muscle ---- */

export interface MuscleStatus {
  muscle: Muscle;
  /** The test that sets, or would set, this muscle's level. */
  test?: TestId;
  mark?: Mark;
  scored?: Scored;
  target?: Target | null;
  /** Last done over 12 weeks ago: shown dimmed, with the date. */
  stale?: boolean;
}

export function muscleStatuses(workouts: Workout[], body: Body): Record<Muscle, MuscleStatus> {
  const cache = new Map<TestId, Omit<MuscleStatus, "muscle"> | null>();
  const read = (id: TestId) => {
    if (!cache.has(id)) {
      const cur = currentMark(allMarks(workouts, body, id), body.now);
      const scored = cur && scoreValue(id, cur.mark.value, cur.mark.date, body);
      cache.set(id, cur && { test: id, ...cur, ...(scored && { scored, target: nextTarget(id, cur.mark, scored, body) }) });
    }
    return cache.get(id);
  };
  return Object.fromEntries(MUSCLES.map((muscle) => {
    const tests = LEVEL_TESTS[muscle] ?? [];
    return [muscle, { muscle, test: tests[0], ...tests.map(read).find(Boolean) }];
  })) as Record<Muscle, MuscleStatus>;
}

/** The lifts and rep tests nearest their next level, one row per test (a deadlift covers two muscles). */
export function closest(statuses: Record<Muscle, MuscleStatus>, count = 3) {
  const rows = new Map<TestId, { status: MuscleStatus; muscles: Muscle[]; target: Target }>();
  for (const s of Object.values(statuses)) {
    if (!s.target || !s.test || s.stale || !["lift", "reps"].includes(TESTS[s.test].kind)) continue;
    const have = rows.get(s.test);
    if (have) have.muscles.push(s.muscle);
    else rows.set(s.test, { status: s, muscles: [s.muscle], target: s.target });
  }
  return [...rows.values()].sort((a, b) => a.target.share - b.target.share).slice(0, count);
}

/** The name to log a test under so it counts here. */
export const LOG_AS: Partial<Record<TestId, string>> = {
  bench: "Bench Press (Barbell)", squat: "Squat (Barbell)", deadlift: "Deadlift (Barbell)", press: "Overhead Press (Barbell)",
  row: "Bent Over Row (Barbell)", hipthrust: "Hip Thrust (Barbell)", curl: "Bicep Curl (Barbell)", pullups: "Pull Up", dips: "Chest Dip",
};

/** What "About you" still needs before levels can show. */
export function missingAnswers(body: Body): string[] {
  const p = body.profile;
  return [
    !body.bodyweight.length && "body weight",
    !p?.birthYear && p?.compare !== "peak" && "birth year",
    !p?.table && "men's or women's table",
  ].filter((x) => typeof x === "string");
}
