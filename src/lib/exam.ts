/* The fitness exam: 12 tests over two sessions, every 12 weeks. Raw results are saved; levels are computed. */
import type { Exam, ExamResult, Workout } from "../sync/types.ts";
import { DAY, gripKg, logMarks, scoreValue, tableAge, walkScore, type Body, type Scored, type TestId } from "./levels.ts";
import { isExamWorkout } from "./examId.ts";
import { HANG_MILESTONE, convert, oneLegAverage, oneLegStatus, scoredMax, sitRiseStatus, type ScaleId, type Status } from "./standards.ts";

export const EXAM_EVERY_DAYS = 84;
export const EXAM_OPEN_DAYS = 14;
const PREFILL_DAYS = 28;
const PREFILL_REPS: [number, number] = [3, 8];

export type ExamTestId = "oneleg" | "sitrise" | "squat" | "bench" | "row" | "plank" | "deadlift" | "press" | "pullups" | "pushups" | "grip" | "walk";
export interface ExamTest {
  id: ExamTestId;
  session: "A" | "B";
  title: string;
  /** What it stands for on the results page. */
  dimension: string;
  short: string;
  kind: "lift" | "reps" | "seconds" | "score" | "grip" | "walk";
  steps: string[];
  safety?: string;
  /** Rep range to aim for in a lift. */
  reps?: [number, number];
  /** Who the comparison is with. */
  crowd: string;
}

const LIFTERS = "Compared with people who log their lifts on Strength Level. The numbers are self-reported, so think \"people who lift\", not the public.";
export const EXAM_TESTS: ExamTest[] = [
  { id: "oneleg", session: "A", title: "One-leg stand", dimension: "Balance", short: "Best of 3, up to 45 s", kind: "seconds",
    steps: ["Barefoot, next to a wall, arms crossed, eyes open.", "Lift one foot. Stop when it touches down, you hop, or you reach 45 s.", "Three tries on the same leg. Use the same leg every exam."],
    crowd: "Compared with the published average for your age group." },
  { id: "sitrise", session: "A", title: "Sit and rise", dimension: "Mobility", short: "Score out of 10", kind: "score",
    steps: ["Clear space, on a mat, barefoot.", "Sit down on the floor and stand back up with as little help as you can.", "Start at 10. Take off 1 for each hand, forearm, knee or side of leg you use, and half a point for each wobble."],
    safety: "Skip this one if your knees or hips hurt. Stay near something you can hold.",
    crowd: "The bands (8 and up is on target) are this app's own, not a published table." },
  { id: "squat", session: "A", title: "Squat", dimension: "Lower-body strength", short: "One hard set of 3 to 8", kind: "lift", reps: [3, 8],
    steps: ["Warm up with three lighter sets.", "One set. Hips down to knee height every rep.", "Stop when you could do only one more clean rep."],
    safety: "Set the safety bars just below your lowest point. Never try a one-rep max.", crowd: LIFTERS },
  { id: "bench", session: "A", title: "Bench press", dimension: "Upper-body push", short: "One hard set of 3 to 8", kind: "lift", reps: [3, 8],
    steps: ["Warm up with three lighter sets.", "One set. Pause lightly on the chest, no bounce.", "Stop when you could do only one more clean rep."],
    safety: "Training alone: set the rack's safety arms just below your chest. No safeties? Get a spot or skip it. Never try a one-rep max.", crowd: LIFTERS },
  { id: "row", session: "A", title: "Barbell row", dimension: "Upper-body pull", short: "One hard set of 5 to 8", kind: "lift", reps: [5, 8],
    steps: ["Bend to about 45 degrees and hold your back still.", "Pull the bar to your lower ribs.", "End the set as soon as a rep needs a jerk."], crowd: LIFTERS },
  { id: "plank", session: "A", title: "Plank", dimension: "Core", short: "Forearms, hold with good form", kind: "seconds",
    steps: ["Forearms and toes, body in one line.", "Stop when your hips drop a second time."],
    crowd: "Compared with college students, the only group with a published table. There is no age adjustment and no Elite mark." },
  { id: "deadlift", session: "B", title: "Deadlift", dimension: "Hinge strength", short: "One hard set of 3 to 6", kind: "lift", reps: [3, 6],
    steps: ["Warm up with three lighter sets.", "One set, no straps. Every rep starts from a dead stop.", "Stop when you could do only one more clean rep."],
    safety: "End the set if your back rounds. Never try a one-rep max.", crowd: LIFTERS },
  { id: "press", session: "B", title: "Overhead press", dimension: "Overhead strength", short: "Standing barbell, one set of 3 to 8", kind: "lift", reps: [3, 8],
    steps: ["Standing, inside the rack, barbell at your collarbones.", "Press overhead without bending your knees.", "Stop when you could do only one more clean rep.", "In a workout, log it as Overhead Press (Barbell) and it counts here too."], crowd: LIFTERS },
  { id: "pullups", session: "B", title: "Pull-ups", dimension: "Bodyweight pull", short: "Full hang to chin over the bar", kind: "reps",
    steps: ["Start from a dead hang, palms away.", "Chin over the bar each rep, no kick.", "Count only full reps. Zero is a real result: save 0."],
    crowd: LIFTERS },
  { id: "pushups", session: "B", title: "Push-ups", dimension: "Push-up endurance", short: "One set, no pause", kind: "reps",
    steps: ["Put a fist-high towel under your chest.", "Touch it every rep, lock out at the top.", "Stop when you have to rest."],
    crowd: "Compared with your age group in Canada's CSEP fitness table. Women doing full push-ups are compared with Strength Level users instead." },
  { id: "grip", session: "B", title: "Grip", dimension: "Grip", short: "Dynamometer, or a dead hang", kind: "grip",
    steps: ["Dynamometer: three tries with each hand, enter the best one.", "No dynamometer? Hang from the bar with straight arms and time it."],
    crowd: "Compared with your age group in a review of 2.4 million adults. A dead hang has no published table, so it shows only your own progress." },
  { id: "walk", session: "B", title: "1-mile walk", dimension: "Cardio", short: "As fast as you can walk, plus heart rate", kind: "walk",
    steps: ["Walk easily for 10 minutes first.", "One flat mile as fast as you can walk. No running.", "Read your heart rate the moment you finish."],
    crowd: "Your time, heart rate, age and weight give an estimated VO2 max, compared with your age group in the FRIEND treadmill registry. Changes of a few points are noise." },
];
export const testById = (id: string) => EXAM_TESTS.find((t) => t.id === id)!;

