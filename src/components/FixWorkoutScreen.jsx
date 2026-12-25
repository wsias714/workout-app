import React from "react";
import { Plus, X, Trash2 } from "lucide-react";
import { C, MONO } from "../lib/theme";
import { fmtDate } from "../lib/helpers";
import { keptExercises } from "../lib/fixWorkout.ts";
import NumInput from "./NumInput";

const iconBtn = { width: 44, height: 44, flexShrink: 0, background: "transparent", border: "none", color: C.muted, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 };
const bigBtn = { flex: 1, height: 48, borderRadius: 14, fontSize: 15, fontWeight: 700, cursor: "pointer" };

/** Edits a copy of the workout's exercises; nothing changes until Save. */
export default function FixWorkoutScreen({ workout, exercises, unit, onChange, onSave, onCancel, onDelete }) {
  const editEx = (ei, fn) => onChange(exercises.map((e, i) => (i === ei ? fn(e) : e)));
  const editSet = (ei, si, patch) => editEx(ei, (e) => ({ ...e, sets: e.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) }));
  const kept = keptExercises(exercises);
  const count = (xs) => xs.reduce((n, e) => n + e.sets.length, 0);
  const dropped = count(exercises) - count(kept);
  const same = JSON.stringify(exercises) === JSON.stringify(workout.exercises);

  return (
    <div style={{ paddingBottom: 72 }}>
      <div style={{ marginBottom: 14, paddingRight: 150 }}>
        <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.5 }}>Fix workout</div>
        <div style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>{workout.name} · {fmtDate(workout.date)}</div>
      </div>
      {exercises.map((e, ei) => (
        <div key={ei} style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 16, padding: "6px 14px 12px", boxShadow: C.shadow, marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ flex: 1, color: C.ink, fontSize: 15, fontWeight: 600 }}>{e.name}</div>
            <button onClick={() => onChange(exercises.filter((_, i) => i !== ei))} style={{ ...iconBtn, marginRight: -10 }} aria-label={`Remove ${e.name}`}><Trash2 size={16} /></button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {e.sets.map((s, si) => (
              <div key={si} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 22, color: C.muted, fontFamily: MONO, fontSize: 11, fontWeight: 700 }}>S{si + 1}</span>
                <NumInput value={s.weight} decimal onChange={(weight) => editSet(ei, si, { weight })} label={`${e.name} set ${si + 1} weight`} style={{ flex: 1 }} />
                <span style={{ color: C.muted, fontSize: 12, fontFamily: MONO }}>{unit} ×</span>
                <NumInput value={s.reps} onChange={(reps) => editSet(ei, si, { reps })} label={`${e.name} set ${si + 1} reps`} style={{ flex: 1 }} />
                <button onClick={() => editEx(ei, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== si) }))} style={{ ...iconBtn, marginRight: -10 }} aria-label={`Delete ${e.name} set ${si + 1}`}><X size={18} /></button>
              </div>
            ))}
          </div>
          <button
            onClick={() => editEx(ei, (x) => { const last = x.sets[x.sets.length - 1]; return { ...x, sets: [...x.sets, { weight: last?.weight || 0, reps: last?.reps || 0, done: true }] }; })}
            style={{ marginTop: 8, width: "100%", height: 44, color: C.amber, border: `1.5px dashed ${C.amberDim}`, borderRadius: 11, fontSize: 13, fontWeight: 700, cursor: "pointer", background: "transparent", display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}
          >
            <Plus size={14} /> Add set
          </button>
        </div>
      ))}
      <div style={{ color: C.muted, fontSize: 13, textAlign: "center", padding: "4px 0" }}>
        {!kept.length ? "Nothing is left in this workout. Delete it, or cancel to keep it as it was."
          : dropped ? `${dropped} ${dropped === 1 ? "set" : "sets"} with no reps won't be kept.` : ""}
      </div>
      <div style={{ position: "fixed", bottom: "calc(64px + env(safe-area-inset-bottom))", left: 0, right: 0, maxWidth: 480, margin: "0 auto", padding: "0 16px", zIndex: 35, display: "flex", gap: 10 }}>
        <button onClick={onCancel} style={{ ...bigBtn, background: C.surface, color: C.ink, border: `1px solid ${C.line}`, boxShadow: "0 6px 20px rgba(0,0,0,.18)" }}>Cancel</button>
        {kept.length ? (
          <button onClick={same ? onCancel : onSave} style={{ ...bigBtn, background: C.amber, color: C.onAccent, border: "none", boxShadow: "0 6px 20px rgba(0,0,0,.18)" }}>Save</button>
        ) : (
          <button onClick={onDelete} style={{ ...bigBtn, background: C.bad, color: C.onAccent, border: "none", boxShadow: "0 6px 20px rgba(0,0,0,.18)" }}>Delete workout</button>
        )}
      </div>
    </div>
  );
}
