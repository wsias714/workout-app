/* Published fitness standards and the scoring built on them. Pure numbers, no app state.
   Every table was read from its source on STANDARDS_READ. Results are stored raw and scored on the fly, so fixing a
   table here also fixes history. Bump STANDARDS_VERSION when a number changes. */

export const STANDARDS_VERSION = 1;
export const STANDARDS_READ = "2026-12-25";

export type Table = "m" | "w";
export const LEVEL_NAMES = ["Starting out", "Beginner", "Novice", "Intermediate", "Advanced", "Elite"];
export type LiftId = "bench" | "squat" | "deadlift" | "press" | "row" | "hipthrust" | "curl" | "rdl";

/** Estimated 1RM / body weight. Beginner beats 5% of the site's lifters, Novice 20%, Intermediate 50%, Advanced 80%, Elite 95%. */
export const LIFT_RATIOS: Record<LiftId, Record<Table, number[]>> = {
  bench: { m: [0.5, 1, 1.25, 1.5, 2], w: [0.3, 0.5, 0.75, 1.1, 1.45] },
  squat: { m: [0.75, 1.25, 1.75, 2.25, 2.75], w: [0.5, 0.75, 1.25, 1.75, 2.25] },
  deadlift: { m: [1, 1.5, 2, 2.5, 3.25], w: [0.75, 1, 1.5, 2, 2.5] },
  press: { m: [0.35, 0.55, 0.8, 1.05, 1.35], w: [0.2, 0.35, 0.5, 0.7, 0.95] },
  row: { m: [0.5, 0.75, 1, 1.5, 1.75], w: [0.3, 0.45, 0.7, 0.95, 1.25] },
  hipthrust: { m: [0.5, 1.25, 1.75, 2.75, 3.75], w: [0.5, 1, 1.75, 2.5, 3.25] },
  curl: { m: [0.25, 0.4, 0.6, 0.8, 1.05], w: [0.1, 0.25, 0.4, 0.55, 0.75] },
  rdl: { m: [0.75, 1, 1.5, 2, 2.75], w: [0.5, 0.75, 1, 1.5, 2] },
};

/** Multiplies every lift ratio: the site's Intermediate at that age over its value at 25 to 40. */
export const AGE_FACTOR: [age: number, factor: number][] = [
  [20, 0.98], [25, 1], [40, 1], [45, 0.948], [50, 0.886], [55, 0.817], [60, 0.747], [65, 0.675], [70, 0.608],
  [75, 0.547], [80, 0.491], [85, 0.439], [90, 0.392],
];

type AgeRows = [age: number, marks: number[]][];
/** Reps by exact age; 0 where the site shows "< 1". */
export const REPS: Record<"pullups" | "dips" | "pushupsToes", Partial<Record<Table, AgeRows>>> = {
  pullups: {
    m: [[25, [0, 7, 13, 21, 30]], [40, [0, 7, 13, 21, 30]], [45, [0, 5, 11, 19, 27]], [50, [0, 3, 9, 15, 23]], [55, [0, 0, 6, 12, 19]], [60, [0, 0, 3, 9, 15]], [65, [0, 0, 0, 6, 11]], [70, [0, 0, 0, 2, 8]]],
    w: [[25, [0, 0, 6, 12, 19]], [40, [0, 0, 6, 12, 19]], [45, [0, 0, 4, 10, 17]], [50, [0, 0, 2, 8, 14]], [55, [0, 0, 0, 5, 11]], [60, [0, 0, 0, 2, 8]], [65, [0, 0, 0, 0, 5]], [70, [0, 0, 0, 0, 1]]],
  },
  dips: {
    m: [[25, [3, 10, 20, 31, 43]], [40, [3, 10, 20, 31, 43]], [45, [1, 9, 17, 28, 39]], [50, [0, 7, 14, 24, 34]], [55, [0, 4, 11, 20, 29]], [60, [0, 1, 8, 16, 24]], [65, [0, 0, 5, 11, 19]], [70, [0, 0, 2, 8, 14]]],
    w: [[25, [0, 1, 9, 18, 29]], [40, [0, 1, 9, 18, 29]], [45, [0, 0, 8, 16, 26]], [50, [0, 0, 6, 13, 22]], [55, [0, 0, 3, 10, 18]], [60, [0, 0, 0, 7, 14]], [65, [0, 0, 0, 4, 10]], [70, [0, 0, 0, 0, 7]]],
  },
  // Women doing full push-ups. Men use CSEP below; never mix the two sources for one person's variant.
  pushupsToes: {
    w: [[25, [0, 7, 18, 31, 47]], [40, [0, 7, 18, 31, 47]], [45, [0, 5, 15, 28, 43]], [50, [0, 3, 12, 24, 38]], [55, [0, 0, 9, 20, 33]], [60, [0, 0, 7, 16, 27]], [65, [0, 0, 4, 12, 22]], [70, [0, 0, 0, 8, 17]]],
  },
};