/* ---- state of the exam ---- */

const ms = (iso: string) => new Date(iso).getTime();
export const newestFirst = (exams: Exam[]) => [...exams].sort((a, b) => ms(b.started) - ms(a.started));
const isOpen = (e: Exam, now: number) => !e.finished && now - ms(e.started) < EXAM_OPEN_DAYS * DAY;
export const openExam = (exams: Exam[], now: number) => newestFirst(exams).find((e) => isOpen(e, now));
export const filled = (r: ExamResult | undefined): r is ExamResult & { value: number } => !!r && r.value !== null;
export const countFilled = (e: Exam) => EXAM_TESTS.filter((t) => filled(e.results[t.id])).length;
export const nextExamAt = (exams: Exam[]) => {
  const last = newestFirst(exams)[0];
  return last ? ms(last.started) + EXAM_EVERY_DAYS * DAY : null;
};

/** The best set of the last 28 days for each test the log can answer: a barbell set of 3 to 8, or pull-ups. */
export function prefill(workouts: Workout[], unit: "lb" | "kg", now: number): Partial<Record<ExamTestId, ExamResult>> {
  const out: Partial<Record<ExamTestId, ExamResult>> = {};
  const log = workouts.filter((w) => !isExamWorkout(w)); // another exam's test is not this one's
  for (const t of EXAM_TESTS) {
    if (t.kind !== "lift" && t.id !== "pullups") continue;
    const marks = logMarks(log, t.id as TestId, PREFILL_REPS).filter((m) => ms(m.date) >= now - PREFILL_DAYS * DAY && ms(m.date) <= now);
    if (!marks.length) continue;
    const best = marks.reduce((a, b) => (b.value > a.value ? b : a));
    out[t.id] = {
      ...(t.kind === "lift" ? { value: best.weight!, reps: best.reps, unit } : { value: best.value }),
      date: best.date, src: "log", workoutId: best.workoutId, at: now,
    };
  }
  return out;
}
/** Fill only tests never touched in this exam: a cleared one stays cleared. Same object when nothing is new. */
export function fillFromLog(exam: Exam, workouts: Workout[], unit: "lb" | "kg", now: number): Exam {
  const fresh = Object.entries(prefill(workouts, unit, now)).filter(([id]) => !Object.hasOwn(exam.results, id));
  return fresh.length ? { ...exam, results: { ...exam.results, ...Object.fromEntries(fresh) }, updated: Math.max(now, exam.updated + 1) } : exam;
}

