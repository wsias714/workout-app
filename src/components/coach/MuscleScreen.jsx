import React, { useMemo } from "react";
import { C, MONO } from "../../lib/theme";
import { DAY, FRESH_DAYS, LEVEL_TESTS, LOG_AS, TESTS, allMarks, isWeightOld, levelName, missingAnswers, muscleTrend, trendWord } from "../../lib/levels.ts";
import { MUSCLE_NAMES, setsByMuscle } from "../../lib/muscles.ts";
import { LEVEL_NAMES, place } from "../../lib/standards.ts";
import { filled, newestFirst, readResult } from "../../lib/exam.ts";
import { fmtShort, fmtDate } from "../../lib/helpers";
import BodyFigure from "./BodyFigure";
import { num } from "./BodyTab";
import { Back, H2, Ladder, TrendLine, card, rowStyle, small, softButton } from "./ui";

/* Which view shows the muscle, and the part of it to zoom to. */
const ZOOM = {
  chest: ["front", "38 50 124 124"], frontdelt: ["front", "38 50 124 124"], biceps: ["front", "24 80 152 124"], forearms: ["front", "18 90 164 124"],
  abs: ["front", "45 100 110 116"], quads: ["front", "40 180 120 116"], adductors: ["front", "40 180 120 116"], calves: ["back", "40 285 120 116"],
  siderear: ["back", "38 50 124 124"], upperback: ["back", "38 50 124 124"], lats: ["back", "38 74 124 124"], lowerback: ["back", "45 110 110 110"],
  triceps: ["back", "38 74 124 124"], glutes: ["back", "40 150 120 116"], hams: ["back", "40 200 120 116"],
};
const CROWD = {
  lift: "The level compares you with people who log their lifts on Strength Level. The numbers are self-reported.",
  reps: "The level compares you with people who log their training on Strength Level. The numbers are self-reported.",
  grip: "The level compares you with your age group in the general population.",
  seconds: "The level compares you with college students, the only group with a published table. There is no Elite mark and no age adjustment.",
};

