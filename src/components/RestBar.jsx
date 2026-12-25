import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { C, MONO } from "../lib/theme";
import { restLeft } from "../lib/restTimer.ts";

const btn = { background: C.surface2, border: `1px solid ${C.line}`, color: C.muted, borderRadius: 10, height: 44, minWidth: 48, padding: "0 10px", fontSize: 13, fontWeight: 600, cursor: "pointer" };

// Ticks on its own, so counting down never re-renders the screen behind it.
export default function RestBar({ rest, onExtend, onStop, onEnd }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => (restLeft(rest, Date.now()) > 0 ? tick((n) => n + 1) : onEnd()), 250);
    return () => clearInterval(t);
  }, [rest]);
  const left = restLeft(rest, Date.now());
  return (
    <div style={{ background: C.surface2, border: `1px solid ${C.line}`, borderRadius: 14, padding: "4px 6px 4px 14px", display: "flex", alignItems: "center", gap: 12 }}>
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

/** Shown in the bar's place when the countdown reaches zero, with a quick tint over the whole screen. No sound. */
export function RestOver({ onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      <style>{`
        @keyframes restTint { 0%, 50%, 100% { opacity: 0 } 20%, 70% { opacity: .45 } }
        @keyframes restPulse { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.03) } }
        @media (prefers-reduced-motion: reduce) { .rest-tint, .rest-over { animation: none !important } }
      `}</style>
      <div className="rest-tint" style={{ position: "fixed", inset: 0, background: C.cyan, opacity: 0, pointerEvents: "none", animation: "restTint 1.4s ease-in-out 1" }} />
      <button
        className="rest-over" role="status" onClick={onClose}
        style={{ position: "relative", width: "100%", height: 54, border: "none", borderRadius: 14, background: C.cyan, color: C.onAccent, fontSize: 18, fontWeight: 800, cursor: "pointer", animation: "restPulse .7s ease-in-out 4", boxShadow: "0 6px 20px rgba(0,0,0,.25)" }}
      >
        Rest over
      </button>
    </>
  );
}
