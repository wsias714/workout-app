import React, { useState } from "react";
import { Trash2 } from "lucide-react";
import { C, MONO } from "../../lib/theme";
import { deleteWeight, localDay, logWeight, saveProfile } from "../../lib/bodyMeta.ts";
import { fmtDate } from "../../lib/helpers";
import { Back, Choice, H2, Title, button, card, linkButton, rowStyle, small, softButton } from "./ui";

const LIMITS = { lb: [60, 700], kg: [27, 320] };
const field = { width: "100%", boxSizing: "border-box", minHeight: 48, border: "1.5px solid #D5D2C8", borderRadius: 12, padding: "0 12px", fontSize: 16, color: C.ink, background: C.surface };
const label = { fontSize: 13, fontWeight: 700, display: "block", margin: "16px 0 6px", color: C.ink };

/** The only place that asks for body weight, birth year and table. Nothing is chosen in advance. */
export default function AboutYou({ body, setMeta, go }) {
  const p = body.profile;
  const [weight, setWeight] = useState("");
  const [date, setDate] = useState(() => localDay(Date.now()));
  const [year, setYear] = useState(p?.birthYear ? String(p.birthYear) : "");
  const [error, setError] = useState("");
  const [all, setAll] = useState(false);
  const today = localDay(Date.now());
  const save = (patch) => setMeta((m) => saveProfile(m, patch, Date.now()));

  const addWeight = () => {
    const w = parseFloat(weight);
    const [lo, hi] = LIMITS[body.unit];
    if (!(w >= lo && w <= hi)) { setError(`Enter a weight between ${lo} and ${hi} ${body.unit}.`); return false; }
    if (!date || date > today) { setError("Pick a date up to today."); return false; }
    setMeta((m) => logWeight(m, { date, weight: +w.toFixed(1), unit: body.unit }, Date.now()));
    setWeight("");
    setDate(today);
    setError("");
    return true;
  };
  const saveYear = () => {
    if (year === String(p?.birthYear ?? "")) return true;
    const y = Number(year);
    const now = new Date().getFullYear();
    if (!(Number.isInteger(y) && y >= now - 100 && y <= now - 13)) { setError("Enter a four-digit birth year."); return false; }
    save({ birthYear: y });
    setError("");
    return true;
  };
  const done = () => {
    if (weight && !addWeight()) return;
    if (year && !saveYear()) return;
    go(null);
  };

  const log = [...body.bodyweight].reverse();
  return (
    <div style={{ color: C.ink }}>
      <Back label="Coach" onClick={() => go(null)} />
      <Title>About you</Title>
      <div style={{ ...small, marginBottom: 12 }}>Used only to pick the right standards. Kept on this phone and, if you use sync, in your own Dropbox.</div>
      <div style={card}>
        <label style={{ ...label, marginTop: 0 }} htmlFor="bw">Body weight ({body.unit})</label>
        <div style={{ display: "flex", gap: 8 }}>
          <input id="bw" value={weight} inputMode="decimal" onChange={(e) => { setWeight(e.target.value.replace(",", ".").replace(/[^\d.]/g, "")); setError(""); }} style={{ ...field, flex: 1, minWidth: 0 }} />
          <input type="date" aria-label="Weigh-in date" value={date} max={today} onChange={(e) => setDate(e.target.value)} style={{ ...field, flex: 1.2, minWidth: 0 }} />
        </div>
        {weight && <button onClick={addWeight} style={{ ...softButton, marginTop: 8 }}>Log this weight</button>}

        <label style={label} htmlFor="year">Birth year</label>
        <input id="year" value={year} inputMode="numeric" maxLength={4} onChange={(e) => { setYear(e.target.value.replace(/\D/g, "")); setError(""); }} onBlur={() => year && saveYear()} style={field} />

        <span style={label}>Compare me with</span>
        <Choice label="Compare me with" value={p?.table} onChange={(table) => save({ table })} options={[["m", "Men's table"], ["w", "Women's table"]]} />

        <span style={label}>Levels are for</span>
        <Choice label="Levels are for" value={p?.compare ?? "age"} onChange={(compare) => save({ compare })} options={[["age", "My age"], ["peak", "Peak age, 25 to 40"]]} />
      </div>
      {error && <div role="alert" style={{ color: C.bad, fontSize: 14, fontWeight: 600, margin: "0 0 10px" }}>{error}</div>}
      <button onClick={done} style={button}>Show my levels</button>
      <div style={{ ...small, textAlign: "center", margin: "10px 0 16px" }}>You can leave anything blank. Muscles then show your own trend instead of a level.</div>

      {log.length > 0 && (
        <div style={card}>
          <H2>Body weight log</H2>
          {(all ? log : log.slice(0, 6)).map((b, i) => (
            <div key={b.id} style={{ ...rowStyle, cursor: "default", padding: "2px 0", ...(i === 0 && { borderTop: "none" }) }}>
              <span style={{ flex: 1 }}>{fmtDate(b.date + "T12:00:00")}</span>
              <b style={{ fontFamily: MONO }}>{b.weight} {b.unit}</b>
              <button aria-label={`Delete ${fmtDate(b.date + "T12:00:00")}`} onClick={() => window.confirm(`Delete the weigh-in from ${fmtDate(b.date + "T12:00:00")}?`) && setMeta((m) => deleteWeight(m, b.id, Date.now()))}
                style={{ ...linkButton, width: 44, color: C.muted, display: "grid", placeItems: "center" }}><Trash2 size={17} /></button>
            </div>
          ))}
          {log.length > 6 && <button onClick={() => setAll(!all)} style={{ ...linkButton, width: "100%" }}>{all ? "Show fewer" : `Show all ${log.length}`}</button>}
        </div>
      )}
    </div>
  );
}
