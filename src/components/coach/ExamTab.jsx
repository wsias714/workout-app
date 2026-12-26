import React, { useMemo, useState } from "react";
import { C, MONO } from "../../lib/theme";
import { DAY, levelName, missingAnswers, weightNear } from "../../lib/levels.ts";
import { LEVEL_NAMES } from "../../lib/standards.ts";
import { EXAM_TESTS, countFilled, fillFromLog, filled, newestFirst, nextExamAt, openExam, prefill, previousResult, readResult } from "../../lib/exam.ts";
import { addExam, deleteExam } from "../../lib/bodyMeta.ts";
import { examExercises, finishExamInLog } from "../../lib/examWorkout.ts";
import { uid } from "../../lib/helpers";
import { H2, LEVEL_COLORS, Ladder, button, card, linkButton, rowStyle, small, softButton } from "./ui";

const day = (at) => new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const doneIn = (exam, session) => EXAM_TESTS.filter((t) => t.session === session && filled(exam.results[t.id])).length;
const STOP = "Stop if you feel chest pain, dizziness or sharp joint pain.";

export const Status = ({ children }) => (
  <span style={{ fontSize: 12, fontWeight: 700, borderRadius: 99, padding: "4px 10px", background: C.surface2, color: C.ink, whiteSpace: "nowrap" }}>{children}</span>
);

