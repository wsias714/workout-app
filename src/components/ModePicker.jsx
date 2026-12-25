import React from "react";
import { C } from "../lib/theme";

const LABELS = { same: "Same", weight: "+ Weight", reps: "+ Reps", lighter: "Lighter" };
export const modeLabel = { same: "Same as last time", weight: "More weight", reps: "More reps", lighter: "Lighter" };

/** A row of start choices. `current` is what the unchecked sets match now, null once they were changed by hand. */
export default function ModePicker({ modes, current, onPick, disabled = [] }) {
  return (
    <div style={{ display: "flex", gap: 6 }}>
      {modes.map((m) => {
        const on = current === m;
        const off = disabled.includes(m);
        return (
          <button
            key={m} onClick={() => onPick(m)} disabled={off} aria-pressed={on} aria-label={modeLabel[m]}
            style={{
              flex: 1, height: 44, padding: 0, borderRadius: 11, fontSize: 13, fontWeight: 700, whiteSpace: "nowrap",
              border: `1px solid ${on ? C.amber : C.line}`, background: on ? C.amberDim : C.surface,
              color: on ? C.amber : C.ink, opacity: off ? 0.4 : 1, cursor: off ? "default" : "pointer", touchAction: "manipulation",
            }}
          >
            {LABELS[m]}
          </button>
        );
      })}
    </div>
  );
}
