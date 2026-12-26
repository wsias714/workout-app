/* node scripts/coach-levels.mjs <data.json>
   Strength levels as plain text for the weekly AI coach. The text goes to outside model providers, so it holds level
   names only: never a body weight, age, birth year, table, ratio, result or distance to a level.
   Prints nothing when "About you" or the body weight is missing, or nothing has a level yet. */
import fs from "node:fs";
import { EXAM_TESTS, filled, newestFirst, openExam, readResult } from "../src/lib/exam.ts";
import { TESTS, levelName, missingAnswers, muscleStatuses } from "../src/lib/levels.ts";
import { MUSCLES, MUSCLE_NAMES } from "../src/lib/muscles.ts";

export function levelsText({ workouts = [], meta = {} }, now) {
  const body = {
    profile: meta.profile, bodyweight: meta.bodyweight ?? [], exams: meta.exams ?? [], now,
    unit: meta.settings?.unit === "kg" ? "kg" : "lb", step: 5,
  };
  if (missingAnswers(body).length) return "";
  const statuses = muscleStatuses(workouts, body);
  const muscles = MUSCLES.map((m) => statuses[m]).filter((s) => s.scored)
    .map((s) => `- ${MUSCLE_NAMES[s.muscle]}: ${levelName(s.scored)} (${TESTS[s.test].label.toLowerCase()}${s.stale ? ", not tested lately" : ""})`);

  const exam = newestFirst(body.exams).find((e) => EXAM_TESTS.some((t) => filled(e.results[t.id])));
  const dims = !exam ? [] : EXAM_TESTS.flatMap((t) => {
    const r = exam.results[t.id];
    const read = filled(r) && readResult(t.id, r, body, exam);
    // one-leg status names carry seconds ("Below 10 s"), so say it in words
    const level = read && (read.scored ? levelName(read.scored) : read.status === "Below 10 s" ? "Work on it" : read.status);
    return level ? [`- ${t.dimension}: ${level}`] : [];
  });
  if (!muscles.length && !dims.length) return "";
  return [
    ...(muscles.length ? ["Strength level per muscle (test lift):", ...muscles] : []),
    ...(exam ? [`Last fitness exam: ${exam.started.slice(0, 10)}${openExam(body.exams, now) === exam ? " (still in progress)" : ""}`, ...dims] : ["No fitness exam yet."]),
  ].join("\n") + "\n";
}

if (import.meta.main) {
  let text;
  try {
    text = levelsText(JSON.parse(fs.readFileSync(process.argv[2], "utf8")), Date.now());
  } catch {
    console.error("coach-levels: could not read that data file."); // the real error could quote the data
    process.exit(1);
  }
  process.stdout.write(text);
}
