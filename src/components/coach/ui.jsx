import React from "react";
import { ChevronLeft, Minus, Plus } from "lucide-react";
import { C, MONO } from "../../lib/theme";
import { LEVEL_NAMES } from "../../lib/standards.ts";

/* One blue ramp, light to dark. No red or green: a level is not a verdict. The name is always written beside the color. */
export const LEVEL_COLORS = ["#F0EFEA", "#8FB0F5", "#5B87EC", "#2F60D6", "#1B429F", "#0C1F5C"];
export const MUTED = "#5C616B"; // readable at small sizes on white and on the page background
export const LINK = "#1D4FC4";
const HATCH = "repeating-linear-gradient(45deg,#A9ADB5 0 1.5px,#F4F3EF 1.5px 4px)";

export const card = { background: C.surface, border: `1px solid ${C.line}`, borderRadius: 16, padding: 14, boxShadow: C.shadow, marginBottom: 12 };
export const small = { fontSize: 12.5, lineHeight: 1.45, color: MUTED };
export const rowStyle = {
  width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "10px 0", minHeight: 52, textAlign: "left",
  background: "none", border: "none", borderTop: `1px solid ${C.line}`, color: C.ink, font: "inherit", cursor: "pointer",
};
export const button = {
  width: "100%", border: "none", borderRadius: 14, background: C.amber, color: C.onAccent, fontSize: 16, fontWeight: 700, padding: 14, minHeight: 48, cursor: "pointer",
};
export const softButton = { ...button, background: C.amberDim, color: LINK };
export const linkButton = { background: "none", border: "none", color: LINK, fontSize: 14, fontWeight: 700, padding: "0 4px", minHeight: 44, cursor: "pointer" };

export const H2 = ({ children, style }) => <h2 style={{ fontSize: 16, margin: "0 0 4px", color: C.ink, ...style }}>{children}</h2>;

/** Title for the Coach tab. The right side is left free: the sync and settings buttons sit there. */
export const Title = ({ children }) => (
  <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.5, color: C.ink, margin: "0 0 12px", paddingRight: 130, lineHeight: 1.25 }}>{children}</h1>
);
export const Back = ({ onClick, label }) => (
  <button onClick={onClick} style={{ ...linkButton, display: "inline-flex", alignItems: "center", gap: 2, padding: "0 12px 0 0", marginTop: -8 }}>
    <ChevronLeft size={20} /> {label}
  </button>
);

export const Choice = ({ options, value, onChange, label }) => (
  <div role="group" aria-label={label} style={{ display: "flex", gap: 8 }}>
    {options.map(([id, text]) => {
      const on = value === id;
      return (
        <button key={id} aria-pressed={on} onClick={() => onChange(id)}
          style={{ flex: 1, minHeight: 46, borderRadius: 12, padding: "8px 4px", fontSize: 14, fontWeight: 650, cursor: "pointer", border: `1.5px solid ${on ? C.amber : "#D5D2C8"}`, background: on ? C.amberDim : C.surface, color: on ? LINK : C.ink }}>
          {text}
        </button>
      );
    })}
  </div>
);

export const Segments = ({ options, value, onChange }) => (
  <div role="tablist" style={{ display: "flex", background: "#E8E6DF", borderRadius: 12, padding: 3, marginBottom: 12 }}>
    {options.map(([id, text]) => {
      const on = value === id;
      return (
        <button key={id} role="tab" aria-selected={on} onClick={() => onChange(id)}
          style={{ flex: 1, minHeight: 44, border: "none", borderRadius: 10, fontSize: 14, fontWeight: 650, cursor: "pointer", background: on ? C.surface : "transparent", color: on ? C.ink : MUTED, boxShadow: on ? "0 1px 3px #0002" : "none" }}>
          {text}
        </button>
      );
    })}
  </div>
);

export const Swatch = ({ level, dim }) => (
  <span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: 4, flex: "none", border: "1px solid #0002", background: level === undefined ? HATCH : LEVEL_COLORS[level], opacity: dim ? 0.45 : 1 }} />
);