type Brackets = [from: number, marks: number[]][];
/** CSEP 2019: lowest reps for Fair, Good, Very good, Excellent, by decade from the age given. Men on toes, women on knees. */
export const PUSHUPS_CSEP: Record<Table, Brackets> = {
  m: [[20, [17, 22, 29, 36]], [30, [12, 17, 22, 30]], [40, [10, 13, 17, 25]], [50, [7, 10, 13, 21]], [60, [5, 8, 11, 18]]],
  w: [[20, [10, 15, 21, 30]], [30, [8, 13, 20, 27]], [40, [5, 11, 15, 24]], [50, [2, 7, 11, 21]], [60, [2, 5, 12, 17]]],
};

/** Best hand, kg, P5 / P20 / P50 / P80 / P95. Tomkinson 2025, Table 2. */
export const GRIP_KG: Record<Table, Brackets> = {
  m: [
    [20, [33.9, 40.5, 48.0, 56.0, 63.6]], [25, [35.5, 42.1, 49.3, 56.7, 64.0]], [30, [35.0, 42.2, 49.7, 57.4, 64.9]], [35, [33.8, 41.5, 49.5, 57.5, 65.3]],
    [40, [32.3, 40.4, 48.8, 57.1, 65.1]], [45, [30.6, 39.0, 47.6, 56.2, 64.4]], [50, [28.9, 37.4, 46.2, 54.8, 63.1]], [55, [27.2, 35.6, 44.4, 53.1, 61.4]],
    [60, [25.5, 33.6, 42.4, 51.1, 59.3]], [65, [23.7, 31.5, 40.1, 48.8, 56.8]], [70, [21.9, 29.3, 37.7, 46.3, 54.1]],
  ],
  w: [
    [20, [19.7, 24.0, 28.6, 33.6, 39.1]], [25, [20.0, 24.5, 29.4, 34.6, 39.7]], [30, [19.6, 24.4, 29.7, 35.2, 40.4]], [35, [19.0, 24.1, 29.7, 35.4, 40.8]],
    [40, [18.3, 23.7, 29.4, 35.2, 40.8]], [45, [17.6, 23.1, 28.9, 34.8, 40.4]], [50, [16.9, 22.4, 28.2, 34.0, 39.7]], [55, [16.1, 21.5, 27.3, 33.0, 38.6]],
    [60, [15.2, 20.6, 26.2, 31.8, 37.4]], [65, [14.3, 19.5, 25.0, 30.5, 35.8]], [70, [13.2, 18.3, 23.6, 28.9, 34.1]],
  ],
};

/** Treadmill VO2 max, ml/kg/min, P5 / P25 / P50 / P75 / P95. FRIEND 2015, Table 3. */
export const VO2: Record<Table, Brackets> = {
  m: [[20, [29.0, 40.1, 48.0, 55.2, 66.3]], [30, [27.2, 35.9, 42.4, 49.2, 59.8]], [40, [24.2, 31.9, 37.8, 45.0, 55.6]], [50, [20.9, 27.1, 32.6, 39.7, 50.7]], [60, [17.4, 23.7, 28.2, 34.5, 43.0]], [70, [16.3, 20.4, 24.4, 30.4, 39.7]]],
  w: [[20, [21.7, 30.5, 37.6, 44.7, 56.0]], [30, [19.0, 25.3, 30.2, 36.1, 45.8]], [40, [17.0, 22.1, 26.7, 32.4, 41.7]], [50, [16.0, 19.9, 23.4, 27.6, 35.9]], [60, [13.4, 17.2, 20.0, 23.8, 29.4]], [70, [13.1, 15.6, 18.3, 20.8, 24.1]]],
};

/** Forearm plank, seconds, P20 / P50 / P80 of college students (Strand 2014). No age adjustment and no P95, so no Elite. */
export const PLANK: Record<Table, number[]> = { m: [79, 110, 157], w: [48, 72, 108] };

/** One-leg stand, eyes open, best of 3, stopped at 45 s: average by age (Springer 2007). */
export const ONE_LEG: Brackets = [[18, [44.7]], [40, [41.9]], [50, [41.2]], [60, [32.1]], [70, [21.5]]];
export const ONE_LEG_CAP = 45;
export const HANG_MILESTONE = 60;

/* ---- scoring ---- */

/** The age used for "Peak age" comparisons: inside every table's best years. */
export const PEAK_AGE = 30;

const bracket = (rows: Brackets, age: number) => rows.reduce((best, r) => (age >= r[0] ? r : best), rows[0])[1];

