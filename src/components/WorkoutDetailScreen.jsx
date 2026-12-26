import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ArrowLeft, Check, Trophy, Plus, Minus } from "lucide-react";
import { C, MONO } from "../lib/theme";
import { epley, fmtShort, setsForExercise } from "../lib/helpers";
import SwipeableRow from "./SwipeableRow";
import { atGym, isMachine } from "../lib/gymTrend.ts";
import HistoryPanel from "./HistoryPanel";
import ModePicker from "./ModePicker";
import NumInput, { closeKeyboard, stepBtn } from "./NumInput";

// Columns shared by the headings, the numbers and the − / + strip under them.
const grid = { display: "grid", gridTemplateColumns: "24px minmax(0, 1fr) 10px minmax(0, 1fr) 46px", columnGap: 8, alignItems: "center" };
const pair = { display: "flex", gap: 6 };

function SetRow({ ex, ei, si, active, canDelete, maxHistE1rm, increment, onActivate, onUpdate, onWeight, onToggle, onDelete }) {
  const st = ex.sets[si];
  const isPR = !st.done && maxHistE1rm > 0 && epley(st.weight, st.reps) > maxHistE1rm;
  // Weights before typing began: "120" is typed as 1, 12, 120, and only sets that matched the old weight may follow.
  const was = useRef(null);
  const weights = () => ex.sets.map((s) => s.weight);
  const typeWeight = (w) => {
    if (was.current?.length !== ex.sets.length) was.current = weights();
    onWeight(ei, si, w, was.current);
  };
  const forget = () => { was.current = null; };
  const by = (fn) => () => { closeKeyboard(); onActivate(si); fn(); };
  const stepWeight = (d) => by(() => onWeight(ei, si, Math.max(0, +(st.weight + d).toFixed(2)), weights()));
  const stepReps = (d) => by(() => onUpdate(ei, si, { reps: Math.max(0, st.reps + d) }));
  const box = { color: st.done ? C.muted : C.ink, background: st.done ? C.surface2 : C.bg, border: `1.5px solid ${active ? C.amber : st.done ? C.line : C.amberDim}` };
  const wide = { ...stepBtn, flex: 1 };

  return (
    <SwipeableRow onDelete={() => canDelete && onDelete(ei, si)} deleteLabel="Delete" disabled={!canDelete}>
      <div style={{ background: C.surface, padding: "2px 0" }}>
        <div style={grid}>
          <div onClick={() => onActivate(si)} style={{ height: 44, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: active ? C.amber : C.muted, fontFamily: MONO, opacity: st.done ? 0.45 : 1 }}>S{si + 1}</div>
          <NumInput value={st.weight} decimal onChange={typeWeight} onFocus={() => { forget(); onActivate(si); }} onBlur={forget} style={box} label={`Set ${si + 1} weight`} />
          <span style={{ color: C.muted, fontSize: 15, fontFamily: MONO, textAlign: "center", opacity: st.done ? 0.45 : 1 }}>×</span>
          <NumInput value={st.reps} onChange={(reps) => onUpdate(ei, si, { reps })} onFocus={() => onActivate(si)} style={box} label={`Set ${si + 1} reps`} />
          <div style={{ position: "relative" }}>
            {isPR && <div style={{ position: "absolute", inset: -4, borderRadius: 14, pointerEvents: "none", animation: "prPulse 1.6s ease-in-out infinite" }} />}
            <button
              onClick={() => { closeKeyboard(); onToggle(ei, si); }} aria-label={st.done ? `Uncheck set ${si + 1}` : `Check set ${si + 1}`}
              style={{
                width: 46, height: 46, borderRadius: 11, border: "none", cursor: "pointer", touchAction: "manipulation",
                background: st.done ? C.good : isPR ? C.ink : C.amber, color: "#fff",
                display: "flex", alignItems: "center", justifyContent: "center", transition: "background 0.2s", position: "relative",
              }}
            >
              {isPR ? <Trophy size={17} strokeWidth={2} /> : <Check size={18} strokeWidth={2.5} />}
            </button>
          </div>
        </div>
        {active && (
          <div style={{ ...grid, marginTop: 6 }}>
            <div />
            <div style={pair}>
              <button onClick={stepWeight(-increment)} style={wide} aria-label={`Less weight, set ${si + 1}`}><Minus size={18} /></button>
              <button onClick={stepWeight(increment)} style={wide} aria-label={`More weight, set ${si + 1}`}><Plus size={18} /></button>
            </div>
            <div />
            <div style={pair}>
              <button onClick={stepReps(-1)} style={wide} aria-label={`Fewer reps, set ${si + 1}`}><Minus size={18} /></button>
              <button onClick={stepReps(1)} style={wide} aria-label={`More reps, set ${si + 1}`}><Plus size={18} /></button>
            </div>
            {isPR ? <div style={{ textAlign: "center", fontSize: 11, fontWeight: 800, color: C.pr }}>PR</div> : <div />}
          </div>
        )}
      </div>
    </SwipeableRow>
  );
}