export default function MuscleScreen({ id, workouts, body, statuses, workOpts, gymName, go }) {
  const s = statuses[id];
  const kind = s.test && TESTS[s.test].kind;
  const label = s.test && TESTS[s.test].label;
  const [side, viewBox] = ZOOM[id];
  const shared = (LEVEL_TESTS.lowerback ?? []).includes(s.test) && (id === "lowerback" || id === "hams");
  const work = useMemo(() => setsByMuscle(workouts, body.now - 7 * DAY, workOpts).muscles[id], [workouts, body.now, workOpts, id]);
  const trend = useMemo(() => muscleTrend(workouts, id, body.now, workOpts), [workouts, id, body.now, workOpts]);
  const missing = missingAnswers(body);

  /* best of each day over the last 12 weeks, for the test that sets the level */
  const line = useMemo(() => {
    if (!s.test) return [];
    const days = new Map();
    for (const m of allMarks(workouts, body, s.test)) {
      const t = new Date(m.date).getTime();
      if (t < body.now - FRESH_DAYS * DAY) continue;
      const day = m.date.slice(0, 10);
      if (!days.has(day) || m.value > days.get(day).value) days.set(day, m);
    }
    return [...days.values()].sort((a, b) => new Date(a.date) - new Date(b.date));
  }, [workouts, body, s.test]);

  /* the last exam's result for this test, unless it is the very mark shown as "now" */
  const lastExam = useMemo(() => {
    for (const e of newestFirst(body.exams)) {
      const r = s.test && e.results[s.test];
      if (!filled(r) || r.date === s.mark?.date) continue;
      const read = ["lift", "reps", "grip", "seconds"].includes(kind) ? readResult(s.test, r, body, e) : null;
      if (read?.scored) return { pos: place(read.scored.score, read.scored.marks).pos, text: read.text };
    }
    return null;
  }, [body, s, kind]);

  const t = s.target;
  const unit = { lift: body.unit, reps: "reps", grip: "kg", seconds: "s" }[kind];
  const box = (set) => (
    <div key={`${set.weight}x${set.reps}`} style={{ flex: 1, border: "1.5px solid #D5D2C8", borderRadius: 12, padding: "13px 4px", textAlign: "center", fontFamily: MONO, fontSize: 20, fontWeight: 700 }}>{set.weight} × {set.reps}</div>
  );
  const boxes = (sets) => (
    <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
      {sets.map((x, i) => <React.Fragment key={i}>{i > 0 && <span style={small}>or</span>}{box(x)}</React.Fragment>)}
    </div>
  );

  return (
    <div style={{ color: C.ink }}>
      <Back label="Body" onClick={() => go(null)} />
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
          <div>
            <h1 style={{ fontSize: 22, margin: 0 }}>{MUSCLE_NAMES[id]}</h1>
            <div style={small}>{s.scored ? `From your ${label.toLowerCase()}` : s.test ? `Test: ${label.toLowerCase()}` : "Trend only"}</div>
            {shared && <div style={small}>Lower back and hamstrings share this lift.</div>}
          </div>
          <div style={{ width: 96, height: 96, flex: "none", overflow: "hidden", borderRadius: 12, background: C.bg }}>
            <BodyFigure id="zoom" side={side} statuses={statuses} selected={id} viewBox={viewBox} />
          </div>
        </div>

        {s.scored ? (
          <>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
              <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: -0.5 }}>{kind === "lift" ? `${s.scored.score.toFixed(2)}×` : num(s.mark.value)}</span>
              <span style={{ ...small, fontSize: 14 }}>{kind === "lift" ? `body weight · about ${Math.round(s.mark.value)} ${body.unit} for one rep` : unit}</span>
            </div>
            <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{levelName(s.scored)}{s.stale ? ` · last tested ${fmtDate(s.mark.date)}` : ""}</div>
            <Ladder pos={s.scored.pos} old={lastExam?.pos} names />
            <div style={{ ...small, marginTop: 8 }}>
              Solid dot: {s.stale ? "that result" : "now"}.{lastExam ? ` Open dot: last exam, ${lastExam.text}.` : ""} {CROWD[kind]}
              {s.scored.weight && isWeightOld(s.scored.weight) && ` The nearest weigh-in is ${s.scored.weight.daysOff} days from this set.`}
            </div>
          </>
        ) : (
          <div style={{ ...small, fontSize: 14, marginTop: 8 }}>
            {!s.test ? "No honest public standard exists for this one, so it only shows how you compare with yourself."
              : s.mark && missing.length ? `You have a result for it. Add your ${missing.join(missing.length === 2 ? " and " : ", ")} to see a level.`
              : LOG_AS[s.test] ? `No level yet. ${kind === "lift" ? "Log a set of 1 to 10 reps of" : "Log a set of"} ${LOG_AS[s.test]}, or take the exam. Machines and cables count as work but never set a level, because their weights differ from one to the next.`
              : `No level yet. The ${label.toLowerCase()} test in the exam sets it.`}
          </div>
        )}
        {!s.scored && s.mark && missing.length > 0 && <button onClick={() => go({ kind: "about" })} style={{ ...softButton, marginTop: 12 }}>Set up my levels</button>}
      </div>

      {t && kind === "lift" && (
        <div style={{ ...card, borderColor: C.amber }}>
          {t.longTerm ? (
            <>
              <H2>Next step</H2>
              {boxes([t.step])}
              <div style={{ ...small, fontSize: 13.5, marginTop: 10 }}>
                Your best{s.stale ? "" : " in the last 12 weeks"}: {s.mark.weight} × {s.mark.reps} on {(s.stale ? fmtDate : fmtShort)(s.mark.date)}. {LEVEL_NAMES[t.level]} ({s.scored.next.toFixed(2)}×) is a longer-term goal: {t.sets.map((x) => `${x.weight} × ${x.reps}`).join(" or ")}.
              </div>
            </>
          ) : (
            <>
              <H2>To reach {LEVEL_NAMES[t.level]} ({s.scored.next.toFixed(2)}×)</H2>
              {boxes(t.sets)}
              <div style={{ ...small, fontSize: 13.5, marginTop: 10 }}>Your best{s.stale ? "" : " in the last 12 weeks"}: {s.mark.weight} × {s.mark.reps} on {(s.stale ? fmtDate : fmtShort)(s.mark.date)}.</div>
            </>
          )}
        </div>
      )}
      {t && kind !== "lift" && (
        <div style={{ ...card, borderColor: C.amber }}>
          <H2>To reach {LEVEL_NAMES[t.level]}</H2>
          <div style={{ fontSize: 15 }}><b style={{ fontFamily: MONO, fontSize: 20 }}>{num(t.value)} {unit}</b> · {num(t.gap)} more than {s.stale ? "then" : "now"}</div>
        </div>
      )}
      {s.scored && !t && <div style={card}><H2>Top of the scale</H2><div style={small}>There is no higher published mark for this test.</div></div>}

      {s.test && line.length > 0 && (
        <div style={card}>
          <H2>{label}{kind === "lift" ? ", estimated one-rep max" : ""}</H2>
          <TrendLine points={line} format={(v) => `${Math.round(v)}`} goal={t && !t.longTerm ? t.value : undefined} goalLabel={t && `${LEVEL_NAMES[t.level]}, ${Math.round(t.value)} ${unit}`} />
        </div>
      )}
      {trend && (s.stale || !(s.test && line.length > 0)) && (
        <div style={card}>
          <H2>{trend.exercise}</H2>
          <div style={small}>
            {trend.pct === null ? "No earlier 12 weeks to compare yet" : `Your best is ${trendWord(trend.pct)} against the 12 weeks before`}
            {trend.gym && gymName(trend.gym) ? ` · ${gymName(trend.gym)} only` : ""}
          </div>
          <TrendLine points={trend.points.filter((x) => new Date(x.date).getTime() >= body.now - FRESH_DAYS * DAY)} format={(v) => `${Math.round(v)}`} />
          <div style={small}>{trend.measure === "weight" ? `Estimated one-rep max, ${body.unit}.` : "Best set, reps."}</div>
        </div>
      )}

      <div style={card}>
        <H2>Work in the last 7 days: {num(work.total)} sets</H2>
        {work.by.length === 0 && <div style={small}>Nothing logged for this muscle.</div>}
        {work.by.map((b, i) => (
          <div key={b.name} style={{ ...rowStyle, cursor: "default", minHeight: 44, ...(i === 0 && { borderTop: "none" }) }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 14 }}>{b.name}</span>
            <span style={small}>{b.sets} {b.sets === 1 ? "set" : "sets"}{b.weight === 0.5 ? ` · half: ${num(b.sets / 2)}` : ""}</span>
          </div>
        ))}
        {work.by.length > 0 && <div style={{ ...small, marginTop: 4 }}>A lift that only helps this muscle counts as half a set.</div>}
      </div>
    </div>
  );
}
