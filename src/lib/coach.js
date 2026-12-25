/* ----------------------------- coach analysis ----------------------------- */
// Evidence-based training checks computed from the logged history: plateau
// detection on the big lifts, push/pull balance, weekly volume landmarks
// (Renaissance Periodization MEV heuristic), and a grip-work check (a known
// limiter on bench and deadlift for this lifter).
import { setsForExercise } from "./helpers";
import { MUSCLES, MUSCLE_NAMES, muscleWork, setsByMuscle } from "./muscles.ts";

export { muscleOf } from "./muscles.ts";

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

const BIG_LIFTS = ["Squat (Barbell)", "Bench Press (Barbell)", "Deadlift (Barbell)"];

// Returns [{ lvl: "warn"|"good"|"info", name?, text }]
export function analyzeCoach(workouts, activity = [], workOpts = {}) {
  const insights = [];
  const cutoff = Date.now() - 30 * 86400000;
  const recentWorkouts = workouts.filter((w) => new Date(w.date).getTime() > cutoff);

  // 1) Plateau detection: best e1RM of the last 4 sessions vs the prior 4.
  BIG_LIFTS.forEach((name) => {
    const sessions = setsForExercise(workouts, name); // ascending by date
    if (sessions.length < 5) return;
    const recent = sessions.slice(-4).map((s) => s.e1rm);
    const prior = sessions.slice(-8, -4).map((s) => s.e1rm);
    const pct = ((avg(recent) - avg(prior)) / avg(prior)) * 100;
    if (pct < 2) {
      insights.push({
        lvl: "warn", name,
        text: `Est. 1RM is flat (${pct.toFixed(1)}% over the last 4 sessions vs the prior 4). Evidence-based next step: a deload week at ~60% for 5×5, or a 2–3 week rep-range wave (e.g. 5×5 instead of 3×8) before resuming linear progression.`,
      });
    } else {
      insights.push({
        lvl: "good", name,
        text: `Trending up ${pct.toFixed(1)}% over the last 4 sessions. Continue current progression.`,
      });
    }
  });

  // 2) Push/pull volume balance over the last 30 days.
  // Each set counts once, by the main muscle it trains.
  let push = 0, pull = 0;
  recentWorkouts.forEach((w) =>
    w.exercises.forEach((ex) => {
      const main = muscleWork(ex.name, workOpts)?.full ?? [];
      if (main.some((m) => m === "chest" || m === "frontdelt" || m === "triceps")) push += ex.sets.length;
      else if (main.some((m) => m === "upperback" || m === "lats" || m === "biceps")) pull += ex.sets.length;
    })
  );
  if (push && pull) {
    const ratio = push / pull;
    if (ratio > 1.3) {
      insights.push({
        lvl: "warn", name: "Push : pull balance",
        text: `Push:pull volume is ${ratio.toFixed(1)}:1 over 30 days (${push} vs ${pull} sets). A ~1:1 ratio is the standard recommendation for shoulder health — add 1–2 back sets per week.`,
      });
    } else if (ratio < 0.77) {
      insights.push({
        lvl: "info", name: "Push : pull balance",
        text: `Pull:push volume is ${(pull / push).toFixed(1)}:1 — fine for posture, just confirm chest/shoulder volume still supports your growth goals.`,
      });
    } else {
      insights.push({
        lvl: "good", name: "Push : pull balance",
        text: `Balanced at ${ratio.toFixed(2)}:1 over the last 30 days (${push} push vs ${pull} pull sets).`,
      });
    }
  }

  // 3) Volume landmarks: one card for the lowest muscles under ~8 sets/week (half a set when a lift only helps).
  const { muscles } = setsByMuscle(recentWorkouts, cutoff, workOpts);
  const low = MUSCLES.map((m) => [m, muscles[m].total / (30 / 7)]).filter(([, perWeek]) => perWeek < 8).sort((a, b) => a[1] - b[1]);
  if (low.length) {
    insights.push({
      lvl: "warn", name: "Least-trained muscles",
      text: `${low.slice(0, 3).map(([m, n]) => `${MUSCLE_NAMES[m]} (${n.toFixed(1)} sets a week)`).join(", ")}. The usual minimum for growth is about 10 sets a week; ${low.length === 1 ? "this one is" : `${low.length} of ${MUSCLES.length} muscles are`} under 8.`,
    });
  }

  // 4) Grip/wrist work check.
  const gripWork = recentWorkouts.some((w) => w.exercises.some((e) => /wrist|grip/i.test(e.name)));
  insights.push(
    gripWork
      ? { lvl: "good", name: "Grip / wrist", text: "Grip or wrist work is present in your recent training. Keep it up — this is your known limiter on bench and deadlift." }
      : { lvl: "warn", name: "Grip / wrist", text: "No grip or wrist work logged in 30 days. Since grip has limited your bench and deadlift, add 2×/week: farmer carries, dead hangs, or wrist curls (3×15–20)." }
  );

  // 5) Frequency, including Apple Health cardio if imported.
  const recentActivity = activity.filter((a) => new Date(a.date).getTime() > cutoff);
  let freq = `${recentWorkouts.length} lifting sessions in the last 30 days (~${(recentWorkouts.length / 4.3).toFixed(1)}/week).`;
  if (recentActivity.length) freq += ` Apple Health adds ${recentActivity.length} cardio/activity sessions in the same window.`;
  insights.push({ lvl: "info", name: "Frequency", text: freq });

  return insights;
}
