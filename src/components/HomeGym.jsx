import React, { useState } from "react";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { C } from "../lib/theme";
import { HOME_GUIDE, HOME_ROUTINES } from "../lib/homeGym.ts";

const box = { background: C.surface, border: `1px solid ${C.line}`, borderRadius: 16, boxShadow: C.shadow, marginBottom: 14 };

/** Offer to add the program. Shown until the Home Gym exists. */
export function HomeGymOffer({ onAdd }) {
  return (
    <div style={{ ...box, padding: 14 }}>
      <div style={{ color: C.ink, fontSize: 15, fontWeight: 700 }}>Home Gym program</div>
      <div style={{ color: C.muted, fontSize: 13, lineHeight: 1.45, margin: "4px 0 12px" }}>
        {HOME_ROUTINES.length} routines for four days a week, with a two-day version for busy weeks. The first one needs only a bench and dumbbells. You can edit them all.
      </div>
      <button onClick={onAdd} style={{ width: "100%", height: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, background: C.amberDim, color: C.amber, border: `1px solid ${C.amber}`, borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
        <Plus size={16} /> Add Home Gym
      </button>
    </div>
  );
}

export function HomeGymGuide() {
  const [open, setOpen] = useState(false);
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <div style={box}>
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} style={{ width: "100%", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "space-between", background: "transparent", border: "none", padding: "0 14px", color: C.ink, fontSize: 14, fontWeight: 600, textAlign: "left", cursor: "pointer" }}>
        How to run this program <Icon size={18} color={C.muted} />
      </button>
      {open && (
        <div style={{ padding: "0 14px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
          {HOME_GUIDE.map(([title, text]) => (
            <div key={title} style={{ fontSize: 13, lineHeight: 1.45, color: C.ink }}><b>{title}.</b> {text}</div>
          ))}
        </div>
      )}
    </div>
  );
}
