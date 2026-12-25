import React, { useEffect } from "react";
import { Check } from "lucide-react";
import { C, MONO } from "../../lib/theme";
import { EXAM_TESTS, fillFromLog, filled, openExam, readResult } from "../../lib/exam.ts";
import { updateExam } from "../../lib/bodyMeta.ts";
import { fmtShort } from "../../lib/helpers";
import { Back, H2, LINK, MUTED, Title, button, card, rowStyle, small } from "./ui";

/** The checklist for one session, or for the whole exam when no session is given. */
export default function ExamSession({ exam, session, workouts, body, setMeta, go }) {
  const tests = EXAM_TESTS.filter((t) => !session || t.session === session);
  const next = tests.find((t) => !filled(exam.results[t.id]));
  const isOpen = openExam([exam], body.now) === exam;

  /* sets logged since the exam started fill the tests still empty */
  useEffect(() => {
    if (!isOpen) return;
    const now = Date.now();
    if (fillFromLog(exam, workouts, body.unit, now) !== exam) setMeta((m) => updateExam(m, exam.id, (e) => fillFromLog(e, workouts, body.unit, now)));
  }, [exam, isOpen, workouts, body.unit, setMeta]);

  const openTest = (id) => go({ kind: "test", exam: exam.id, test: id, session, back: "session" });
  return (
    <div style={{ color: C.ink }}>
      <Back label="Exam" onClick={() => go(null)} />
      <Title>{session ? `Session ${session}` : "All tests"}</Title>
      <div style={{ ...small, fontSize: 13.5, marginBottom: 12 }}>
        {isOpen ? "Same order every time, so exams compare. Rest about 3 minutes between lifts. Each test saves on its own." : `From ${fmtShort(exam.started)}. Tap a test to correct it.`}
      </div>
      <div style={card}>
        {tests.map((t, i) => {
          const r = exam.results[t.id];
          const has = filled(r);
          const read = has && readResult(t.id, r, body, exam);
          const up = isOpen && t === next;
          return (
            <button key={t.id} onClick={() => openTest(t.id)} style={{ ...rowStyle, minHeight: 64, ...(i === 0 && { borderTop: "none" }) }}>
              <span style={{ width: 28, height: 28, borderRadius: "50%", flex: "none", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13, background: has ? C.good : up ? C.amber : "#E8E6DF", color: has || up ? "#fff" : C.ink }}>
                {has ? <Check size={16} aria-label="done" /> : i + 1}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: 650 }}>{t.title}</span>
                <span style={{ ...small, display: "block" }}>{has && r.src === "log" ? `From your workout on ${fmtShort(r.date)}` : t.short}</span>
              </span>
              {has ? (
                <span style={{ textAlign: "right" }}>
                  <span style={{ display: "block", fontFamily: MONO, fontWeight: 700, fontSize: 14.5, whiteSpace: "nowrap" }}>{read.text}</span>
                  {r.src === "log" && <span style={{ fontSize: 12.5, fontWeight: 700, color: LINK }}>Redo</span>}
                </span>
              ) : <span style={{ fontSize: 13.5, fontWeight: up ? 700 : 500, color: up ? LINK : MUTED }}>{up ? "Up next" : "Not done"}</span>}
            </button>
          );
        })}
      </div>
      <div style={card}>
        <H2>Stop the exam if</H2>
        <div style={{ ...small, fontSize: 13.5 }}>you feel chest pain, dizziness or sharp joint pain. Skipping a test is fine; the rest still counts.</div>
      </div>
      {next && isOpen ? <button onClick={() => openTest(next.id)} style={button}>Continue: {next.title}</button> : <button onClick={() => go(null)} style={button}>See results</button>}
    </div>
  );
}