function interp<T>(rows: [number, T][], age: number, mix: (a: T, b: T, f: number) => T): T {
  if (age <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) {
    const [a0, v0] = rows[i - 1];
    const [a1, v1] = rows[i];
    if (age <= a1) return mix(v0, v1, (age - a0) / (a1 - a0));
  }
  return rows[rows.length - 1][1];
}
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

export const ageFactor = (age: number) => interp(AGE_FACTOR, age, lerp);
const repMarks = (rows: AgeRows, age: number) =>
  interp(rows, age, (a, b, f) => a.map((x, i) => lerp(x, b[i], f))).map((x) => Math.round(x));

/** Marks for Beginner to Elite in the test's own unit. Fewer than five when the source stops short of Elite. */
export type ScaleId = LiftId | "pullups" | "dips" | "pushups" | "pushups_knees" | "grip" | "plank" | "vo2";
export function marksFor(id: ScaleId, table: Table, age: number): number[] {
  switch (id) {
    case "pullups":
    case "dips":
      return repMarks(REPS[id][table]!, age);
    case "pushups":
      return table === "w" ? repMarks(REPS.pushupsToes.w!, age) : [0, ...bracket(PUSHUPS_CSEP.m, age)];
    case "pushups_knees":
      return [0, ...bracket(PUSHUPS_CSEP[table], age)];
    case "grip":
      return bracket(GRIP_KG[table], age);
    case "plank":
      return [0, ...PLANK[table]];
    case "vo2": {
      const [p5, p25, p50, p75, p95] = bracket(VO2[table], age);
      return [p5, lerp(p5, p25, 15 / 20), p50, lerp(p75, p95, 5 / 20), p95]; // P20 and P80 by straight line
    }
    default:
      return LIFT_RATIOS[id][table].map((r) => r * ageFactor(age));
  }
}

export interface Placed {
  /** 0 "Starting out", 1 Beginner ... 5 Elite. */
  level: number;
  /** Place on a five-step ladder, 0 to 5, straight line between marks. */
  pos: number;
  /** The next mark, or null at the top of the scale. */
  next: number | null;
}

const EPS = 1e-9;
/** Highest mark met. Several marks can share 0 in the rep tables: nothing done is "Starting out", one rep meets them all. */
export function place(value: number, marks: number[]): Placed {
  let level = 0;
  if (value > 0) marks.forEach((m, i) => { if (value >= m - EPS) level = i + 1; });
  if (level === 0) return { level, pos: 0, next: marks.find((m) => m > 0) ?? null };
  if (level === marks.length) return { level, pos: marks.length === 5 ? 5 : level - 0.5, next: null };
  const lo = marks[level - 1];
  const hi = marks[level];
  return { level, pos: level - 1 + Math.min(1, Math.max(0, (value - lo) / (hi - lo))), next: hi };
}

const KG_PER_LB = 0.45359237;
export type Unit = "lb" | "kg";
export const convert = (x: number, from: Unit, to: Unit) => (from === to ? x : from === "lb" ? x * KG_PER_LB : x / KG_PER_LB);

/** Epley, for scoring only: sets of 1 to 10 reps. Past 10 the estimate drifts, so those sets don't count. */
export const MAX_SCORED_REPS = 10;
const repFactor = (reps: number) => 1 + reps / 30;
export const scoredMax = (weight: number, reps: number) => (weight > 0 && reps >= 1 && reps <= MAX_SCORED_REPS ? weight * repFactor(reps) : 0);

export const roundUpTo = (x: number, step: number) => +(Math.ceil((x - 1e-6) / step) * step).toFixed(2);
export const roundDownTo = (x: number, step: number) => +(Math.floor((x + 1e-6) / step) * step).toFixed(2);
/** The bar weight that proves an estimated max at this rep count, on the next plate step up. */
export const weightFor = (max: number, reps: number, step: number) => roundUpTo(max / repFactor(reps), step);

/** 1-mile walk (Kline 1987, per-kg form): ml/kg/min. Uses the real age, never the peak-age setting. */
export const walkVo2 = (p: { lb: number; age: number; table: Table; minutes: number; hr: number }) =>
  132.853 - 0.0769 * p.lb - 0.3877 * p.age + (p.table === "m" ? 6.315 : 0) - 3.2649 * p.minutes - 0.1565 * p.hr;

export type Status = "On target" | "Building" | "Work on it" | "Below 10 s";
export const oneLegAverage = (age: number) => bracket(ONE_LEG, age)[0];
export const oneLegStatus = (seconds: number, age: number): Status =>
  seconds < 10 ? "Below 10 s" : seconds >= oneLegAverage(age) ? "On target" : "Building";
export const sitRiseStatus = (score: number): Status => (score >= 8 ? "On target" : score >= 6 ? "Building" : "Work on it");
