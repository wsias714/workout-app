import React, { useMemo, useState } from "react";
import { C, MONO } from "../../lib/theme";
import { TESTS, closest, isWeightOld, levelName, missingAnswers, muscleTrend, trendWord, weightNear, ageOn } from "../../lib/levels.ts";
import { MUSCLES, MUSCLE_NAMES, setsByMuscle } from "../../lib/muscles.ts";
import { LEVEL_NAMES } from "../../lib/standards.ts";
import { saveProfile } from "../../lib/bodyMeta.ts";
import { fmtShort } from "../../lib/helpers";
import BodyFigure from "./BodyFigure";
import { Choice, H2, MUTED, Swatch, button, card, linkButton, rowStyle, small } from "./ui";

const WEEKS = 4;
const SHOWN = 6;
let showAll = false; // kept while the app is open: opening a muscle leaves this page
export const num = (x) => +x.toFixed(1);

/** One line on what stands behind a muscle's level. */
export const evidence = (s) =>
  TESTS[s.test].kind === "lift" ? `${TESTS[s.test].label.toLowerCase()} ${s.scored.score.toFixed(2)}×`
    : s.test === "grip" ? `grip ${num(s.mark.value)} kg`
    : s.test === "plank" ? `plank ${Math.round(s.mark.value)} s`
    : `${s.mark.value} ${TESTS[s.test].label.toLowerCase()}`;

