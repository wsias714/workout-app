import React, { useEffect, useRef, useState } from "react";
import { C, MONO } from "../../lib/theme";
import { allMarks, currentMark, levelName, missingAnswers } from "../../lib/levels.ts";
import { ONE_LEG_CAP, roundDownTo } from "../../lib/standards.ts";
import { clock, filled, readResult, testById } from "../../lib/exam.ts";
import { saveResultInLog } from "../../lib/examWorkout.ts";
import { fmtShort } from "../../lib/helpers";
import { Status } from "./ExamTab";
import { Back, Choice, H2, NumberField, Swatch, Title, button, card, linkButton, small, softButton } from "./ui";

/** A stopwatch on the clock, not on ticks, so a locked phone doesn't stop it. Keeps the screen on when the phone allows. */
function Stopwatch({ cap, onStop }) {
  const [from, setFrom] = useState(null);
  const [now, setNow] = useState(0);
  const lock = useRef(null);
  const stopRef = useRef(null);
  const elapsed = from ? Math.min(cap ?? Infinity, (now - from) / 1000) : 0;
  const stop = () => {
    const s = Math.min(cap ?? Infinity, (Date.now() - from) / 1000);
    setFrom(null);
    onStop(s);
  };
  stopRef.current = stop;
  useEffect(() => {
    if (!from) return;
    navigator.wakeLock?.request("screen").then((l) => { lock.current = l; }).catch(() => {});
    const t = setInterval(() => {
      setNow(Date.now());
      if (cap && Date.now() - from >= cap * 1000) stopRef.current();
    }, 200);
    return () => { clearInterval(t); lock.current?.release().catch(() => {}); lock.current = null; };
  }, [from, cap]);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
      <span role="timer" style={{ fontFamily: MONO, fontSize: 30, fontWeight: 700, minWidth: 104 }}>{clock(Math.floor(elapsed))}</span>
      <button onClick={from ? stop : () => { const t = Date.now(); setNow(t); setFrom(t); }} style={from ? { ...button, background: C.ink } : softButton}>{from ? "Stop" : "Start timer"}</button>
    </div>
  );
}

