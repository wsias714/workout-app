import React, { useEffect, useRef, useState } from "react";
import { C, MONO } from "../lib/theme";

export const numBox = {
  textAlign: "center", fontSize: 22, fontWeight: 700, fontFamily: MONO, borderRadius: 10, height: 46,
  padding: "0 2px", outline: "none", width: "100%", boxSizing: "border-box", minWidth: 0,
  color: C.ink, background: C.bg, border: `1.5px solid ${C.amberDim}`,
};
export const stepBtn = {
  height: 44, minWidth: 44, borderRadius: 12, border: `1px solid ${C.line}`, background: C.surface2, color: C.ink,
  display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0, touchAction: "manipulation",
};
/** iOS leaves a field focused (keyboard up) when a button is tapped. */
export const closeKeyboard = () => document.activeElement?.blur?.();

/* A number you tap to select all of it, so typing replaces it. Text, not type=number: iOS can't select a number field.
   Every keystroke is passed on, so nothing is lost if the app closes; clearing the box changes nothing until a digit follows. */
export default function NumInput({ value, onChange, decimal = false, onFocus, onBlur, style, label }) {
  const [draft, setDraft] = useState(null);
  const sent = useRef(value);
  useEffect(() => {
    if (value !== sent.current) setDraft(null); // changed by a button, not by typing
    sent.current = value;
  }, [value]);
  const selectAll = (e) => e.target.setSelectionRange(0, e.target.value.length);
  return (
    <input
      type="text" inputMode={decimal ? "decimal" : "numeric"} aria-label={label} autoComplete="off" maxLength={decimal ? 6 : 3}
      value={draft ?? String(value ?? 0)}
      onFocus={(e) => { selectAll(e); onFocus?.(); }}
      onClick={selectAll}
      onBlur={() => { setDraft(null); onBlur?.(); }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      onChange={(e) => {
        const t = e.target.value.replace(",", ".").replace(decimal ? /[^\d.]/g : /\D/g, "");
        setDraft(t);
        const n = parseFloat(t);
        if (!isNaN(n) && n !== sent.current) { sent.current = n; onChange(n); }
      }}
      style={{ ...numBox, ...style }}
    />
  );
}