export default function ExamTab({ workouts, body, setMeta, setLib, flash, go }) {
  const { exams, now, unit } = body;
  const [asking, setAsking] = useState(false);
  const open = openExam(exams, now);
  const sorted = newestFirst(exams);
  const latest = sorted[0];
  const number = (e) => sorted.length - sorted.indexOf(e);
  const due = nextExamAt(exams);
  const days = due === null ? null : Math.ceil((due - now) / DAY);
  const ready = useMemo(() => Object.keys(prefill(workouts, unit, now)).length, [workouts, unit, now]);

  const start = () => {
    const at = Date.now();
    const w = weightNear(body.bodyweight, at, unit);
    const id = `ex_${at.toString(36)}_${uid()}`;
    const exam = fillFromLog({ id, started: new Date(at).toISOString(), results: {}, updated: at, ...(w && { bw: +w.weight.toFixed(1), bwUnit: unit }) }, workouts, unit, at);
    setMeta((m) => addExam(m, exam));
    setAsking(false);
    go({ kind: "session", exam: id, session: "A" });
  };
  const finish = () => {
    const left = EXAM_TESTS.length - countFilled(open);
    if (left && !window.confirm(`${left} of ${EXAM_TESTS.length} tests have no result. Finish the exam anyway?`)) return;
    close(open);
  };
  const close = (exam) => {
    setLib((d) => finishExamInLog(d, exam.id, Date.now()));
    flash(examExercises(exam, unit).length ? "Exam finished. Its lifts are in History." : "Exam finished.");
  };
  // it closed by itself after 14 days, so its lifts were never saved
  const unsaved = latest && !open && !latest.finished && examExercises(latest, unit).length > 0;

  const dark = { ...card, background: C.ink, color: "#fff", border: "none" };
  const faint = { fontSize: 13.5, lineHeight: 1.45, color: "#D5D7DC", margin: "6px 0 12px" };

  return (
    <div style={{ color: C.ink }}>
      {open ? (
        <div style={dark}>
          <div style={{ fontSize: 17, fontWeight: 700 }}>Exam {number(open)}: {countFilled(open)} of {EXAM_TESTS.length} done</div>
          <div style={faint}>Started {day(open.started)}. Leave two days between the sessions. It closes on {day(new Date(open.started).getTime() + 14 * DAY)}, or when you finish it. Finishing also saves its lifts to History.</div>
          {["A", "B"].map((s) => (
            <button key={s} onClick={() => go({ kind: "session", exam: open.id, session: s })} style={{ ...button, marginBottom: 8, ...(doneIn(open, s) === 6 && { background: "#2B2E35" }) }}>
              Session {s} · {doneIn(open, s)} of 6
            </button>
          ))}
          <button onClick={finish} style={{ ...linkButton, color: "#fff", width: "100%" }}>Finish exam</button>
        </div>
      ) : asking ? (
        <div style={{ ...card, borderColor: C.amber }}>
          <H2>Before you start</H2>
          <div style={{ fontSize: 14.5, lineHeight: 1.5, margin: "4px 0 12px" }}>
            Any heart condition, chest pain with exercise, or a recent surgery or injury? Check with your doctor first. {STOP}
          </div>
          <button onClick={start} style={button}>I'm good to go</button>
          <button onClick={() => setAsking(false)} style={{ ...linkButton, width: "100%", marginTop: 4 }}>Not now</button>
        </div>
      ) : (
        <div style={dark}>
          <div style={{ fontSize: 17, fontWeight: 700 }}>
            {days === null ? "Your first fitness exam" : days > 0 ? `Exam ${sorted.length + 1} due in ${days} ${days === 1 ? "day" : "days"}` : `Exam ${sorted.length + 1} is due`}
          </div>
          <div style={faint}>
            12 tests in two sessions of about 50 minutes, every 12 weeks: strength, endurance, grip, core, cardio, balance and mobility.
            {ready > 0 && ` ${ready} ${ready === 1 ? "is" : "are"} already filled in from sets you logged in the last 4 weeks.`}
          </div>
          <button onClick={exams.length ? start : () => setAsking(true)} style={button}>{days !== null && days > 0 ? "Start it early" : "Start session A"}</button>
        </div>
      )}

      {unsaved && <button onClick={() => close(latest)} style={{ ...softButton, width: "100%", marginBottom: 12 }}>Save exam {number(latest)}'s lifts to History</button>}
      {latest ? <Results exam={latest} number={number(latest)} body={body} go={go} /> : <WhatIsIn />}
      {sorted.length > 1 && <Grid exams={sorted.slice(0, 4).reverse()} body={body} />}

      {sorted.length > 0 && (
        <div style={card}>
          <H2>Exams</H2>
          {sorted.map((e, i) => (
            <div key={e.id} style={{ ...rowStyle, cursor: "default", padding: 0, ...(i === 0 && { borderTop: "none" }) }}>
              <span style={{ flex: 1, fontSize: 14 }}>Exam {number(e)} · {new Date(e.started).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}<span style={{ ...small, display: "block" }}>{countFilled(e)} of {EXAM_TESTS.length} tests</span></span>
              <button onClick={() => go({ kind: "session", exam: e.id })} style={linkButton}>Open</button>
              <button onClick={() => window.confirm(`Delete exam ${number(e)} and its ${countFilled(e)} results? This can't be undone. Your workouts stay.`) && setMeta((m) => deleteExam(m, e.id, Date.now()))} style={{ ...linkButton, color: C.bad }}>Delete</button>
            </div>
          ))}
        </div>
      )}
      <button onClick={() => go({ kind: "sources" })} style={{ ...linkButton, width: "100%" }}>Where the levels come from</button>
    </div>
  );
}

const WhatIsIn = () => (
  <div style={card}>
    <H2>What's in it</H2>
    {["A", "B"].map((s) => (
      <div key={s} style={{ marginTop: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 700 }}>Session {s}</div>
        <div style={{ ...small, fontSize: 14 }}>{EXAM_TESTS.filter((t) => t.session === s).map((t) => t.title).join(", ")}</div>
      </div>
    ))}
    <div style={{ ...small, marginTop: 10 }}>No one-rep maxes. Every lift is one set that stops with a rep to spare. You can skip any test.</div>
  </div>
);

function Results({ exam, number, body, go }) {
  const missing = missingAnswers(body);
  const rows = EXAM_TESTS.filter((t) => filled(exam.results[t.id])).map((t) => {
    const read = readResult(t.id, exam.results[t.id], body, exam);
    const prev = previousResult(t.id, body.exams, exam);
    const before = prev && readResult(t.id, prev.result, body, prev.exam);
    return { t, read, before };
  });
  const scored = rows.filter((r) => r.read.scored);
  const plain = rows.filter((r) => !r.read.scored);
  const good = scored.filter((r) => r.read.scored.level >= 3).length;
  if (!rows.length) return null;
  return (
    <>
      {scored.length > 0 && (
        <div style={card}>
          <H2>{good} of {scored.length} at Intermediate or better</H2>
          <div style={small}>Exam {number}.{rows.some((r) => r.before?.scored) ? " Solid dot: now. Open dot: the exam before." : ""} Tap a test for who it compares you with.</div>
          {scored.map(({ t, read, before }) => (
            <button key={t.id} onClick={() => go({ kind: "test", exam: exam.id, test: t.id, back: null })} style={{ ...rowStyle, display: "block", borderTop: "none", padding: "10px 0 4px" }}>
              <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontSize: 14.5, fontWeight: 650 }}>{t.dimension}</span>
                <span style={small}>{t.title} {t.kind === "lift" ? `${read.scored.score.toFixed(2)}×` : t.kind === "walk" ? read.detail : read.text}</span>
              </span>
              <Ladder pos={read.scored.pos} old={before?.scored?.pos} />
              <span style={{ display: "block", fontSize: 12.5, fontWeight: 650 }}>{levelName(read.scored)}{read.detail === "On knees" ? " · on knees" : ""}</span>
            </button>
          ))}
        </div>
      )}
      {plain.length > 0 && (
        <div style={card}>
          <H2>{scored.length ? "Balance, mobility and the rest" : `Exam ${number}`}</H2>
          {!scored.length && missing.length > 0 && <button onClick={() => go({ kind: "about" })} style={{ ...softButton, margin: "8px 0" }}>Set up my levels</button>}
          {plain.map(({ t, read, before }, i) => (
            <button key={t.id} onClick={() => go({ kind: "test", exam: exam.id, test: t.id, back: null })} style={{ ...rowStyle, ...(i === 0 && { borderTop: "none" }) }}>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: 650 }}>{t.title}</span>
                <span style={{ ...small, display: "block" }}>{[read.text, read.detail, before && `Before: ${before.text}`].filter(Boolean).join(". ")}</span>
              </span>
              {read.status && <Status>{read.status}</Status>}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

const Grid = ({ exams, body }) => {
  const cell = (t, e) => {
    const r = e.results[t.id];
    if (!filled(r)) return { text: "–" };
    const read = readResult(t.id, r, body, e);
    const level = read.scored?.level;
    const text = t.kind === "lift" && read.scored ? `${read.scored.score.toFixed(2)}×` : t.kind === "walk" && read.scored ? read.scored.score.toFixed(0) : read.text.replace(/ (reps?|of 10|hang)$/, "");
    return { text, level };
  };
  return (
    <div style={card}>
      <H2>Exam history</H2>
      <table style={{ borderCollapse: "separate", borderSpacing: 2, width: "100%", fontSize: 12.5, tableLayout: "fixed" }}>
        <thead><tr><th style={{ width: "32%" }} />{exams.map((e) => <th key={e.id} style={{ ...small, fontWeight: 600, fontSize: 12 }}>{day(e.started)}</th>)}</tr></thead>
        <tbody>
          {EXAM_TESTS.map((t) => (
            <tr key={t.id}>
              <td style={{ fontWeight: 600, padding: "7px 0" }}>{t.title}</td>
              {exams.map((e) => {
                const { text, level } = cell(t, e);
                return <td key={e.id} aria-label={level === undefined ? text : `${text}, ${LEVEL_NAMES[level]}`} style={{ textAlign: "center", padding: "7px 1px", borderRadius: 6, fontFamily: MONO, background: level === undefined ? C.surface2 : LEVEL_COLORS[level], color: level >= 3 ? "#fff" : C.ink }}>{text}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ ...small, marginTop: 6 }}>Darker blue is a higher level. Gray has no level. Cardio is the estimated VO2 max.</div>
    </div>
  );
};