export default function ExamTest({ exam, id, workouts, body, setLib, onDone, back }) {
  const t = testById(id);
  const old = exam.results[id];
  const has = filled(old);
  const lift = t.kind === "lift";
  const women = body.profile?.table === "w";
  const str = (x) => (x === undefined || x === null ? "" : String(x));

  /* a sensible starting weight, from the best recent set */
  const best = lift ? currentMark(allMarks(workouts, body, id), body.now)?.mark : null;
  const goal = id === "deadlift" ? 5 : 8;
  const suggested = best ? roundDownTo(best.value / (1 + goal / 30), body.step) : null;

  const [value, setValue] = useState(has ? str(t.kind === "walk" ? Math.floor(old.value / 60) : old.value) : str(suggested));
  const [sec, setSec] = useState(has && t.kind === "walk" ? str(Math.round(old.value % 60)) : "");
  const [reps, setReps] = useState(has ? str(old.reps) : "");
  const [hr, setHr] = useState(has ? str(old.hr) : "");
  const [variant, setVariant] = useState(old?.variant ?? (t.kind === "grip" ? "dyno" : id === "pushups" && women ? "toes" : undefined));
  const [unit, setUnit] = useState(old?.unit ?? (lift ? body.unit : t.kind === "grip" ? "kg" : undefined));
  const [touched, setTouched] = useState(false);
  const edit = (set) => (v) => { set(v); setTouched(true); };

  const n = parseFloat(value);
  const hang = variant === "hang";
  const total = t.kind === "walk" ? (n || 0) * 60 + (parseFloat(sec) || 0) : n;
  const problem =
    lift ? (!(n > 0) ? "Enter a weight." : !(parseFloat(reps) >= 1) ? "Enter your reps." : parseFloat(reps) > 10 ? "Use a heavier weight: only sets of 1 to 10 reps can be scored." : "")
      : t.kind === "walk" ? (!(total >= 420 && total <= 2400) ? "Enter a time between 7 and 40 minutes." : hr && !(hr >= 50 && hr <= 230) ? "Check the heart rate." : "")
      : t.kind === "score" ? (!(n >= 0 && n <= 10) ? "Enter a score from 0 to 10." : "")
      : t.kind === "reps" ? (!(n >= 0) ? "Enter your reps. 0 counts." : "")
      : !(n > 0) ? (t.kind === "grip" && !hang ? "Enter your best squeeze." : "Enter your time.")
      : id === "oneleg" && n > ONE_LEG_CAP ? `This test stops at ${ONE_LEG_CAP} seconds.` : "";

  const result = {
    value: t.kind === "reps" ? Math.floor(n) : +(+total).toFixed(1), date: new Date().toISOString(), src: "exam",
    ...(lift && { reps: Math.floor(parseFloat(reps)) }),
    ...(unit && !hang && { unit }), ...(hang && { unit: "s" }),
    ...(t.kind === "walk" && { unit: "s", variant: "walk1mi", ...(hr && { hr: Math.round(+hr) }) }),
    ...(variant && t.kind !== "walk" && { variant }),
  };
  const live = !problem ? readResult(id, touched || !has ? result : old, body, exam) : null;
  const missing = missingAnswers(body);

  const save = () => { setLib((d) => saveResultInLog(d, exam.id, id, result, Date.now())); onDone(); };
  const clear = () => {
    if (!window.confirm(`Clear the ${t.title.toLowerCase()} result?`)) return;
    setLib((d) => saveResultInLog(d, exam.id, id, { value: null, date: new Date().toISOString(), src: "exam" }, Date.now()));
    onDone();
  };
  const row = { display: "flex", gap: 12 };

  return (
    <div style={{ color: C.ink }}>
      <Back label={back} onClick={onDone} />
      <Title>{t.title}</Title>
      {has && old.src === "log" && (
        <div style={{ ...small, fontSize: 13.5, marginBottom: 12 }}>Filled in from your workout on {fmtShort(old.date)}. Do the test and save to replace it, or go back to keep it.</div>
      )}
      <div style={card}>
        <H2>How to do it</H2>
        <ol style={{ margin: "6px 0 0", paddingLeft: 20, fontSize: 15, lineHeight: 1.45 }}>
          {t.steps.map((s) => <li key={s} style={{ marginBottom: 5 }}>{s}</li>)}
          {lift && <li>{suggested ? <>Load about <b style={{ fontFamily: MONO }}>{suggested} {body.unit}</b> for {goal}. That is worked out from your {best.weight} × {best.reps} on {fmtShort(best.date)}.</> : "No recent set to go by: start with the empty bar and add weight until 8 reps is hard."}</li>}
        </ol>
      </div>
      {t.safety && (
        <div style={{ ...card, background: "#FEF6E7", borderColor: "#F3DDAE", fontSize: 14, lineHeight: 1.45 }}><b>Safety.</b> {t.safety}</div>
      )}
      <div style={card}>
        {t.kind === "grip" && (
          <div style={{ marginBottom: 14 }}><Choice label="How" value={variant} onChange={(v) => { setVariant(v); setValue(""); setTouched(true); }} options={[["dyno", "Dynamometer"], ["hang", "Dead hang"]]} /></div>
        )}
        {id === "pushups" && women && (
          <div style={{ marginBottom: 14 }}><Choice label="How" value={variant} onChange={edit(setVariant)} options={[["toes", "Full push-ups"], ["knees", "On knees"]]} /></div>
        )}
        {(t.kind === "seconds" || t.kind === "walk" || hang) && (
          <Stopwatch key={variant} cap={id === "oneleg" ? ONE_LEG_CAP : undefined} onStop={(s) => {
            setTouched(true);
            if (t.kind === "walk") { const r = Math.round(s); setValue(String(Math.floor(r / 60))); setSec(String(r % 60)); }
            else setValue(String(Math.floor(id === "oneleg" ? Math.max(s, touched || has ? n || 0 : 0) : s)));
          }} />
        )}
        {lift && (
          <div style={row}>
            <NumberField label="Weight" suffix={unit} value={value} onChange={edit(setValue)} step={body.step} start={45} />
            <NumberField label="Reps" value={reps} onChange={edit(setReps)} min={1} max={30} start={t.reps[0]} />
          </div>
        )}
        {t.kind === "walk" && (
          <>
            <div style={row}>
              <NumberField label="Minutes" value={value} onChange={edit(setValue)} start={15} />
              <NumberField label="Seconds" value={sec} onChange={edit(setSec)} max={59} />
            </div>
            <div style={{ marginTop: 12 }}><NumberField label="Heart rate at the end" value={hr} onChange={edit(setHr)} start={120} max={230} /></div>
          </>
        )}
        {(t.kind === "seconds" || hang) && <NumberField label={id === "oneleg" ? "Best try, seconds" : "Seconds"} value={value} onChange={edit(setValue)} max={id === "oneleg" ? ONE_LEG_CAP : 3600} />}
        {t.kind === "score" && <NumberField label="Score out of 10" value={value} onChange={edit(setValue)} step={0.5} max={10} start={10} />}
        {t.kind === "reps" && <NumberField label="Reps" value={value} onChange={edit(setValue)} max={300} />}
        {t.kind === "grip" && !hang && (
          <>
            <NumberField label="Best hand" suffix={unit} value={value} onChange={edit(setValue)} start={unit === "lb" ? 80 : 35} />
            <div style={{ marginTop: 10 }}><Choice label="Unit" value={unit} onChange={edit(setUnit)} options={[["kg", "kg"], ["lb", "lb"]]} /></div>
          </>
        )}

        <div style={{ minHeight: 48, marginTop: 14, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          {live ? (
            <>
              <span>
                <span style={{ display: "block", fontSize: 20, fontWeight: 800 }}>{live.text}</span>
                <span style={{ ...small, display: "block" }}>{live.detail}</span>
              </span>
              {live.scored ? <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}><Swatch level={live.scored.level} />{levelName(live.scored)}</span>
                : live.status ? <Status>{live.status}</Status> : null}
            </>
          ) : <span style={{ ...small, fontSize: 13.5 }}>{problem}</span>}
        </div>
        {t.kind === "walk" && live && !hr && <div style={small}>Add your heart rate to score it.</div>}
        {live && !live.scored && !live.status && !hang && missing.length > 0 && <div style={small}>Fill in About you on the Body page to see a level.</div>}
      </div>
      <button onClick={save} disabled={!!problem} style={{ ...button, opacity: problem ? 0.45 : 1 }}>Save result</button>
      {has && <button onClick={clear} style={{ ...linkButton, width: "100%", color: C.bad, marginTop: 4 }}>Clear this result</button>}
      <div style={{ ...small, margin: "12px 0" }}>{t.crowd}</div>
      {(lift || (t.kind === "reps" && variant !== "knees")) && (
        <div style={{ ...small, marginBottom: 12 }}>
          {exam.finished ? "This exam is finished: a correction here also updates its workout in History, unless you changed or deleted that workout."
            : "When you finish the exam, the lifts you did in it are saved to History as one workout. Your next workout still starts from your last normal one."}
        </div>
      )}
    </div>
  );
}