/** Five steps, Beginner to Elite. Solid dot: now. Open dot: the exam before. */
export const Ladder = ({ pos, old, names }) => {
  const at = (p) => `${Math.min(98, Math.max(2, p * 20))}%`;
  const dot = { position: "absolute", top: "50%", borderRadius: "50%", transform: "translate(-50%,-50%)" };
  return (
    <div aria-hidden="true">
      <div style={{ position: "relative", display: "flex", gap: 2, margin: "10px 0 6px" }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} style={{ flex: 1, height: 10, background: "#E8E6DF", borderRadius: i === 0 ? "5px 0 0 5px" : i === 4 ? "0 5px 5px 0" : 0 }} />
        ))}
        {old !== undefined && <span style={{ ...dot, left: at(old), width: 12, height: 12, background: C.surface, border: "2px solid #777C86", boxSizing: "border-box" }} />}
        <span style={{ ...dot, left: at(pos), width: 16, height: 16, background: C.ink, border: "2px solid #fff", boxSizing: "border-box" }} />
      </div>
      {names && (
        <div style={{ display: "flex", fontSize: 10.5, color: MUTED, textAlign: "center" }}>
          {LEVEL_NAMES.slice(1).map((n, i) => <span key={n} style={{ flex: 1, ...(i === Math.min(4, Math.floor(pos)) && pos > 0 ? { color: C.ink, fontWeight: 800 } : null) }}>{n}</span>)}
        </div>
      )}
    </div>
  );
};

/** A number you can type or step. The value is text, so it can be empty: nothing is filled in for you. */
export const NumberField = ({ label, value, onChange, step = 1, min = 0, max = 9999, start = min, suffix }) => {
  const n = parseFloat(value);
  const move = (d) => onChange(String(+Math.min(max, Math.max(min, isNaN(n) ? start : n + d)).toFixed(2)));
  const b = { width: 44, height: 48, flex: "none", border: "none", background: "none", color: C.ink, display: "grid", placeItems: "center", cursor: "pointer", padding: 0 };
  return (
    <label style={{ flex: 1, minWidth: 0, display: "block" }}>
      <span style={{ ...small, display: "block", textAlign: "center", marginBottom: 4 }}>{label}{suffix ? ` (${suffix})` : ""}</span>
      <span style={{ display: "flex", alignItems: "center", background: C.surface2, borderRadius: 14 }}>
        <button type="button" style={b} onClick={() => move(-step)} aria-label={`${label} down`}><Minus size={18} /></button>
        <input value={value} inputMode="decimal" onChange={(e) => onChange(e.target.value.replace(",", ".").replace(/[^\d.]/g, ""))}
          onFocus={(e) => e.target.select()} placeholder="–" aria-label={label}
          style={{ flex: 1, minWidth: 0, width: "100%", textAlign: "center", border: "none", background: "none", outlineColor: C.amber, fontFamily: MONO, fontSize: 22, fontWeight: 700, color: C.ink, height: 48, padding: 0 }} />
        <button type="button" style={b} onClick={() => move(step)} aria-label={`${label} up`}><Plus size={18} /></button>
      </span>
    </label>
  );
};

/** One line over time, first and last values labelled, with an optional goal line. */
export const TrendLine = ({ points, goal, goalLabel, format }) => {
  if (points.length < 2) return <div style={{ ...small, padding: "8px 0" }}>{points.length ? "One session so far. A line shows from the second one." : "Nothing in the last 12 weeks."}</div>;
  const W = 330, top = 30, bottom = 118;
  const vals = [...points.map((p) => p.value), ...(goal ? [goal] : [])];
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const t = points.map((p) => new Date(p.date).getTime());
  const x = (i) => 8 + ((t[i] - t[0]) / (t[t.length - 1] - t[0] || 1)) * (W - 24);
  const y = (v) => bottom - ((v - lo) / span) * (bottom - top);
  const last = points.length - 1;
  const month = (iso) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const beside = (v) => (y(v) > 52 ? y(v) - 12 : y(v) + 22);
  return (
    <svg viewBox={`0 0 ${W} 146`} width="100%" role="img" aria-label={`From ${format(points[0].value)} to ${format(points[last].value)}`} style={{ display: "block", marginTop: 6 }}>
      <line x1="0" x2={W} y1="126" y2="126" stroke={C.line} />
      {goal ? <><line x1="0" x2={W} y1={y(goal)} y2={y(goal)} stroke={LINK} strokeDasharray="4 4" /><text x="0" y={y(goal) - 7} fontSize="12" fill={MUTED}>{goalLabel}</text></> : null}
      <polyline fill="none" stroke={LINK} strokeWidth="2" strokeLinejoin="round" points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} />
      <circle cx={x(last)} cy={y(points[last].value)} r="5" fill={LINK} stroke="#fff" strokeWidth="2" />
      <text x="4" y={beside(points[0].value)} fontSize="12" fill={MUTED}>{format(points[0].value)}</text>
      <text x={W} y={beside(points[last].value)} fontSize="13" fontWeight="700" fill={C.ink} textAnchor="end">{format(points[last].value)}</text>
      <text x="0" y="142" fontSize="12" fill={MUTED}>{month(points[0].date)}</text>
      <text x={W} y="142" fontSize="12" fill={MUTED} textAnchor="end">{month(points[last].date)}</text>
    </svg>
  );
};
