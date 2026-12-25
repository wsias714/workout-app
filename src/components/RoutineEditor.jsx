import React, { useState } from "react";
import { GripVertical, Plus, Minus, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { C, MONO } from "../lib/theme";
import NumInput, { closeKeyboard, stepBtn } from "./NumInput";

export const numbersText = (e, unit) => `${e.sets}×${e.reps}${e.weight ? ` @ ${e.weight} ${unit}` : ""}`;

const label = { color: C.muted, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.6, margin: "14px 0 6px" };
const bigBtn = { flex: 1, height: 48, borderRadius: 14, fontSize: 15, fontWeight: 700, boxShadow: "0 6px 20px rgba(0,0,0,.18)" };

const Field = ({ name, hint, value, step, min = 0, max, decimal, onChange }) => {
  const by = (d) => { closeKeyboard(); onChange(Math.min(max, Math.max(min, +((value || 0) + d).toFixed(2)))); };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>{name}</div>
        {hint && <div style={{ fontSize: 11, color: C.muted }}>{hint}</div>}
      </div>
      <button onClick={() => by(-step)} style={stepBtn} aria-label={`Less ${name.toLowerCase()}`}><Minus size={18} /></button>
      <div style={{ width: 84 }}><NumInput value={value || 0} decimal={decimal} onChange={(n) => onChange(Math.min(max, Math.max(min, n)))} label={name} /></div>
      <button onClick={() => by(step)} style={stepBtn} aria-label={`More ${name.toLowerCase()}`}><Plus size={18} /></button>
    </div>
  );
};

function Row({ e, open, unit, increment, onToggle, onChange, onRemove }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: e.key });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.5 : 1, background: C.surface, border: `1px solid ${open ? C.amber : C.line}`, borderRadius: 14, boxShadow: C.shadow }}>
      <div style={{ display: "flex", alignItems: "stretch", minHeight: 56 }}>
        <button ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Move ${e.name}`} style={{ width: 44, display: "flex", alignItems: "center", justifyContent: "center", cursor: "grab", color: C.muted, background: "transparent", border: "none", touchAction: "none", padding: 0 }}>
          <GripVertical size={18} />
        </button>
        <button onClick={onToggle} aria-expanded={open} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 8, background: "transparent", border: "none", padding: "8px 14px 8px 0", textAlign: "left", cursor: "pointer" }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", color: C.ink, fontSize: 15, fontWeight: 600 }}>{e.name}</span>
            <span style={{ color: C.muted, fontSize: 13, fontFamily: MONO }}>{numbersText(e, unit)}</span>
          </span>
          {open ? <ChevronUp size={18} color={C.muted} /> : <ChevronDown size={18} color={C.muted} />}
        </button>
      </div>
      {open && (
        <div style={{ padding: "0 14px 12px" }}>
          <Field name="Sets" value={e.sets} step={1} min={1} max={20} onChange={(sets) => onChange({ sets })} />
          <Field name="Reps" value={e.reps} step={1} min={1} max={999} onChange={(reps) => onChange({ reps })} />
          <Field name={`Weight (${unit})`} hint="0 = last time's weight" value={e.weight} step={increment} max={9999} decimal onChange={(weight) => onChange({ weight })} />
          <button onClick={onRemove} style={{ width: "100%", height: 44, marginTop: 10, background: "transparent", border: `1px solid ${C.line}`, borderRadius: 11, color: C.bad, fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, cursor: "pointer" }}>
            <Trash2 size={14} /> Remove from routine
          </button>
        </div>
      )}
    </div>
  );
}

/** Edits a draft; the routine changes only on Save. */
export default function RoutineEditor({ draft, gyms, unit, increment, onChange, onAddExercise, onSave, onCancel }) {
  const [openKey, setOpenKey] = useState(null);
  const [removed, setRemoved] = useState(null); // {i, e}: put back with Undo
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const xs = draft.exercises;
  const setXs = (exercises) => onChange({ ...draft, exercises });
  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    setXs(arrayMove(xs, xs.findIndex((e) => e.key === active.id), xs.findIndex((e) => e.key === over.id)));
  };
  const missing = !draft.name.trim() ? "Give the routine a name to save it." : !xs.length ? "Add an exercise to save it." : "";

  return (
    <div style={{ paddingBottom: 72 }}>
      <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.5, minHeight: 36 }}>{draft.isNew ? "New routine" : "Edit routine"}</div>

      <div style={label}>Name</div>
      <input
        value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} placeholder="Upper body, Leg day…" aria-label="Routine name"
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        style={{ width: "100%", boxSizing: "border-box", height: 46, fontSize: 16, fontWeight: 600, color: C.ink, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 12, padding: "0 12px", outline: "none" }}
      />

      <div style={label}>Gym</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {gyms.map((g) => {
          const on = draft.gym === g.id;
          return (
            <button key={g.id} onClick={() => onChange({ ...draft, gym: g.id })} aria-pressed={on} style={{ flex: "1 1 30%", height: 44, borderRadius: 11, border: `1px solid ${on ? C.amber : C.line}`, background: on ? C.amberDim : C.surface, color: on ? C.amber : C.muted, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{g.name}</button>
          );
        })}
      </div>

      <div style={label}>Exercises</div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={() => setOpenKey(null)} onDragEnd={onDragEnd}>
        <SortableContext items={xs.map((e) => e.key)} strategy={verticalListSortingStrategy}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {xs.map((e, i) => (
              <Row
                key={e.key} e={e} open={openKey === e.key} unit={unit} increment={increment}
                onToggle={() => setOpenKey((k) => (k === e.key ? null : e.key))}
                onChange={(patch) => setXs(xs.map((x) => (x.key === e.key ? { ...x, ...patch } : x)))}
                onRemove={() => { setRemoved({ i, e }); setXs(xs.filter((x) => x.key !== e.key)); }}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {removed && (
        <div role="status" style={{ display: "flex", alignItems: "center", fontSize: 13, color: C.muted, marginTop: 6 }}>
          <span style={{ flex: 1 }}>Removed {removed.e.name}.</span>
          <button onClick={() => { setXs([...xs.slice(0, removed.i), removed.e, ...xs.slice(removed.i)]); setRemoved(null); }} style={{ height: 44, padding: "0 12px", background: "transparent", border: "none", color: C.amber, fontSize: 14, fontWeight: 700, cursor: "pointer" }}>Undo</button>
        </div>
      )}
      <button onClick={onAddExercise} style={{ width: "100%", height: 48, marginTop: 10, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, background: C.surface, color: C.amber, border: `1px solid ${C.line}`, borderRadius: 14, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
        <Plus size={16} /> Add exercise
      </button>
      {missing && <div style={{ color: C.muted, fontSize: 13, textAlign: "center", marginTop: 10 }}>{missing}</div>}

      <div style={{ position: "fixed", bottom: "calc(64px + env(safe-area-inset-bottom))", left: 0, right: 0, maxWidth: 480, margin: "0 auto", padding: "0 16px", zIndex: 35, display: "flex", gap: 10 }}>
        <button onClick={onCancel} style={{ ...bigBtn, background: C.surface, color: C.ink, border: `1px solid ${C.line}`, cursor: "pointer" }}>Cancel</button>
        <button onClick={onSave} disabled={!!missing} style={{ ...bigBtn, background: missing ? C.line : C.amber, color: missing ? C.muted : C.onAccent, border: "none", cursor: missing ? "default" : "pointer" }}>Save</button>
      </div>
    </div>
  );
}