/* ---- reading a result ---- */

export const clock = (seconds: number) => {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export interface Reading {
  /** "240 × 8", "1:35", "52 kg". */
  text: string;
  /** "1.79× body weight", "VO2 max 39 (est.)", or "". */
  detail: string;
  scored: Scored | null;
  status?: Status;
}

const scaleOf = (id: ExamTestId, r: ExamResult): ScaleId | null =>
  id === "pushups" ? (r.variant === "knees" ? "pushups_knees" : "pushups")
    : id === "grip" ? (r.variant === "hang" ? null : "grip")
    : id === "walk" ? "vo2"
    : id === "oneleg" || id === "sitrise" ? null : id;

export function readResult(id: ExamTestId, r: ExamResult & { value: number }, body: Body, exam?: Exam): Reading {
  const examWeight = exam?.bw ? convert(exam.bw, exam.bwUnit ?? "lb", body.unit) : undefined;
  const kind = testById(id).kind;
  const scale = scaleOf(id, r);
  const score = (value: number) => (scale ? scoreValue(scale, value, r.date, body, examWeight) : null);

  if (kind === "lift") {
    const weight = convert(r.value, r.unit === "kg" ? "kg" : "lb", body.unit);
    const max = scoredMax(weight, r.reps ?? 0);
    const scored = max ? score(max) : null;
    return { text: `${+weight.toFixed(1)} × ${r.reps ?? 0}`, detail: scored ? `${scored.score.toFixed(2)}× body weight` : max ? `About ${Math.round(max)} ${body.unit} for one rep` : "", scored };
  }
  if (id === "walk") {
    const vo2 = walkScore(r.value, r.hr ?? 0, r.date, body, examWeight);
    return {
      text: clock(r.value), scored: vo2 ? score(vo2) : null,
      detail: vo2 ? `VO2 max ${vo2.toFixed(0)} (est.)` : r.hr ? "Fill in About you to score it" : "No heart rate, so no score",
    };
  }
  if (id === "oneleg") {
    const age = tableAge(body.profile, ms(r.date));
    if (age === null) return { text: `${r.value} s`, detail: "", scored: null };
    return { text: `${r.value} s`, detail: `Average for your age group: ${Math.round(oneLegAverage(age))} s`, scored: null, status: oneLegStatus(r.value, age) };
  }
  if (id === "sitrise") return { text: `${r.value} of 10`, detail: "", scored: null, status: sitRiseStatus(r.value) };
  if (r.variant === "hang") {
    return { text: `${clock(r.value)} hang`, detail: r.value >= HANG_MILESTONE ? "Past the first milestone, 1:00" : "First milestone: 1:00", scored: null };
  }
  const text = id === "grip" ? `${r.value} ${r.unit === "lb" ? "lb" : "kg"}` : id === "plank" ? clock(r.value) : `${r.value} ${r.value === 1 ? "rep" : "reps"}`;
  return { text, detail: r.variant === "knees" ? "On knees" : "", scored: score(id === "grip" ? gripKg(r) : r.value) };
}

/** The same test in the last earlier exam that has it, but only when it was done the same way. */
export function previousResult(id: ExamTestId, exams: Exam[], exam: Exam) {
  for (const e of newestFirst(exams)) {
    const r = e.results[id];
    if (e.id === exam.id || ms(e.started) >= ms(exam.started) || !filled(r)) continue;
    return (r.variant ?? "") === (exam.results[id]?.variant ?? "") ? { exam: e, result: r } : null;
  }
  return null;
}