export default function BodyTab({ workouts, body, statuses, workOpts, setMeta, go }) {
  const [all, setAll] = useState(showAll);
  const missing = missingAnswers(body);
  const weight = weightNear(body.bodyweight, body.now, body.unit);
  const p = body.profile;
  const leveled = MUSCLES.filter((m) => statuses[m].scored);

  const week = useMemo(() => setsByMuscle(workouts, body.now - WEEKS * 7 * 86400000, workOpts).muscles, [workouts, body.now, workOpts]);
  const trends = useMemo(() => Object.fromEntries(MUSCLES.map((m) => [m, muscleTrend(workouts, m, body.now, workOpts)])), [workouts, body.now, workOpts]);
  const unmapped = useMemo(() => setsByMuscle(workouts, 0, workOpts).unmapped, [workouts, workOpts]);
  const near = closest(statuses);
  const order = [...leveled, ...MUSCLES.filter((m) => !statuses[m].scored)];

  const line = (m) => {
    const s = statuses[m];
    if (s.scored) return `${levelName(s.scored)} · ${evidence(s)}${s.stale ? ` · last tested ${fmtShort(s.mark.date)}` : ""}`;
    const t = trends[m];
    return `Trend only · ${!t ? "nothing in the last 12 weeks" : t.pct === null ? `${t.exercise}, too new to compare` : `${t.exercise} ${trendWord(t.pct)}`}`;
  };

  return (
    <div>
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <H2 style={{ margin: 0 }}>Strength for your size</H2>
          {missing.length < 3 && (
            <button onClick={() => go({ kind: "about" })} style={{ border: "none", background: C.surface2, color: MUTED, borderRadius: 99, padding: "0 12px", minHeight: 36, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
              {[weight && `${num(weight.weight)} ${body.unit}`, p?.birthYear && ageOn(p, body.now), p?.table && (p.table === "m" ? "men's" : "women's")].filter(Boolean).join(" · ")}
            </button>
          )}
        </div>
        {missing.length > 0 && (
          <div style={{ background: C.amberDim, borderRadius: 12, padding: 12, marginTop: 10 }}>
            <div style={{ fontSize: 14, lineHeight: 1.45, color: C.ink, marginBottom: 10 }}>
              To color the map with strength levels, add your {missing.join(missing.length === 2 ? " and " : ", ")}. Until then it shows only your own trends.
            </div>
            <button onClick={() => go({ kind: "about" })} style={button}>Set up my levels</button>
          </div>
        )}
        {weight && isWeightOld(weight) && (
          <button onClick={() => go({ kind: "about" })} style={{ ...linkButton, textAlign: "left" }}>Your last weigh-in is {weight.daysOff} days old. Update it</button>
        )}
        <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 8 }}>
          {["front", "back"].map((side) => (
            <div key={side} style={{ flex: 1, maxWidth: 180, textAlign: "center" }}>
              <BodyFigure id={side} side={side} statuses={statuses} onSelect={(m) => go({ kind: "muscle", id: m })} />
              <div style={small}>{side === "front" ? "Front" : "Back"}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "7px 4px", fontSize: 12, marginTop: 10, color: C.ink }}>
          {[1, 2, 3, 4, 5, undefined].map((l) => (
            <span key={String(l)} style={{ display: "flex", alignItems: "center", gap: 6 }}><Swatch level={l} />{l ? LEVEL_NAMES[l] : "Trend only"}</span>
          ))}
        </div>
        {leveled.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <Choice label="Compare with" value={p?.compare ?? "age"} onChange={(compare) => setMeta((m) => saveProfile(m, { compare }, Date.now()))}
              options={[["age", "People my age"], ["peak", "Peak age, 25 to 40"]]} />
          </div>
        )}
        <div style={{ ...small, marginTop: 10 }}>
          {leveled.length > 0 && "Most levels compare you with people who log their lifts online. "}Tap a muscle.
        </div>
        <button onClick={() => go({ kind: "sources" })} style={{ ...linkButton, fontSize: 13, padding: 0, marginBottom: -8 }}>Where the levels come from</button>
      </div>

      {near.length > 0 && (
        <div style={card}>
          <H2>Closest to a level up</H2>
          {near.map(({ status: s, muscles, target: t }, i) => {
            const rep = TESTS[s.test].kind === "reps";
            const set = rep ? null : t.longTerm ? t.step : t.sets[0];
            const gap = rep ? `${Math.ceil(t.gap)} more to ${LEVEL_NAMES[t.level]}` : `${Math.max(1, Math.ceil(t.gap))} ${body.unit} to ${LEVEL_NAMES[t.level]}`;
            return (
              <button key={s.test} onClick={() => go({ kind: "muscle", id: muscles[0] })} style={{ ...rowStyle, ...(i === 0 && { borderTop: "none" }) }}>
                <Swatch level={s.scored.level} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 15, fontWeight: 650 }}>{muscles.map((m, k) => (k ? MUSCLE_NAMES[m].toLowerCase() : MUSCLE_NAMES[m])).join(", ")}</span>
                  <span style={{ ...small, display: "block" }}>{TESTS[s.test].label} · {gap}</span>
                </span>
                <span style={{ textAlign: "right" }}>
                  <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 15, whiteSpace: "nowrap" }}>{rep ? `${t.value} reps` : `${set.weight} × ${set.reps}`}</span>
                  {t.longTerm && !rep && <span style={{ ...small, display: "block", fontSize: 11.5 }}>next step</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div style={card}>
        <H2>All muscles</H2>
        <div style={small}>Sets a week over the last {WEEKS} weeks. A lift that only helps a muscle counts as half a set.</div>
        {(all ? order : order.slice(0, SHOWN)).map((m, i) => (
          <button key={m} onClick={() => go({ kind: "muscle", id: m })} style={{ ...rowStyle, ...(i === 0 && { borderTop: "none" }) }}>
            <Swatch level={statuses[m].scored?.level} dim={statuses[m].stale} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 15, fontWeight: 650 }}>{MUSCLE_NAMES[m]}</span>
              <span style={{ ...small, display: "block" }}>{line(m)}</span>
            </span>
            <span style={{ ...small, whiteSpace: "nowrap" }}>{num(week[m].total / WEEKS)} sets/wk</span>
          </button>
        ))}
        <button onClick={() => { showAll = !all; setAll(showAll); }} style={{ ...linkButton, width: "100%", borderTop: `1px solid ${C.line}` }}>{all ? "Show fewer" : `Show all ${MUSCLES.length}`}</button>
      </div>

      {unmapped.length > 0 && (
        <div style={card}>
          <H2>Sort {unmapped.length === 1 ? "this exercise" : "these exercises"}</H2>
          <div style={{ ...small, marginBottom: 6 }}>The app can't tell which muscle {unmapped.length === 1 ? "it trains" : "these train"}, so {unmapped.length === 1 ? "it isn't" : "they aren't"} counted yet.</div>
          {unmapped.map((name) => (
            <label key={name} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0", fontSize: 14, color: C.ink }}>
              <span style={{ flex: 1, minWidth: 0 }}>{name}</span>
              <select value="" onChange={(e) => { const muscle = e.target.value; setMeta((m) => saveProfile(m, { sorted: { ...m.profile?.sorted, [name]: muscle } }, Date.now())); }}
                style={{ minHeight: 44, maxWidth: 170, borderRadius: 10, border: `1px solid ${C.line}`, background: C.surface, color: C.ink, fontSize: 16, padding: "0 8px" }}>
                <option value="" disabled>Main muscle</option>
                {MUSCLES.map((m) => <option key={m} value={m}>{MUSCLE_NAMES[m]}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
