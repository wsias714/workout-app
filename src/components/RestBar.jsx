import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { C, MONO } from "../lib/theme";
import { restLeft } from "../lib/restTimer.ts";

const btn = { background: C.surface2, border: `1px solid ${C.line}`, color: C.muted, borderRadius: 10, padding: "6px 8px", fontSize: 12, cursor: "pointer" };

// Ticks on its own, so counting down never re-renders the screen behind it.
export default function RestBar({ rest, onExtend, onStop }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => (restLeft(rest, Date.now()) > 0 ? tick((n) => n + 1) : onStop()), 250);
    return () => clearInterval(t);
  }, [rest]);
  const left = restLeft(rest, Date.now());
  return (
    <div style={{ background: C.surface2, border: `1px solid ${C.line}`, borderRadius: 14, padding: "10px 14px", display: "flex", alignItems: "center", gap: 12 }}>
      <Clock size={18} color={C.cyan} />
      <div style={{ fontFamily: MONO, fontSize: 20, color: C.ink, fontVariantNumeric: "tabular-nums", minWidth: 56 }}>
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </div>
      <div style={{ flex: 1, height: 4, background: C.line, borderRadius: 4, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${(left / rest.total) * 100}%`, background: C.cyan }} />
      </div>
      <button onClick={onExtend} style={btn}>+30</button>
      <button onClick={onStop} style={btn}>Skip</button>
    </div>
  );
}