export default function WorkoutDetailScreen({
  session, workouts, exIdx, catalog, unit, increment, plan, mode, onMode, gymName, onUpdateSet, onSetWeight, onToggleSet, onRemoveSet, onAddSet, onBack, onJump, onFinish, onSkipExercise,
}) {
  const ex = session.exercises[exIdx];
  const ei = exIdx;
  // The − / + buttons sit under one set at a time: the one tapped last, otherwise the next one to do.
  const [picked, setPicked] = useState(null); // {id, si}
  const activeSi = picked?.id === ex.id && picked.si < ex.sets.length ? picked.si : ex.sets.findIndex((s) => !s.done);
  const allDone = ex.sets.length > 0 && ex.sets.every((s) => s.done);
  const isLastExercise = exIdx === session.exercises.length - 1;
  const group = catalog.find((c) => c.name === ex.name)?.group || "Other";

  const maxHistE1rm = useMemo(() => {
    const sessions = setsForExercise(workouts, ex.name);
    return sessions.length ? Math.max(...sessions.map((s) => s.e1rm)) : 0;
  }, [workouts, ex.name]);

  // another gym's machine has other weights, so it is not in this trend
  const historySessions = useMemo(() => setsForExercise(isMachine(ex.name) ? atGym(workouts, session.gym || "main") : workouts, ex.name), [workouts, ex.name, session.gym]);

  // Checking the last set starts the rest timer over the bottom of the screen: lift the button that just lit up clear of it.
  const ctaRef = useRef(null);
  const wasDone = useRef({ id: ex.id, allDone });
  useEffect(() => {
    const was = wasDone.current;
    wasDone.current = { id: ex.id, allDone };
    if (allDone && was.id === ex.id && !was.allDone) ctaRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [ex.id, allDone]);

  const goPrev = () => exIdx > 0 && onJump(exIdx - 1);
  const goNext = () => {
    if (isLastExercise) return;
    onJump(exIdx + 1);
  };
  const handleCta = () => {
    if (!allDone) return;
    if (isLastExercise) onFinish();
    else goNext();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "calc(100vh - 92px)" }}>
      <style>{`
        @keyframes prPulse {
          0%,100% { box-shadow: 0 0 0 2.5px #F59E0B, 0 0 10px rgba(245,158,11,0.3); }
          50%      { box-shadow: 0 0 0 4px   #F59E0B, 0 0 20px rgba(245,158,11,0.55); }
        }
      `}</style>

      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <button onClick={onBack} style={{ background: C.surface2, border: "none", borderRadius: 11, height: 44, padding: "0 12px", cursor: "pointer", color: C.ink, display: "flex", alignItems: "center", gap: 4 }}>
          <ArrowLeft size={15} /><span style={{ fontSize: 12, fontWeight: 600 }}>List</span>
        </button>
        <div style={{ flex: 1, textAlign: "center", fontSize: 13, fontWeight: 700, color: C.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {session.name}
        </div>
        <div style={{ fontSize: 12, fontFamily: MONO, color: C.muted, fontWeight: 600, background: C.surface2, padding: "6px 10px", borderRadius: 8 }}>
          {exIdx + 1}/{session.exercises.length}
        </div>
      </div>

      <div style={{ background: C.surface, borderRadius: 16, padding: "14px 16px 12px", boxShadow: C.shadow }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <button onClick={goPrev} disabled={exIdx === 0} style={{ background: "none", border: "none", cursor: exIdx === 0 ? "default" : "pointer", opacity: exIdx === 0 ? 0.2 : 1, color: C.amber, padding: 0, width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <ChevronLeft size={22} />
          </button>
          <div style={{ textAlign: "center", flex: 1 }}>
            <div style={{ fontSize: 10, color: C.muted, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700, marginBottom: 2 }}>{group}</div>
            <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, letterSpacing: "-0.025em", lineHeight: 1.2 }}>{ex.name}</div>
            <div style={{ display: "flex", gap: 5, justifyContent: "center", marginTop: 8 }}>
              {session.exercises.map((_, i) => (
                <div
                  key={i} onClick={() => onJump(i)}
                  style={{ cursor: "pointer", width: i === exIdx ? 20 : 6, height: 6, borderRadius: 3, background: i < exIdx ? C.good : i === exIdx ? C.amber : C.line, transition: "all 0.25s" }}
                />
              ))}
            </div>
          </div>
          <button onClick={goNext} disabled={isLastExercise} style={{ background: "none", border: "none", cursor: isLastExercise ? "default" : "pointer", opacity: isLastExercise ? 0.2 : 1, color: C.amber, padding: 0, width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <ChevronRight size={22} />
          </button>
        </div>

        {!allDone && (
          <div style={{ marginBottom: 10 }}>
            <ModePicker modes={["same", "weight", "reps"]} current={mode} onPick={(m) => { closeKeyboard(); onMode(ei, m); }} />
            <div style={{ fontSize: 11, color: C.muted, textAlign: "center", marginTop: 5 }}>
              {plan.from === "last" ? `Last time at ${gymName(plan.gym)}: ${fmtShort(plan.date)}`
                : plan.from === "routine" ? "Same = the routine's numbers" : "First time: nothing logged yet"}
            </div>
          </div>
        )}

        <div style={{ ...grid, marginBottom: 4, fontSize: 9, fontWeight: 800, color: C.muted, textTransform: "uppercase", letterSpacing: "0.1em", textAlign: "center" }}>
          <div /><div>Weight ({unit})</div><div /><div>Reps</div><div />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {ex.sets.map((_, si) => (
            <SetRow
              key={si} ex={ex} ei={ei} si={si} active={si === activeSi} canDelete={ex.sets.length > 1}
              maxHistE1rm={maxHistE1rm} increment={increment} onActivate={(i) => setPicked({ id: ex.id, si: i })}
              onUpdate={onUpdateSet} onWeight={onSetWeight} onDelete={onRemoveSet}
              onToggle={(e, i) => { setPicked(null); onToggleSet(e, i); }}
            />
          ))}
        </div>

        <button
          onClick={() => onAddSet(ei)}
          style={{
            marginTop: 10, width: "100%", height: 44, color: C.amber, border: `1.5px dashed ${C.amberDim}`,
            borderRadius: 11, fontSize: 13, fontWeight: 700, cursor: "pointer", background: "transparent",
          }}
        >
          + Add Set
        </button>

        <button
          ref={ctaRef}
          onClick={handleCta}
          style={{
            scrollMarginBottom: "calc(136px + env(safe-area-inset-bottom))",
            marginTop: 12, width: "100%", height: 48, padding: 0, color: "#fff", border: "none", borderRadius: 13,
            fontSize: 15, fontWeight: 800, cursor: allDone ? "pointer" : "default",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
            transition: "background 0.3s", letterSpacing: "-0.01em", opacity: allDone ? 1 : 0.7,
            background: allDone ? C.good : C.amber,
          }}
        >
          {allDone && <Check size={15} strokeWidth={2.5} />}
          {allDone ? (isLastExercise ? "Finish Workout ✓" : "Done · Next Exercise →") : "Check off sets above"}
        </button>
      </div>

      {onSkipExercise && (
        <button
          onClick={onSkipExercise}
          style={{ marginTop: 10, width: "100%", height: 44, color: C.muted, border: `1px solid ${C.line}`, borderRadius: 11, fontSize: 13, fontWeight: 700, cursor: "pointer", background: "transparent" }}
        >
          Skip this exercise
        </button>
      )}

      <div style={{ height: 1, background: C.line, margin: "12px 0" }} />
      <HistoryPanel sessions={historySessions} />
    </div>
  );
}
