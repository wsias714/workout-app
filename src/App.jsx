import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Papa from "papaparse";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import {
  Dumbbell, Plus, Minus, TrendingUp, History as HistoryIcon,
  ListChecks, Upload, Download, X, Search, Flame, Trash2,
  Play, RotateCcw, Settings as SettingsIcon, Sparkles, Pencil, Copy, Brain, Heart, ChevronLeft, MessageSquare,
} from "lucide-react";
import { C, MONO, SANS } from "./lib/theme";
import { uid, num, fmtDate, fmtShort, dayKey, setsForExercise } from "./lib/helpers";
import WorkoutListScreen from "./components/WorkoutListScreen";
import WorkoutDetailScreen from "./components/WorkoutDetailScreen";
import RestBar, { RestOver } from "./components/RestBar";
import RoutineEditor, { numbersText } from "./components/RoutineEditor";
import FixWorkoutScreen from "./components/FixWorkoutScreen";
import { modeLabel } from "./components/ModePicker";
import CoachScreen from "./components/CoachScreen";
import { muscleOf } from "./lib/coach";
import { prsByWorkout, prsFor } from "./lib/prs.ts";
import { openFeedback } from "./feedback.ts";
import { useSync } from "./sync/useSync.ts";
import { applyTweak } from "./lib/routineTweak.ts";
import { extendRest, startRest } from "./lib/restTimer.ts";
import { completedExercises, restoreExercise, restoreSet, setCounts, uniqueName, unsavedNote } from "./lib/session.ts";
import { adjust, currentMode, heaviestSet, lastWorkoutAt, planFor, refill, repeatExercises, setWeight } from "./lib/prefill.ts";
import { addHomeGym, hasHomeGym, HOME_GYM } from "./lib/homeGym.ts";
import { HomeGymGuide, HomeGymOffer } from "./components/HomeGym";
import { draftExercise, saveDraft } from "./lib/routineEdit.ts";
import { isExamWorkout } from "./lib/examId.ts";
import { atGym, gymChoice, isMachine } from "./lib/gymTrend.ts";
import { fixWorkout, newestWorkout } from "./lib/fixWorkout.ts";
import { useWakeLock } from "./lib/useWakeLock";
import { yAxis } from "./lib/chartAxis.ts";
import { useCoachReview } from "./sync/useCoachReview.ts";
import { useCoachQuestions } from "./sync/useCoachQuestions.ts";
import { mergeData, withTomb } from "./sync/merge.ts";
import SyncSettings, { ago } from "./components/SyncSettings";

/* ------------------------------ storage ---------------------------------- */
// Persists to localStorage when running as a real PWA, and to window.storage
// when previewed inside a Claude artifact. Falls back to memory if both fail.
const _mem = {};
async function loadKey(key, fallback) {
  try {
    if (typeof window !== "undefined" && window.storage) {
      const r = await window.storage.get(key);
      return r ? JSON.parse(r.value) : fallback;
    }
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return key in _mem ? _mem[key] : fallback;
  }
}
async function saveKey(key, val) {
  try {
    _mem[key] = val;
    if (typeof window !== "undefined" && window.storage) {
      await window.storage.set(key, JSON.stringify(val));
      return;
    }
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    /* memory fallback already set */
  }
}

/* -------------------------- Strong CSV import ---------------------------- */
// Flexible header mapping — handles comma/semicolon delimiters and kg/lb columns.
function findIdx(headers, names) {
  const low = headers.map((h) => h.trim().toLowerCase());
  for (const n of names) {
    const i = low.findIndex((h) => h === n.toLowerCase());
    if (i >= 0) return i;
  }
  for (const n of names) {
    const i = low.findIndex((h) => h.includes(n.toLowerCase()));
    if (i >= 0) return i;
  }
  return -1;
}

// Robust parser: handles comma/semicolon delimiters AND realigns rows where an
// unquoted comma in Duration (a known Strong bug, e.g. "2,811h 41m") shifts every
// later column. Any surplus fields are merged back into Duration before mapping.
function parseStrong(csvText) {
  const res = Papa.parse(csvText.trim(), { skipEmptyLines: true, delimiter: "" });
  const all = res.data;
  if (!all.length) return { workouts: [], unit: "lb", count: 0, repaired: 0 };

  const headers = all[0];
  const H = headers.length;
  const idx = {
    date: findIdx(headers, ["Date"]),
    name: findIdx(headers, ["Workout Name"]),
    dur: findIdx(headers, ["Duration"]),
    ex: findIdx(headers, ["Exercise Name", "Exercise"]),
    w: findIdx(headers, ["Weight"]),
    r: findIdx(headers, ["Reps"]),
    dist: findIdx(headers, ["Distance"]),
    sec: findIdx(headers, ["Seconds"]),
    rpe: findIdx(headers, ["RPE"]),
  };
  let unit = "lb";
  if (headers.some((h) => /kg/i.test(h))) unit = "kg";

  let repaired = 0;
  const groups = {};
  for (let i = 1; i < all.length; i++) {
    let row = all[i];
    if (row.length === 1 && row[0] === "") continue;
    // realign comma-shifted rows by collapsing surplus into Duration
    if (row.length > H && idx.dur >= 0) {
      const surplus = row.length - H;
      const merged = row.slice(idx.dur, idx.dur + surplus + 1).join(",");
      row = [...row.slice(0, idx.dur), merged, ...row.slice(idx.dur + surplus + 1)];
      repaired++;
    }
    const exercise = (row[idx.ex] || "").trim();
    const date = (row[idx.date] || "").trim();
    if (!exercise || !date) continue;
    const weight = num(row[idx.w]);
    const reps = num(row[idx.r]);
    const rpe = idx.rpe >= 0 ? num(row[idx.rpe]) : 0;
    const dist = idx.dist >= 0 ? num(row[idx.dist]) : 0;
    const secs = idx.sec >= 0 ? num(row[idx.sec]) : 0;
    if (reps === 0 && weight === 0 && dist === 0 && secs === 0) continue;

    const wName = (row[idx.name] || "Workout").trim();
    const gk = `${date}|${wName}`;
    if (!groups[gk]) groups[gk] = { date, name: wName, exMap: {} };
    const g = groups[gk];
    if (!g.exMap[exercise]) g.exMap[exercise] = [];
    g.exMap[exercise].push({ weight, reps, rpe, done: true });
  }

  const workouts = Object.values(groups).map((g) => ({
    // deterministic, so importing the same CSV on two devices can't duplicate a workout
    id: "strong_" + new Date(g.date).toISOString().slice(0, 16) + "_" + g.name.replace(/\W+/g, "").slice(0, 24),
    name: g.name,
    date: new Date(g.date).toISOString(),
    imported: true,
    gym: "main",
    exercises: Object.entries(g.exMap).map(([name, sets]) => ({ name, sets })),
  }));
  workouts.sort((a, b) => new Date(b.date) - new Date(a.date));
  return { workouts, unit, count: workouts.length, repaired };
}

/* --------------------------- known data repairs --------------------------- */
// Specific corrupt rows in the original Strong export (fat-fingered weights/reps).
// Matched by workout date + exercise + set number + the exact bad value, so this
// is idempotent and can run on every load and import.
const CSV_FIXES = [
  { d: "2025-06-15", e: "High Row (Plated)", s: 3, f: "weight", bad: 2300, good: 230 },
  { d: "2025-08-03", e: "Bicep Curl (Cable)", s: 2, f: "weight", bad: 62.56, good: 62.5 },
  { d: "2025-08-15", e: "Deadlift (Barbell)", s: 2, f: "reps", bad: 64, good: 6 },
  { d: "2025-08-17", e: "Triceps Pushdown (Cable - Straight Bar)", s: 1, f: "weight", bad: 67.51, good: 67.5 },
  { d: "2025-11-26", e: "High Row (Plated)", s: 3, f: "weight", bad: 2300, good: 230 },
  { d: "2025-12-29", e: "Leg Extension (Machine)", s: 3, f: "weight", bad: 1904, good: 190 },
];
// Junk "exercises" from the corrupted export (a duration string logged as an
// exercise, and cardio rows that belong in Apple Health, not the lifting log).
const EXCLUDE_EX = new Set(["811h 41m", "pelaton bike", "peloton bike"]);

// A workout's date may be stored as UTC ISO; compare both the ISO day and the
// local day so a timezone shift can't make a fix miss its row.
function dayKeys(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return [String(iso).slice(0, 10)];
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return [d.toISOString().slice(0, 10), local];
}

function sanitizeWorkouts(ws) {
  let changed = false;
  const out = [];
  for (const w of ws) {
    const days = dayKeys(w.date);
    const exercises = [];
    for (const ex of w.exercises) {
      if (EXCLUDE_EX.has(ex.name.trim().toLowerCase())) { changed = true; continue; }
      const sets = ex.sets.map((s, i) => {
        for (const f of CSV_FIXES) {
          if (days.includes(f.d) && ex.name === f.e && i + 1 === f.s && Math.abs((+s[f.f] || 0) - f.bad) < 0.01) {
            changed = true;
            return { ...s, [f.f]: f.good };
          }
        }
        return s;
      });
      exercises.push({ ...ex, sets });
    }
    if (exercises.length) out.push({ ...w, exercises });
    else changed = true;
  }
  return changed ? out : ws;
}

/* --------------------------- exercise library ---------------------------- */
const LIB = [
  ["Barbell Bench Press", "Chest", "barbell"],
  ["Incline Bench Press", "Chest", "barbell"],
  ["Dumbbell Bench Press", "Chest", "dumbbell"],
  ["Push Up", "Chest", "bodyweight"],
  ["Squat", "Legs", "barbell"],
  ["Front Squat", "Legs", "barbell"],
  ["Leg Press", "Legs", "machine"],
  ["Romanian Deadlift", "Legs", "barbell"],
  ["Leg Curl", "Legs", "machine"],
  ["Leg Extension", "Legs", "machine"],
  ["Deadlift", "Back", "barbell"],
  ["Barbell Row", "Back", "barbell"],
  ["Pull Up", "Back", "bodyweight"],
  ["Lat Pulldown", "Back", "cable"],
  ["Seated Cable Row", "Back", "cable"],
  ["Overhead Press", "Shoulders", "barbell"],
  ["Dumbbell Shoulder Press", "Shoulders", "dumbbell"],
  ["Lateral Raise", "Shoulders", "dumbbell"],
  ["Face Pull", "Shoulders", "cable"],
  ["Bicep Curl", "Arms", "dumbbell"],
  ["Hammer Curl", "Arms", "dumbbell"],
  ["Tricep Pushdown", "Arms", "cable"],
  ["Tricep Extension", "Arms", "dumbbell"],
  ["Plank", "Core", "bodyweight"],
  ["Hanging Leg Raise", "Core", "bodyweight"],
].map(([name, group, type]) => ({ name, group, type }));

const CATALOG_EXCLUDE = new Set(["811h 41m", "peloton bike"]);

const DEFAULT_GYMS = [
  { id: "main", name: "Main Gym" },
  { id: "hoa", name: "HOA Gym" },
];
const DEFAULT_META = {
  gyms: DEFAULT_GYMS,
  activeGym: "main",
  routines: [],
  customExercises: [],
  settings: { unit: "lb", increment: 5, repLow: 8, repHigh: 12, restDefault: 120 },
};

// Starter routines: Main Gym = your real barbell split from imported history.
// HOA Gym = dumbbell/machine substitutes (a starting guess — edit to match its kit).
const STARTERS = {
  main: [
    { name: "Evening Upper Body", ex: ["Bench Press (Barbell)", "Shoulder Press (Plate Loaded)", "Lat Pulldown (Cable)", "High Row (Plated)", "Bicep Curl (Cable)"] },
    { name: "Leg Day", ex: ["Squat (Barbell)", "Leg Press", "Leg Extension (Machine)", "Seated Leg Curl (Machine)", "Seated Calf Raise (Plate Loaded)"] },
    { name: "Sunday Full Body", ex: ["Bench Press (Barbell)", "Squat (Barbell)", "Deadlift (Barbell)", "Leg Press", "Lat Pulldown (Machine)", "Seated Row (Machine)"] },
  ],
  hoa: [
    { name: "HOA Upper (edit me)", ex: ["Dumbbell Bench Press", "Dumbbell Shoulder Press", "Lat Pulldown", "Seated Cable Row", "Hammer Curl"] },
    { name: "HOA Lower (edit me)", ex: ["Goblet Squat", "Leg Press", "Leg Extension", "Leg Curl", "Romanian Deadlift"] },
  ],
};

/* ----------------------- progression / analytics ------------------------- */
function suggestTarget(workouts, name, settings) {
  const sessions = setsForExercise(workouts.filter((w) => !isExamWorkout(w)), name); // one test set is not a plan
  if (!sessions.length) return null;
  const last = sessions[sessions.length - 1];
  const working = last.sets;
  const { repLow, repHigh, increment } = settings;
  const allAtTop = working.every((s) => s.reps >= repHigh);
  const topWeight = Math.max(...working.map((s) => s.weight));
  const setCount = Math.max(working.length, 3);
  if (allAtTop) {
    return {
      sets: setCount,
      reps: repLow,
      weight: topWeight + increment,
      note: "Hit the top of your range last time — add weight.",
      beat: last.e1rm,
    };
  }
  // progress reps within range on the top set's weight
  const minReps = Math.min(...working.map((s) => s.reps));
  return {
    sets: setCount,
    reps: Math.min(minReps + 1, repHigh),
    weight: topWeight,
    note: "Add a rep toward the top of your range.",
    beat: last.e1rm,
  };
}

/* ------------------------------ UI atoms --------------------------------- */
const prLabel = (k) => (k === "volume" ? "total weight" : "est. 1RM");
const Stat = ({ label, value, unit, color = C.ink }) => (
  <div style={{ flex: 1 }}>
    <div style={{ fontSize: 11, color: C.muted, letterSpacing: 0.4, textTransform: "uppercase" }}>
      {label}
    </div>
    <div style={{ fontFamily: MONO, fontSize: 24, fontWeight: 600, color, fontVariantNumeric: "tabular-nums", lineHeight: 1.2 }}>
      {value}
      {unit ? <span style={{ fontSize: 13, color: C.muted, marginLeft: 3 }}>{unit}</span> : null}
    </div>
  </div>
);

const Stepper = ({ value, onChange, step = 1, suffix }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
    <button
      onClick={() => onChange(Math.max(0, +(value - step).toFixed(2)))}
      style={stepBtn}
      aria-label="decrease"
    >
      <Minus size={18} />
    </button>
    <div style={{ minWidth: 64, textAlign: "center", fontFamily: MONO, fontSize: 22, fontWeight: 600, color: C.ink, fontVariantNumeric: "tabular-nums" }}>
      {value}
      {suffix ? <span style={{ fontSize: 12, color: C.muted, marginLeft: 2 }}>{suffix}</span> : null}
    </div>
    <button onClick={() => onChange(+(value + step).toFixed(2))} style={stepBtn} aria-label="increase">
      <Plus size={18} />
    </button>
  </div>
);

const stepBtn = {
  width: 40, height: 40, borderRadius: 12, border: `1px solid ${C.line}`,
  background: C.surface2, color: C.ink, display: "flex", alignItems: "center",
  justifyContent: "center", cursor: "pointer",
};

const SettingRow = ({ label, hint, children }) => (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "12px 0", borderBottom: `1px solid ${C.line}` }}>
    <div style={{ flex: 1 }}>
      <div style={{ color: C.ink, fontSize: 14, fontWeight: 600 }}>{label}</div>
      {hint && <div style={{ color: C.muted, fontSize: 11.5, marginTop: 2 }}>{hint}</div>}
    </div>
    {children}
  </div>
);

/* ================================ APP ==================================== */
export default function App() {
  const [tab, setTab] = useState("today");
  const [openWorkoutId, setOpenWorkoutId] = useState(null); // History detail view
  const [loading, setLoading] = useState(true);
  const [workouts, setWorkouts] = useState([]);
  const [activity, setActivity] = useState([]); // Apple Health cardio/activity log
  const [meta, setMeta] = useState(DEFAULT_META);
  const loaded = useRef(false);
  const [ready, setReady] = useState(false);

  // active session
  const [session, setSession] = useState(null); // {name, type, startedAt, exercises:[{id,name,sets:[{weight,reps,done}]}]}
  const [workoutScreen, setWorkoutScreen] = useState("list"); // "list" | "detail"
  const [exIdx, setExIdx] = useState(0);
  const [picker, setPicker] = useState(null); // which list the exercise picker adds to: "session" | "routine"
  const [pickerQ, setPickerQ] = useState("");
  const [toast, setToast] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [pendingFinish, setPendingFinish] = useState(null);
  const [pendingStart, setPendingStart] = useState(null); // {routine} waiting on "replace the workout in progress?"
  const [askRoutine, setAskRoutine] = useState(null); // the saved routine this session came from: update it, or save a new one?
  const [routineDraft, setRoutineDraft] = useState(null); // open routine editor; lives here so switching tabs keeps it
  const [copying, setCopying] = useState(null); // routine waiting on "copy to which gym?"
  const [fixing, setFixing] = useState(null); // {id, exercises}: open "Fix workout" editor
  const [undo, setUndo] = useState(null); // {msg, run}: the last removal, for a few seconds

  // rest timer
  const [rest, setRest] = useState(null); // see lib/restTimer.ts; RestBar does the counting
  const [restOver, setRestOver] = useState(false);
  useWakeLock(!!rest);

  /* load */
  useEffect(() => {
    (async () => {
      const w = await loadKey("gym:workouts", []);
      const m = await loadKey("gym:meta", DEFAULT_META);
      const act = await loadKey("gym:activity", []);
      setWorkouts(sanitizeWorkouts(w));
      setActivity(act);
      setMeta({ ...DEFAULT_META, ...m, settings: { ...DEFAULT_META.settings, ...(m.settings || {}) } });
      // an in-progress workout survives a reload / iOS evicting the app (device-local, never synced)
      const sess = await loadKey("gym:session", null);
      if (sess && sess.session && Date.now() - new Date(sess.session.startedAt || 0).getTime() < 12 * 3600 * 1000) {
        setSession(sess.session);
        setExIdx(sess.exIdx || 0);
        setTimeout(() => flash("Resumed your workout."), 300);
      }
      loaded.current = true;
      setReady(true);
      setLoading(false);
    })();
  }, []);
  useEffect(() => { if (loaded.current) saveKey("gym:workouts", workouts); }, [workouts]);
  useEffect(() => { if (loaded.current) saveKey("gym:meta", meta); }, [meta]);
  useEffect(() => { if (loaded.current) saveKey("gym:activity", activity); }, [activity]);
  useEffect(() => { if (loaded.current) saveKey("gym:session", session ? { session, exIdx } : null); }, [session, exIdx]);

  // each exercise opens at its top, wherever the list was scrolled to
  useEffect(() => { if (workoutScreen === "detail") window.scrollTo(0, 0); }, [workoutScreen, exIdx]);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  const flash = useCallback((msg) => { setToast(msg); setTimeout(() => setToast(null), 1600); }, []);

  /* Dropbox sync: the three pieces of state are presented to it as one value */
  const lib = useMemo(() => ({ workouts, meta, activity }), [workouts, meta, activity]);
  const libRef = useRef(lib);
  libRef.current = lib;
  const applyLib = useCallback((fn) => {
    const cur = libRef.current;
    const next = fn(cur);
    if (next === cur) return;
    if (next.workouts !== cur.workouts) setWorkouts(next.workouts);
    if (next.meta !== cur.meta) setMeta(next.meta);
    if (next.activity !== cur.activity) setActivity(next.activity);
  }, []);
  const sync = useSync(lib, applyLib, flash, ready);
  const coachReview = useCoachReview(sync.connected, sync.lastSync);
  const coachAnsweredIds = useMemo(() => (coachReview?.answers || []).map((x) => x.id), [coachReview]);
  const coachQ = useCoachQuestions(sync.connected, sync.lastSync, coachAnsweredIds);

  /* derived: full exercise catalog */
  const catalog = useMemo(() => {
    const map = new Map();
    LIB.forEach((e) => map.set(e.name, e));
    meta.customExercises.forEach((e) => map.set(e.name, e));
    workouts.forEach((w) => w.exercises.forEach((e) => {
      if (map.has(e.name)) return;
      if (CATALOG_EXCLUDE.has(e.name.toLowerCase())) return;
      // skip exercises with no logged weight/reps anywhere (cardio/placeholder rows)
      const hasWeighted = w.exercises
        .filter((x) => x.name === e.name)
        .some((x) => x.sets.some((s) => s.weight > 0 || s.reps > 0));
      if (!hasWeighted) return;
      map.set(e.name, { name: e.name, group: muscleOf(e.name), type: "barbell" });
    }));
    // in a routine but never logged yet, like a program just added
    meta.routines.forEach((r) => r.exercises.forEach((e) => {
      if (!map.has(e.name)) map.set(e.name, { name: e.name, group: muscleOf(e.name), type: "barbell" });
    }));
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [workouts, meta.customExercises, meta.routines]);

  const settings = meta.settings;
  const U = settings.unit;
  const setSetting = (k, v) => setMeta((m) => ({ ...m, settings: { ...m.settings, [k]: v }, settingsAt: Date.now() }));
  const gymName = (id) => meta.gyms.find((g) => g.id === id)?.name || "Gym";
  const loadStarters = () => {
    const mk = (gymId) =>
      STARTERS[gymId].map((r) => ({
        id: uid(), gym: gymId, name: r.name, updated: Date.now(),
        exercises: r.ex.map((n) => ({ name: n, sets: 3, reps: settings.repHigh, weight: 0 })),
      }));
    setMeta((m) => ({ ...m, routines: [...m.routines, ...mk("main"), ...mk("hoa")] }));
    flash("Starter routines added for both gyms.");
  };

  /* ----------------------------- actions --------------------------------- */
  const handleCSV = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const { workouts: imported, unit, count, repaired } = parseStrong(String(e.target.result));
      if (!count) { flash("No sets found in that file."); return; }
      // merge: keep existing, drop dup imported by date+name
      setWorkouts((prev) => {
        const keys = new Set(prev.map((w) => `${dayKey(w.date)}|${w.name}`));
        const fresh = sanitizeWorkouts(imported).filter((w) => !keys.has(`${dayKey(w.date)}|${w.name}`));
        const all = [...prev, ...fresh].sort((a, b) => new Date(b.date) - new Date(a.date));
        return all;
      });
      setMeta((m) => ({ ...m, settings: { ...m.settings, unit }, settingsAt: Date.now() }));
      flash(repaired ? `Imported ${count} workouts · auto-fixed ${repaired} rows` : `Imported ${count} workouts (${unit}).`);
    };
    reader.readAsText(file);
  };

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify({ workouts, meta, activity }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gym-backup-${dayKey(new Date().toISOString())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const exportAll = async () => {
    try {
      const arch = await sync.fetchArchive();
      const full = new Map(arch.map((w) => [w.id, w]));
      const workoutsFull = workouts.map((w) => (w.compact && full.has(w.id) ? full.get(w.id) : w));
      const blob = new Blob([JSON.stringify({ workouts: workoutsFull, meta, activity }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `gym-backup-full-${dayKey(new Date().toISOString())}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { flash("Couldn't read the Dropbox archive."); }
  };
  const importJSON = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const d = JSON.parse(String(e.target.result));
        // merge, never replace: restoring can't delete what you've logged since the backup
        applyLib((cur) => mergeData(cur, {
          workouts: sanitizeWorkouts(d.workouts || []),
          meta: { ...DEFAULT_META, ...(d.meta || {}), activeGym: cur.meta.activeGym },
          activity: Array.isArray(d.activity) ? d.activity : [],
        }));
        flash("Backup merged in.");
      } catch { flash("Couldn't read that backup."); }
    };
    reader.readAsText(file);
  };

  // Import coach-generated routines (from the Gym Coach skill in Claude).
  // Expected: { type:"gymtracker-routines", routines:[{name,gym,exercises:[{name,sets,reps,weight}]}] }
  const importRoutines = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const d = JSON.parse(String(e.target.result));
        const incoming = Array.isArray(d) ? d : d.routines;
        if (!Array.isArray(incoming) || !incoming.length) { flash("No routines found in that file."); return; }
        const gymIds = new Set(meta.gyms.map((g) => g.id));
        const clean = incoming.map((r) => ({
          id: uid(),
          updated: Date.now(),
          name: String(r.name || "Coach Routine"),
          gym: gymIds.has(r.gym) ? r.gym : "main",
          coach: true,
          exercises: (r.exercises || []).map((ex) => ({
            name: String(ex.name),
            sets: Number(ex.sets) || 3,
            reps: Number(ex.reps) || settings.repHigh,
            weight: Number(ex.weight) || 0,
          })),
        })).filter((r) => r.exercises.length);
        setMeta((m) => {
          const have = new Set(m.routines.map((r) => `${r.gym}|${r.name}`));
          const fresh = clean.filter((r) => !have.has(`${r.gym}|${r.name}`));
          return { ...m, routines: [...m.routines, ...fresh] };
        });
        flash(`Added ${clean.length} coach routine${clean.length > 1 ? "s" : ""}.`);
        setTab("routines");
      } catch { flash("Couldn't read that routines file."); }
    };
    reader.readAsText(file);
  };

  // Import Apple Health export.xml (Health app → profile → Export All Health Data
  // → unzip → export.xml). Parsed entirely client-side; only <Workout> records used.
  const importAppleHealth = (file) => {
    flash("Reading Apple Health export…");
    const reader = new FileReader();
    reader.onload = (e) => {
      let doc;
      try { doc = new DOMParser().parseFromString(String(e.target.result), "text/xml"); }
      catch { flash("Couldn't read that file."); return; }
      const nodes = doc.getElementsByTagName("Workout");
      if (!nodes.length) { flash("No <Workout> records found — use export.xml from the Health app export."); return; }
      setActivity((prev) => {
        const have = new Set(prev.map((a) => a.id));
        const fresh = [];
        for (const w of nodes) {
          const start = w.getAttribute("startDate");
          const type = (w.getAttribute("workoutActivityType") || "").replace("HKWorkoutActivityType", "");
          const id = `ah_${start}_${type}`;
          if (!start || have.has(id)) continue;
          have.add(id);
          fresh.push({
            id, date: start, type,
            duration: Math.round(parseFloat(w.getAttribute("duration")) || 0),
            calories: Math.round(parseFloat(w.getAttribute("totalEnergyBurned")) || 0),
          });
        }
        flash(fresh.length ? `Imported ${fresh.length} Apple Health workouts.` : "No new Apple Health workouts to add.");
        if (!fresh.length) return prev;
        return [...prev, ...fresh].sort((a, b) => new Date(b.date) - new Date(a.date));
      });
    };
    reader.onerror = () => flash("Couldn't read that file.");
    reader.readAsText(file);
  };

  const planOf = (re, gym) => planFor(workouts, re, gym, settings.repLow);
  // `plan` is where the sets started, so "Same / + Weight / + Reps" can go back to it. Never saved with the workout.
  const sessionExercise = (re, gym, mode = "same") => {
    const plan = planOf(re, gym);
    return { id: uid(), name: re.name, plan, sets: adjust(plan.base, mode, settings.increment).map((s) => ({ ...s, done: false })) };
  };

  const buildSession = (routine) => {
    const gym = routine?.gym || meta.activeGym;
    return {
      name: routine?.name || "Quick Session",
      type: "same",
      startedAt: Date.now(),
      routine: !!routine,
      routineId: routine?.id || null,
      gym,
      exercises: (routine?.exercises || []).map((re) => sessionExercise(re, gym)),
    };
  };

  // replace: the lifter has said the workout in progress can go
  const startSession = (routine, replace = false) => {
    if (!replace && setCounts(session).done > 0) { setPendingStart({ routine }); return; }
    setPendingStart(null);
    setUndo(null);
    setRest(null);
    setSession(buildSession(routine));
    setWorkoutScreen("list");
    setExIdx(0);
    setTab("today");
    window.scrollTo(0, 0);
  };

  // a workout started before this version has no plan saved
  const exPlan = (ex) => ex.plan || planOf({ name: ex.name, sets: ex.sets.length }, session.gym || "main");
  const startMode = (mode) =>
    setSession((s) => ({ ...s, type: mode, exercises: s.exercises.map((e) => ({ ...e, sets: refill(e.sets, exPlan(e).base, mode, settings.increment) })) }));
  const exerciseMode = (ei, mode) =>
    setSession((s) => ({ ...s, exercises: s.exercises.map((e, i) => (i === ei ? { ...e, sets: refill(e.sets, exPlan(e).base, mode, settings.increment, true) } : e)) }));

  const applyCoachTweak = (t) => {
    setMeta((m) => ({ ...m, routines: applyTweak(m.routines, t, Date.now()) }));
    flash("Routine updated.");
  };

  // Clone the most recent session at this gym.
  const repeatLast = () => {
    if (!lastWorkout) { flash("No past workout to repeat yet."); return; }
    startSession({
      name: lastWorkout.name,
      gym: lastWorkout.gym || meta.activeGym,
      exercises: repeatExercises(lastWorkout, meta.routines),
    });
  };

  const lastWorkout = useMemo(() => lastWorkoutAt(workouts, meta.activeGym), [workouts, meta.activeGym]);
  const addHome = () => {
    setMeta((m) => addHomeGym(m, Date.now()));
    flash("Home Gym added.");
  };

  const addExercise = (name) => {
    if (picker === "routine") {
      const { base } = planOf({ name }, routineDraft.gym);
      const top = heaviestSet(base);
      setRoutineDraft((d) => ({ ...d, exercises: [...d.exercises, draftExercise({ name, sets: base.length, reps: top.reps, weight: top.weight }, uid())] }));
    } else {
      setSession((s) => ({ ...s, exercises: [...s.exercises, sessionExercise({ name }, s.gym || "main", s.type)] }));
    }
    setPicker(null);
    setPickerQ("");
  };

  const reorderExercises = (newExercises) =>
    setSession((s) => ({ ...s, exercises: newExercises }));

  const removeSetRow = (ei, si) => {
    const { id, name, sets } = session.exercises[ei];
    if (sets.length <= 1) return;
    setSession((s) => {
      const ex = s.exercises.map((e, i) => {
        if (i !== ei || e.sets.length <= 1) return e;
        return { ...e, sets: e.sets.filter((_, j) => j !== si) };
      });
      return { ...s, exercises: ex };
    });
    setUndo({ msg: `Deleted set ${si + 1} of ${name}.`, run: () => setSession((s) => restoreSet(s, id, si, sets[si])) });
  };

  const addSetRow = (ei) =>
    setSession((s) => {
      const ex = s.exercises.map((e, i) => {
        if (i !== ei) return e;
        const last = e.sets[e.sets.length - 1];
        const clone = last ? { weight: last.weight, reps: last.reps, done: false } : { weight: 0, reps: 0, done: false };
        return { ...e, sets: [...e.sets, clone] };
      });
      return { ...s, exercises: ex };
    });

  const updateSet = (ei, si, patch) =>
    setSession((s) => {
      const ex = s.exercises.map((e, i) =>
        i !== ei ? e : { ...e, sets: e.sets.map((st, j) => (j !== si ? st : { ...st, ...patch })) }
      );
      return { ...s, exercises: ex };
    });

  const changeWeight = (ei, si, weight, was) =>
    setSession((s) => ({ ...s, exercises: s.exercises.map((e, i) => (i === ei ? { ...e, sets: setWeight(e.sets, si, weight, was) } : e)) }));

  const completeSet = (ei, si) => {
    const set = session.exercises[ei].sets[si];
    if (set.done) {
      updateSet(ei, si, { done: false, doneAt: undefined });
      setRest((r) => (r && r.by === set.doneAt ? null : r));
      return;
    }
    setRestOver(false);
    const next = startRest(settings.restDefault, Date.now());
    updateSet(ei, si, { done: true, doneAt: next.by });
    setRest(next);
  };

  const removeExercise = (ei) => {
    const ex = session.exercises[ei];
    setSession((s) => ({ ...s, exercises: s.exercises.filter((_, i) => i !== ei) }));
    setUndo({
      msg: `Removed ${ex.name}.`,
      run: () => {
        setSession((s) => restoreExercise(s, ei, ex));
        setExIdx((i) => (ei <= i ? i + 1 : i)); // an exercise opened since then stays the open one
      },
    });
  };

  // Skip from the exercise screen: drop it from this session (same as removing it on the list),
  // then land on the next exercise, or back on the list if none are left.
  const skipCurrentExercise = () => {
    const ei = exIdx;
    const ex = session.exercises[ei];
    const left = session.exercises.length - 1;
    removeExercise(ei);
    if (left <= 0) { setWorkoutScreen("list"); setExIdx(0); }
    else setExIdx(Math.min(ei, left - 1));
    setUndo({
      msg: `Skipped ${ex.name}. To keep it out of the routine, use Save as routine on the list.`,
      run: () => { setSession((s) => restoreExercise(s, ei, ex)); setExIdx(ei); setWorkoutScreen("detail"); },
    });
  };

  const makeSummary = (sessionData) => {
    const completed = completedExercises(sessionData);
    const totalSets = completed.reduce((sum, e) => sum + e.sets.length, 0);
    const totalVolume = completed.reduce((sum, e) => sum + e.sets.reduce((ss, s) => ss + s.weight * s.reps, 0), 0);
    const totalReps = completed.reduce((sum, e) => sum + e.sets.reduce((ss, s) => ss + s.reps, 0), 0);

    const prs = completed.flatMap((e) => prsFor(e.name, e.sets, workouts));

    return { completed, totalSets, totalVolume, totalReps, prs };
  };

  const finishSession = () => {
    if (!completedExercises(session).length) { flash("Nothing to save yet: checked sets need reps."); return; }
    setPendingFinish({ summary: makeSummary(session), session });
  };

  const confirmFinishSession = () => {
    if (!pendingFinish) return;
    const exercises = pendingFinish.summary.completed.map((e) => ({ name: e.name, sets: e.sets }));
    const w = { id: uid(), name: pendingFinish.session.name, date: new Date().toISOString(), gym: pendingFinish.session.gym || meta.activeGym, exercises };
    setWorkouts((prev) => [w, ...prev]);
    setSession(null);
    setWorkoutScreen("list");
    setExIdx(0);
    setRest(null);
    setUndo(null);
    setPendingFinish(null);
    setOpenWorkoutId(null);
    setFixing(null);
    flash("Workout saved.");
    setTab("history");
  };

  const discardSession = () => {
    setSession(null);
    setWorkoutScreen("list");
    setExIdx(0);
    setRest(null);
    setUndo({ msg: `Discarded ${session.name}.`, run: () => { setSession(session); setRest(rest); } });
  };

  // One entry per exercise: its set count and its heaviest set.
  const asRoutine = (exercises) => exercises.map((e) => {
    const top = heaviestSet(e.sets);
    return { name: e.name, sets: e.n || e.sets.length, reps: top.reps || settings.repLow, weight: top.weight };
  });

  const saveAsRoutine = () => {
    const source = session.routineId && meta.routines.find((r) => r.id === session.routineId);

    if (source) setAskRoutine(source);
    else saveAsNewRoutine();
  };

  const updateSourceRoutine = () => {
    const exercises = asRoutine(session.exercises);
    setMeta((m) => ({ ...m, routines: m.routines.map((r) => (r.id === askRoutine.id ? { ...r, exercises, updated: Date.now() } : r)) }));
    setAskRoutine(null);
    flash(`Updated "${askRoutine.name}".`);
  };

  const saveAsNewRoutine = () => {
    const exercises = asRoutine(session.exercises);
    const name = newRoutineName();
    setMeta((m) => ({ ...m, routines: [...m.routines, { id: uid(), gym: session.gym || m.activeGym, name, exercises, updated: Date.now() }] }));
    setAskRoutine(null);
    flash(`Saved as "${name}".`);
  };
  const newRoutineName = () =>
    uniqueName(session.name === "Quick Session" ? `Routine ${meta.routines.length + 1}` : session.name, meta.routines.map((r) => r.name));

  const saveWorkoutAsRoutine = (w) => {
    const name = uniqueName(w.name, meta.routines.map((r) => r.name));
    setMeta((m) => ({ ...m, routines: [...m.routines, { id: uid(), gym: w.gym || m.activeGym, name, exercises: asRoutine(w.exercises), updated: Date.now() }] }));
    flash(`Saved "${name}" as a routine.`);
  };

  const deleteWorkout = (w) => {
    if (!window.confirm(`Delete "${w.name}" (${fmtDate(w.date)})? This can't be undone.`)) return;
    setWorkouts((prev) => prev.filter((x) => x.id !== w.id));
    setMeta((m) => withTomb(m, "workouts", w.id, Date.now()));
    setOpenWorkoutId(null);
    setFixing(null);
  };
  const saveFix = () => {
    const out = fixWorkout(libRef.current, fixing.id, fixing.exercises, Date.now());
    if (out) {
      applyLib((cur) => ({ ...cur, workouts: out.workouts, meta: out.meta }));
      setOpenWorkoutId(out.id);
      flash("Workout fixed.");
    } else {
      setOpenWorkoutId(null);
      flash("That workout changed on another device. Nothing saved.");
    }
    setFixing(null);
  };

  const deleteRoutine = (r) => {
    if (!window.confirm(`Delete routine "${r.name}"?`)) return;
    setMeta((m) => withTomb({ ...m, routines: m.routines.filter((x) => x.id !== r.id) }, "routines", r.id, Date.now()));
  };
  const editRoutine = (r) => setRoutineDraft(r
    ? { id: r.id, name: r.name, gym: r.gym || "main", isNew: false, exercises: r.exercises.map((e) => draftExercise(e, uid())) }
    : { id: uid(), name: "", gym: meta.activeGym, isNew: true, exercises: [] });
  const saveRoutine = () => {
    setMeta((m) => ({ ...m, routines: saveDraft(m.routines, routineDraft, Date.now()) }));
    setRoutineDraft(null);
    flash(`Saved "${routineDraft.name.trim()}".`);
  };
  const copyRoutine = (r, gym) => {
    const name = uniqueName(r.name, meta.routines.filter((x) => (x.gym || "main") === gym).map((x) => x.name));
    setMeta((m) => ({ ...m, routines: [...m.routines, { ...r, id: uid(), gym, name, updated: Date.now() }] }));
    setCopying(null);
    flash(`Copied to ${gymName(gym)}.`);
  };

  /* ------------------------------ screens -------------------------------- */
  if (loading)
    return (
      <Shell>
        <div style={{ display: "grid", placeItems: "center", height: "70vh", color: C.muted }}>
          <Dumbbell size={28} />
        </div>
      </Shell>
    );

  const fixed = fixing && workouts.find((w) => w.id === fixing.id);
  const barAbove = (tab === "history" && fixed) || (tab === "routines" && routineDraft); // an editor's fixed Save / Cancel
  const onSessionList = tab === "today" && session && workoutScreen === "list";

  return (
    <Shell>
      {/* toast */}
      {toast && (
        <div style={{ position: "fixed", top: "calc(14px + env(safe-area-inset-top))", left: "50%", transform: "translateX(-50%)", background: C.amber, color: C.onAccent, padding: "9px 16px", borderRadius: 999, fontSize: 13, fontWeight: 600, zIndex: 50, boxShadow: "0 6px 20px rgba(0,0,0,.4)" }}>
          {toast}
        </div>
      )}

      {/* undo and rest timer, stacked above the bottom nav (and above the session list's fixed button) */}
      {(undo || rest || restOver) && (
        <div style={{ position: "fixed", bottom: `calc(${onSessionList ? 126 : barAbove ? 122 : 70}px + env(safe-area-inset-bottom))`, left: 0, right: 0, maxWidth: 480, margin: "0 auto", padding: "0 16px", zIndex: 40, display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none" }}>
          {undo && (
            <div role="status" style={{ pointerEvents: "auto", background: C.ink, color: C.onAccent, borderRadius: 14, padding: "6px 6px 6px 14px", display: "flex", alignItems: "center", gap: 12, fontSize: 13 }}>
              <span style={{ flex: 1 }}>{undo.msg}</span>
              <button onClick={() => { undo.run(); setUndo(null); setTab("today"); }} style={{ background: "transparent", border: "none", color: C.onAccent, fontSize: 14, fontWeight: 700, textDecoration: "underline", cursor: "pointer", minHeight: 40, padding: "0 12px" }}>Undo</button>
            </div>
          )}
          {rest && <div style={{ pointerEvents: "auto" }}><RestBar rest={rest} onExtend={() => setRest((r) => r && extendRest(r))} onStop={() => setRest(null)} onEnd={() => { setRest(null); setRestOver(true); }} /></div>}
          {restOver && !rest && <div style={{ pointerEvents: "auto" }}><RestOver onClose={() => setRestOver(false)} /></div>}
        </div>
      )}

      {/* Settings (Dropbox, sync, feedback, backups) is reachable from every tab; Today has its own copy in its header. */}
      {tab !== "today" && (
        <div style={{ position: "fixed", top: "calc(14px + env(safe-area-inset-top))", right: "max(16px, calc((100vw - 480px) / 2 + 16px))", zIndex: 40, display: "flex", gap: 6, alignItems: "center" }}>
          <button onClick={() => setShowSettings(true)} style={{ ...miniBtn, color: sync.state === "error" ? C.bad : C.muted }} aria-label="sync status">
            {sync.state === "off" ? "Not synced" : sync.state === "syncing" ? "Syncing…" : sync.state === "offline" ? "Offline" : sync.state === "error" ? "Sync problem" : `Synced ${ago(sync.lastSync) || ""}`}
          </button>
          <button onClick={() => setShowSettings(true)} style={{ ...miniBtn, padding: "8px" }} aria-label="settings"><SettingsIcon size={16} /></button>
        </div>
      )}

      <div style={{ padding: `calc(16px + env(safe-area-inset-top)) 16px ${92 + (rest || restOver ? 68 : 0) + (undo ? 68 : 0)}px` }}>
        {sync.expired && (
          <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, background: C.surface, border: `1px solid ${C.bad}`, borderRadius: 12, padding: 12, margin: `${tab === "today" ? 0 : 44}px 0 12px`, fontSize: 13, color: C.ink }}>
            <span style={{ flex: 1 }}>Dropbox sign-in expired. Your workouts are saved on this phone and will sync after you reconnect.</span>
            <button onClick={sync.reconnect} style={{ ...miniBtn, color: C.bad, borderColor: C.bad }}>Reconnect</button>
          </div>
        )}
        {tab === "today" &&
          (session ? (
            workoutScreen === "list" ? (
              <WorkoutListScreen
                session={session}
                workouts={workouts}
                catalog={catalog}
                onOpen={(ei) => { setExIdx(ei); setWorkoutScreen("detail"); }}
                onReorder={reorderExercises}
                onRemoveExercise={removeExercise}
                onAddExercise={() => setPicker("session")}
                mode={currentMode(session.exercises.map((e) => ({ sets: e.sets, base: exPlan(e).base })), ["same", "weight", "reps", "lighter"], settings.increment)}
                onMode={startMode}
                fromRoutine={session.exercises.filter((e) => exPlan(e).from === "routine").map((e) => e.name)}
                noWeights={session.exercises.every((e) => exPlan(e).base.every((s) => !s.weight))}
                onSaveAsRoutine={saveAsRoutine}
                onDiscard={discardSession}
                onFinish={finishSession}
              />
            ) : (
              <WorkoutDetailScreen
                session={session}
                workouts={workouts}
                exIdx={exIdx}
                catalog={catalog}
                unit={U}
                increment={settings.increment}
                plan={exPlan(session.exercises[exIdx])}
                mode={currentMode([{ sets: session.exercises[exIdx].sets, base: exPlan(session.exercises[exIdx]).base }], ["same", "weight", "reps"], settings.increment, true)}
                onMode={exerciseMode}
                gymName={gymName}
                onSetWeight={changeWeight}
                onUpdateSet={updateSet}
                onToggleSet={completeSet}
                onRemoveSet={removeSetRow}
                onAddSet={addSetRow}
                onBack={() => setWorkoutScreen("list")}
                onJump={setExIdx}
                onFinish={finishSession}
                onSkipExercise={skipCurrentExercise}
              />
            )
          ) : (
            <TodayHome
              meta={meta} setMeta={setMeta} workouts={workouts} sync={sync} lastWorkout={lastWorkout} gymName={gymName}
              onSettings={() => setShowSettings(true)} onRepeatLast={repeatLast} onStart={startSession} onAddHome={addHome}
              onCSV={handleCSV} onRoutinesFile={importRoutines} onAppleHealth={importAppleHealth} onBackup={exportJSON} onRestore={importJSON}
            />
          ))}
        {pendingStart && session && (
          <Sheet onClose={() => setPendingStart(null)} title="Workout in progress">
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ color: C.muted, fontSize: 13 }}>
                {session.name} has {setCounts(session).done} checked {setCounts(session).done === 1 ? "set" : "sets"} that {setCounts(session).done === 1 ? "isn't" : "aren't"} saved yet.
              </div>
              <button onClick={() => { setPendingStart(null); setTab("today"); }} style={primaryBtn}>Keep going with {session.name}</button>
              <button onClick={() => { setPendingStart(null); finishSession(); }} style={sheetBtn}>Finish and save it</button>
              <button onClick={() => startSession(pendingStart.routine, true)} style={{ ...sheetBtn, color: C.bad }}>
                Discard it and start {pendingStart.routine?.name || "an empty workout"}
              </button>
            </div>
          </Sheet>
        )}
        {askRoutine && session && (
          <Sheet onClose={() => setAskRoutine(null)} title="Save as routine">
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ color: C.muted, fontSize: 13 }}>This workout started from {askRoutine.name}. Update it with today's exercises, set counts and heaviest weights, or keep it and save a new one?</div>
              <button onClick={updateSourceRoutine} style={primaryBtn}>Update {askRoutine.name}</button>
              <button onClick={saveAsNewRoutine} style={sheetBtn}>Save as new: {newRoutineName()}</button>
              <button onClick={() => setAskRoutine(null)} style={sheetBtn}>Cancel</button>
            </div>
          </Sheet>
        )}
        {pendingFinish && (
          <Sheet onClose={() => setPendingFinish(null)} title="Finish workout">
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ color: C.muted, fontSize: 13 }}>Review your session summary before saving.</div>
              {unsavedNote(pendingFinish.session) && <div style={{ color: C.ink, fontSize: 13, fontWeight: 600 }}>{unsavedNote(pendingFinish.session)}</div>}
              <div style={{ background: C.surface2, borderRadius: 16, padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{pendingFinish.session.name}</div>
                  <div style={{ color: C.muted, fontSize: 12 }}>{pendingFinish.session.type !== "same" && modeLabel[pendingFinish.session.type]}</div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
                  <Stat label="Sets" value={pendingFinish.summary.totalSets} />
                  <Stat label="Reps" value={pendingFinish.summary.totalReps} />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
                  <Stat label="Volume" value={Math.round(pendingFinish.summary.totalVolume)} unit={settings.unit} />
                  <Stat label="Exercises" value={pendingFinish.summary.completed.length} />
                </div>
                {pendingFinish.summary.prs.length > 0 ? (
                  <div>
                    <div style={{ color: C.ink, fontWeight: 700, marginBottom: 8 }}>New PRs</div>
                    {pendingFinish.summary.prs.map((pr) => (
                      <div key={pr.name + pr.kind} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: C.muted, marginBottom: 4 }}>
                        <span>{pr.name} · {prLabel(pr.kind)}</span>
                        <span>{pr.prior.toLocaleString()} → {pr.current.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ color: C.muted, fontSize: 13 }}>No PRs this session — keep pushing.</div>
                )}
              </div>
              <button onClick={confirmFinishSession} style={primaryBtn}>Save workout</button>
              <button onClick={() => setPendingFinish(null)} style={ghostBtn}>Back to session</button>
            </div>
          </Sheet>
        )}
        {tab === "history" && fixed && (
          <FixWorkoutScreen
            workout={fixed} exercises={fixing.exercises} unit={U} onChange={(exercises) => setFixing({ ...fixing, exercises })}
            onSave={saveFix} onCancel={() => { setFixing(null); setOpenWorkoutId(fixed.id); }} onDelete={() => deleteWorkout(fixed)}
          />
        )}
        {tab === "history" && !fixed && (
          <HistoryScreen
            workouts={workouts} activity={activity} gymName={gymName} U={U} openWorkoutId={openWorkoutId} setOpenWorkoutId={setOpenWorkoutId}
            onDelete={deleteWorkout} onSaveAsRoutine={saveWorkoutAsRoutine} onFix={(w) => { setFixing({ id: w.id, exercises: w.exercises }); window.scrollTo(0, 0); }}
          />
        )}
        {tab === "progress" && <ProgressScreen workouts={workouts} meta={meta} settings={settings} U={U} gymName={gymName} />}
        {tab === "coach" && <CoachScreen workouts={workouts} meta={meta} setMeta={setMeta} setLib={applyLib} flash={flash} activity={activity} onExport={exportJSON} review={coachReview} asked={coachQ.asked} onAsk={coachQ.ask} routines={meta.routines} onApplyTweak={applyCoachTweak} />}
        {tab === "routines" && (routineDraft
          ? <RoutineEditor draft={routineDraft} gyms={meta.gyms} unit={U} increment={settings.increment} onChange={setRoutineDraft} onAddExercise={() => setPicker("routine")} onSave={saveRoutine} onCancel={() => setRoutineDraft(null)} />
          : <RoutinesScreen meta={meta} U={U} onStart={startSession} onDelete={deleteRoutine} onEdit={(r) => { editRoutine(r); window.scrollTo(0, 0); }} onCopy={setCopying} onLoadStarters={loadStarters} />)}
        {copying && (
          <Sheet onClose={() => setCopying(null)} title={`Copy ${copying.name} to`}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {meta.gyms.map((g) => <button key={g.id} onClick={() => copyRoutine(copying, g.id)} style={sheetBtn}>{g.name}</button>)}
              <div style={{ color: C.muted, fontSize: 12 }}>To move it instead, tap Edit and change its gym.</div>
            </div>
          </Sheet>
        )}
      </div>

      {/* exercise picker */}
      {picker && (
        <Sheet onClose={() => setPicker(null)} title="Add exercise">
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: C.surface2, border: `1px solid ${C.line}`, borderRadius: 12, padding: "8px 12px", marginBottom: 12 }}>
            <Search size={16} color={C.muted} />
            <input
              autoFocus
              value={pickerQ}
              onChange={(e) => setPickerQ(e.target.value)}
              placeholder="Search or type a new name"
              style={{ flex: 1, background: "transparent", border: "none", outline: "none", color: C.ink, fontSize: 15 }}
            />
          </div>
          <div style={{ maxHeight: "48vh", overflowY: "auto" }}>
            {catalog
              .filter((e) => e.name.toLowerCase().includes(pickerQ.toLowerCase()))
              .map((e) => (
                <button key={e.name} onClick={() => addExercise(e.name)} style={rowBtn}>
                  <div>
                    <div style={{ color: C.ink, fontSize: 15 }}>{e.name}</div>
                    <div style={{ color: C.muted, fontSize: 12 }}>{e.group} · {e.type}</div>
                  </div>
                  <Plus size={18} color={C.amber} />
                </button>
              ))}
            {pickerQ && !catalog.some((e) => e.name.toLowerCase() === pickerQ.toLowerCase()) && (
              <button
                onClick={() => {
                  setMeta((m) => ({ ...m, customExercises: [...m.customExercises, { name: pickerQ, group: "Other", type: "barbell" }] }));
                  addExercise(pickerQ);
                }}
                style={{ ...rowBtn, color: C.amber }}
              >
                <span>Create “{pickerQ}”</span>
                <Plus size={18} color={C.amber} />
              </button>
            )}
          </div>
        </Sheet>
      )}

      {/* settings */}
      {showSettings && (
        <Sheet onClose={() => setShowSettings(false)} title="Settings">
          <SyncSettings sync={sync} onExportAll={exportAll} />
          <SettingRow label="Weight increment" hint="Step size for the +/- buttons">
            <Stepper value={settings.increment} step={2.5} suffix={U} onChange={(v) => setSetting("increment", v || 2.5)} />
          </SettingRow>
          <SettingRow label="Rest timer" hint="Auto-starts when you complete a set">
            <Stepper value={settings.restDefault} step={15} suffix="s" onChange={(v) => setSetting("restDefault", v || 15)} />
          </SettingRow>
          <SettingRow label="Rep range — low" hint="Bottom of your target range">
            <Stepper value={settings.repLow} step={1} onChange={(v) => setSetting("repLow", v || 1)} />
          </SettingRow>
          <SettingRow label="Rep range — high" hint="Add weight once every set hits this">
            <Stepper value={settings.repHigh} step={1} onChange={(v) => setSetting("repHigh", v || settings.repLow + 1)} />
          </SettingRow>
          <button onClick={openFeedback} style={{ ...ghostBtn, width: "100%", justifyContent: "center", marginTop: 14 }}>
            <MessageSquare size={16} /> Send feedback
          </button>
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            {[["lb", "Pounds"], ["kg", "Kilograms"]].map(([u, lbl]) => (
              <button key={u} onClick={() => setSetting("unit", u)} style={{ flex: 1, padding: "10px", borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: "pointer", border: `1px solid ${settings.unit === u ? C.amber : C.line}`, background: settings.unit === u ? C.amberDim : C.surface, color: settings.unit === u ? C.amber : C.muted }}>
                {lbl}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {/* bottom nav */}
      <nav style={navWrap}>
        {[
          ["today", "Today", Dumbbell],
          ["history", "History", HistoryIcon],
          ["progress", "Progress", TrendingUp],
          ["coach", "Coach", Brain],
          ["routines", "Routines", ListChecks],
        ].map(([id, label, Icon]) => (
          <button key={id} onClick={() => { if (id === "history" && tab === id) setOpenWorkoutId(null); setTab(id); }} style={{ ...navBtn(tab === id), position: "relative" }}>
            <Icon size={20} />
            <span style={{ fontSize: 10, marginTop: 2 }}>{label}</span>
            {id === "today" && session && tab !== "today" && (
              <span style={{ position: "absolute", top: 2, left: "50%", marginLeft: 8, width: 7, height: 7, borderRadius: "50%", background: C.pr }} />
            )}
          </button>
        ))}
      </nav>
    </Shell>
  );
}

/* --------------------------- screens ------------------------------- */
// Module level, not inside App: a component defined in App is a new type on every render, so React would
// rebuild the whole screen (and drop its state) each time.
const GymSwitch = ({ meta, setMeta }) => (
  <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
    {meta.gyms.map((g) => (
      <button key={g.id} onClick={() => setMeta((m) => ({ ...m, activeGym: g.id }))}
        style={{ flex: 1, minHeight: 44, padding: "0 4px", borderRadius: 10, border: `1px solid ${meta.activeGym === g.id ? C.amber : C.line}`, background: meta.activeGym === g.id ? C.amberDim : C.surface, color: meta.activeGym === g.id ? C.amber : C.muted, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
        {g.name}
      </button>
    ))}
  </div>
);

function TodayHome({
  meta, setMeta, workouts, sync, lastWorkout, gymName, onSettings, onRepeatLast, onStart, onAddHome,
  onCSV, onRoutinesFile, onAppleHealth, onBackup, onRestore,
}) {
  const rs = meta.routines.filter((r) => (r.gym || "main") === meta.activeGym);
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <Header title="Today" sub={new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} />
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button onClick={onSettings} style={{ ...miniBtn, color: sync.state === "error" ? C.bad : C.muted }} aria-label="sync status">
            {sync.state === "off" ? "Not synced" : sync.state === "syncing" ? "Syncing…" : sync.state === "offline" ? "Offline" : sync.state === "error" ? "Sync problem" : `Synced ${ago(sync.lastSync) || ""}`}
          </button>
          <button onClick={onSettings} style={{ ...miniBtn, padding: "8px" }} aria-label="settings"><SettingsIcon size={16} /></button>
        </div>
      </div>

      <GymSwitch meta={meta} setMeta={setMeta} />
      {!hasHomeGym(meta) && <HomeGymOffer onAdd={onAddHome} />}
      {meta.activeGym === HOME_GYM.id && <HomeGymGuide />}

      {/* Repeat last — auto-loads the most recent session here */}
      {lastWorkout && (
        <button onClick={onRepeatLast} style={primaryBtn}>
          <RotateCcw size={18} /> Repeat last: {lastWorkout.name}
        </button>
      )}

      {/* One-tap routine selection */}
      {rs.length > 0 && (
        <>
          <SubLabel>{gymName(meta.activeGym)} routines</SubLabel>
          {rs.map((r) => (
            <button key={r.id} onClick={() => onStart(r)} style={card}>
              <div>
                <div style={{ color: C.ink, fontSize: 15, fontWeight: 600 }}>
                  {r.name}
                  {r.coach && <span style={{ fontSize: 9, color: C.amber, border: `1px solid ${C.amber}`, borderRadius: 6, padding: "1px 5px", marginLeft: 6, verticalAlign: 2 }}>coach</span>}
                </div>
                <div style={{ color: C.muted, fontSize: 12 }}>{r.exercises.map((e) => e.name).join(" · ")}</div>
              </div>
              <Play size={18} color={C.amber} style={{ flexShrink: 0 }} />
            </button>
          ))}
        </>
      )}

      <button onClick={() => onStart(null)} style={{ ...ghostBtn, width: "100%", justifyContent: "center", marginTop: 6 }}>
        <Plus size={16} /> Start empty workout
      </button>

      {workouts.length === 0 && (
        <div style={emptyBox}>
          <Upload size={22} color={C.muted} />
          <div style={{ color: C.ink, marginTop: 8, fontWeight: 600 }}>No history yet</div>
          <div style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>
            Import your Strong export to unlock progress charts and auto progressions.
          </div>
          <FileButton label="Import Strong CSV" accept=".csv,text/csv" onFile={onCSV} style={{ marginTop: 12 }} />
        </div>
      )}

      <SubLabel>Data &amp; coach</SubLabel>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <FileButton label="Import Strong CSV" accept=".csv,text/csv" onFile={onCSV} />
        <FileButton label="Add coach routines" accept=".json" onFile={onRoutinesFile} icon={Sparkles} />
        <FileButton label="Import Apple Health" accept=".xml,text/xml" onFile={onAppleHealth} icon={Heart} />
        <button onClick={onBackup} style={ghostBtn}><Download size={16} /> Backup / share with coach</button>
        <FileButton label="Restore" accept=".json" onFile={onRestore} icon={Upload} />
      </div>
      <div style={{ color: C.muted, fontSize: 11.5, marginTop: 8, lineHeight: 1.5 }}>
        Tip: tap <b>Backup</b> to hand your history to the Gym Coach in Claude, then drop the routines it sends back in via <b>Add coach routines</b>.
        For Apple Health: Health app → profile icon → Export All Health Data → unzip → pick <b>export.xml</b> (large files take a few seconds).
      </div>
    </div>
  );
}

function HistoryScreen({ workouts, activity, gymName, U, openWorkoutId, setOpenWorkoutId, onDelete, onSaveAsRoutine, onFix }) {
  const [showAllActivity, setShowAllActivity] = useState(false);
  const prettyType = (t) => t.replace(/([a-z])([A-Z])/g, "$1 $2");
  const shownActivity = showAllActivity ? activity.slice(0, 50) : activity.slice(0, 5);
  const open = openWorkoutId && workouts.find((x) => x.id === openWorkoutId);
  const prMap = useMemo(() => prsByWorkout(workouts), [workouts]);
  if (open) {
    const openPRs = prMap.get(open.id) || [];
    const vol = open.exercises.reduce((a, e) => a + e.sets.reduce((x, s) => x + s.weight * s.reps, 0), 0);
    return (
      <div>
        <button onClick={() => setOpenWorkoutId(null)} style={{ ...ghostBtn, marginBottom: 10 }}><ChevronLeft size={16} />History</button>
        <Header title={open.name} sub={`${fmtDate(open.date)}${open.gym ? ` · ${gymName(open.gym)}` : ""}`} />
        <div style={{ display: "flex", gap: 16, marginBottom: 12 }}>
          <Stat label="Exercises" value={open.exercises.length} />
          <Stat label="Sets" value={open.exercises.reduce((a, e) => a + e.sets.length, 0)} />
          <Stat label="Volume" value={Math.round(vol).toLocaleString()} unit={U} color={C.cyan} />
        </div>
        {openPRs.length > 0 && (
          <div style={{ ...cardStatic, marginBottom: 10 }}>
            <div style={{ color: C.pr, fontSize: 13, fontWeight: 700, marginBottom: 6 }}>🏆 PRs this workout</div>
            {openPRs.map((pr) => (
              <div key={pr.name + pr.kind} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: C.muted, marginBottom: 3 }}>
                <span>{pr.name} · {prLabel(pr.kind)}</span>
                <span style={{ fontFamily: MONO }}>{pr.prior.toLocaleString()} → {pr.current.toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
        {open.exercises.map((e, i) => (
          <div key={i} style={{ ...cardStatic, marginBottom: 10 }}>
            <div style={{ color: C.ink, fontSize: 15, fontWeight: 600, marginBottom: 6 }}>
              {e.name}{openPRs.some((p) => p.name === e.name) && " 🏆"}
            </div>
            <div style={{ color: C.muted, fontSize: 11, fontFamily: MONO, marginBottom: 4 }}>
              Total {Math.round(e.sets.reduce((a, x) => a + x.weight * x.reps, 0)).toLocaleString()} {U}
            </div>
            {e.sets.map((s, j) => (
              <div key={j} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderTop: j ? `1px solid ${C.line}` : "none", fontSize: 13 }}>
                <span style={{ color: C.muted, fontFamily: MONO }}>Set {j + 1}</span>
                <span style={{ color: C.ink, fontFamily: MONO }}>{s.weight} {U} × {s.reps}</span>
              </div>
            ))}
          </div>
        ))}
        {!open.compact && open.id === newestWorkout(workouts).id && (
          <button onClick={() => onFix(open)} style={{ ...sheetBtn, width: "100%", marginBottom: 8 }}><Pencil size={16} />Fix this workout</button>
        )}
        <button onClick={() => onSaveAsRoutine(open)} style={primaryBtn}><ListChecks size={16} />Save as routine</button>
      </div>
    );
  }
  return (
    <div>
      <Header title="History" sub={`${workouts.length} workouts${activity.length ? ` · ${activity.length} Apple Health sessions` : ""}`} />
      {workouts.length === 0 && <div style={emptyBox}><div style={{ color: C.muted }}>Nothing logged yet. Start a workout or import your Strong history.</div></div>}
      {activity.length > 0 && (
        <div style={{ ...cardStatic, marginBottom: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ color: C.muted, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4 }}>
              <Heart size={11} style={{ verticalAlign: -1, marginRight: 4 }} />Apple Health activity
            </div>
            {activity.length > 5 && (
              <button onClick={() => setShowAllActivity((v) => !v)} style={{ background: "none", border: "none", color: C.amber, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                {showAllActivity ? "Show less" : `Show all (${Math.min(activity.length, 50)})`}
              </button>
            )}
          </div>
          {shownActivity.map((a) => (
            <div key={a.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "7px 0", borderBottom: `1px solid ${C.line}`, fontSize: 13 }}>
              <span style={{ color: C.ink }}>{prettyType(a.type)}</span>
              <span style={{ color: C.muted, fontFamily: MONO, whiteSpace: "nowrap" }}>
                {fmtShort(a.date)} · {a.duration}m{a.calories ? ` · ${a.calories} cal` : ""}
              </span>
            </div>
          ))}
        </div>
      )}
      {workouts.map((w) => {
        const totalSets = w.exercises.reduce((a, e) => a + e.sets.length, 0);
        const vol = w.exercises.reduce((a, e) => a + e.sets.reduce((x, s) => x + s.weight * s.reps, 0), 0);
        const wPRs = prMap.get(w.id) || [];
        return (
          <div key={w.id} onClick={() => setOpenWorkoutId(w.id)} style={{ ...cardStatic, marginBottom: 10, cursor: "pointer" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ color: C.ink, fontSize: 15, fontWeight: 600 }}>
                  {w.name} {w.imported && <span style={{ fontSize: 10, color: C.muted, border: `1px solid ${C.line}`, borderRadius: 6, padding: "1px 5px", marginLeft: 4 }}>imported</span>}
                </div>
                <div style={{ color: C.muted, fontSize: 12 }}>{fmtDate(w.date)}{w.gym ? ` · ${gymName(w.gym)}` : ""}</div>
              </div>
              <button onClick={(ev) => { ev.stopPropagation(); onDelete(w); }} style={miniBtn}><Trash2 size={14} /></button>
            </div>
            <div style={{ display: "flex", gap: 16, marginTop: 8 }}>
              <Stat label="Exercises" value={w.exercises.length} />
              <Stat label="Sets" value={totalSets} />
              <Stat label="Volume" value={Math.round(vol).toLocaleString()} unit={U} color={C.cyan} />
            </div>
            {wPRs.length > 0 && (
              <div style={{ marginTop: 8, color: C.pr, fontSize: 12, fontWeight: 700 }}>
                🏆 {wPRs.length} PR{wPRs.length > 1 ? "s" : ""}: {[...new Set(wPRs.map((p) => p.name))].join(", ")}
              </div>
            )}
            <div style={{ marginTop: 8, color: C.muted, fontSize: 12 }}>
              {w.exercises.map((e) => e.name).join(" · ")}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ProgressScreen({ workouts, meta, settings, U, gymName }) {
  const names = useMemo(() => {
    const counts = {};
    workouts.forEach((w) => w.exercises.forEach((e) => (counts[e.name] = (counts[e.name] || 0) + 1)));
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([n]) => n);
  }, [workouts]);
  const [sel, setSel] = useState("");
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("exercise");
  const [routineSel, setRoutineSel] = useState("");
  const routineList = meta.routines || [];
  const activeRoutine = routineList.find((r) => r.id === routineSel) || routineList[0] || null;
  useEffect(() => {
    if (!sel && names.length) setSel(names[0]);
  }, [names, sel]);
  const current = sel || names[0] || "";
  // no search text: the 10 most-logged exercises; searching looks through all of them
  const filtered = query ? names.filter((n) => n.toLowerCase().includes(query.toLowerCase())) : names.slice(0, 10);
  const [picked, setPicked] = useState(null); // {name, gym}: a gym chip tapped for that exercise; gym null = all
  const choice = useMemo(() => gymChoice(workouts, current, meta.activeGym), [workouts, current, meta.activeGym]);
  const gym = picked?.name === current && choice.options.includes(picked.gym) ? picked.gym : choice.start;
  const shown = useMemo(() => atGym(workouts, gym), [workouts, gym]);
  const sessions = current ? setsForExercise(shown, current) : [];
  const data = sessions.map((s) => ({ d: fmtShort(s.date), e1rm: Math.round(s.e1rm), top: Math.max(...s.sets.map((x) => x.weight)) }));
  const bestE = sessions.length ? Math.max(...sessions.map((s) => s.e1rm)) : 0;
  const bestW = sessions.length ? Math.max(...sessions.flatMap((s) => s.sets.map((x) => x.weight))) : 0;
  const maxR = sessions.length ? Math.max(...sessions.flatMap((s) => s.sets.map((x) => x.reps))) : 0;
  const target = current ? suggestTarget(shown, current, settings) : null;

  if (!names.length)
    return (
      <div>
        <Header title="Progress" />
        <div style={emptyBox}><div style={{ color: C.muted }}>Log or import workouts to see your strength curve.</div></div>
      </div>
    );

  return (
    <div>
      <Header title="Progress" />
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        {[["exercise", "Exercises"], ["routine", "Routines"]].map(([k, label]) => (
          <button key={k} onClick={() => setMode(k)} style={{ flex: 1, padding: "8px 12px", borderRadius: 999, border: `1px solid ${mode === k ? C.amber : C.line}`, background: mode === k ? C.amberDim : C.surface, color: mode === k ? C.amber : C.muted, fontSize: 13, cursor: "pointer" }}>
            {label}
          </button>
        ))}
      </div>
      {mode === "routine" ? (
        <div>
          {!routineList.length ? (
            <div style={emptyBox}><div style={{ color: C.muted }}>No routines yet. Build one to see its charts together.</div></div>
          ) : (
            <>
              <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 6, marginBottom: 10 }}>
                {routineList.map((r) => {
                  const on = activeRoutine && activeRoutine.id === r.id;
                  return (
                    <button key={r.id} onClick={() => setRoutineSel(r.id)} style={{ whiteSpace: "nowrap", padding: "8px 12px", borderRadius: 999, border: `1px solid ${on ? C.amber : C.line}`, background: on ? C.amberDim : C.surface, color: on ? C.amber : C.muted, fontSize: 13, cursor: "pointer" }}>
                      {r.name}
                    </button>
                  );
                })}
              </div>
              {(activeRoutine.exercises || []).map((ex) => {
                const ss = setsForExercise(isMachine(ex.name) ? atGym(workouts, activeRoutine.gym || "main") : workouts, ex.name);
                const dd = ss.map((x) => ({ d: fmtShort(x.date), e1rm: Math.round(x.e1rm) }));
                const first = ss.length ? Math.round(ss[0].e1rm) : 0;
                const last = ss.length ? Math.round(ss[ss.length - 1].e1rm) : 0;
                return (
                  <div key={ex.name} style={{ ...cardStatic, marginBottom: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
                      <div style={{ color: C.ink, fontSize: 14, fontWeight: 600 }}>{ex.name}</div>
                      {ss.length > 0 && (
                        <div style={{ color: last >= first ? C.cyan : C.muted, fontSize: 12, whiteSpace: "nowrap" }}>
                          {first}→{last}{U} e1RM
                        </div>
                      )}
                    </div>
                    {dd.length > 1 ? (
                      <div style={{ height: 110 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={dd} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                            <CartesianGrid stroke={C.line} vertical={false} />
                            <XAxis dataKey="d" tick={{ fill: C.muted, fontSize: 9 }} tickLine={false} axisLine={{ stroke: C.line }} />
                            <YAxis tick={{ fill: C.muted, fontSize: 9 }} tickLine={false} axisLine={false} width={34} {...yAxis(dd.map((x) => x.e1rm))} />
                            <Tooltip contentStyle={{ background: C.surface2, border: `1px solid ${C.line}`, borderRadius: 10, color: C.ink }} labelStyle={{ color: C.muted }} />
                            <Line type="monotone" dataKey="e1rm" stroke={C.amber} strokeWidth={2} dot={{ r: 2, fill: C.amber }} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div style={{ color: C.muted, fontSize: 12 }}>Need two logged sessions to chart a trend.</div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      ) : (<>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 12 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <Search size={16} color={C.muted} />
          <input
            type="text"
            placeholder="Search all exercises…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ flex: 1, border: `1px solid ${C.line}`, borderRadius: 14, padding: "10px 12px", fontSize: 14, color: C.ink, background: C.surface }}
          />
          {query && (
            <button onClick={() => setQuery("")} style={{ background: "none", border: "none", padding: 4, cursor: "pointer" }} aria-label="Clear filter">
              <X size={16} color={C.muted} />
            </button>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 6 }}>
          {filtered.map((n) => (
            <button key={n} onClick={() => setSel(n)} style={{ whiteSpace: "nowrap", padding: "8px 12px", borderRadius: 999, border: `1px solid ${current === n ? C.amber : C.line}`, background: current === n ? C.amberDim : C.surface, color: current === n ? C.amber : C.muted, fontSize: 13, cursor: "pointer" }}>
              {n}
            </button>
          ))}
          {!filtered.length && <div style={{ color: C.muted, fontSize: 13, padding: "8px 4px" }}>No exercises match.</div>}
        </div>
      </div>

      {choice.options.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ display: "flex", gap: 8, overflowX: "auto" }}>
            {choice.options.map((g) => (
              <button key={g ?? "all"} onClick={() => setPicked({ name: current, gym: g })} aria-pressed={gym === g} style={{ whiteSpace: "nowrap", minHeight: 40, padding: "8px 14px", borderRadius: 999, border: `1px solid ${gym === g ? C.amber : C.line}`, background: gym === g ? C.amberDim : C.surface, color: gym === g ? C.amber : C.muted, fontSize: 13, cursor: "pointer" }}>
                {g === null ? "All gyms" : gymName(g)}
              </button>
            ))}
          </div>
          {isMachine(current) && <div style={{ color: C.muted, fontSize: 12, marginTop: 6 }}>Machines differ between gyms, so each gym has its own trend.</div>}
        </div>
      )}

      <div style={{ ...cardStatic, marginBottom: 12 }}>
        <div style={{ display: "flex", gap: 16 }}>
          <Stat label="Best e1RM" value={Math.round(bestE)} unit={U} color={C.amber} />
          <Stat label="Top weight" value={bestW} unit={U} />
          <Stat label="Max reps" value={maxR} color={C.cyan} />
        </div>
        {target && (
          <div style={{ marginTop: 12, padding: "10px 12px", background: C.cyanDim, borderRadius: 10, color: C.cyan, fontSize: 13 }}>
            <Flame size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
            Next: <b>{target.sets}×{target.reps} @ {target.weight}{U}</b> — {target.note}
          </div>
        )}
      </div>

      {data.length > 1 ? (
        <div style={{ ...cardStatic, height: 240 }}>
          <div style={{ color: C.muted, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 8 }}>Estimated 1RM over time</div>
          <ResponsiveContainer width="100%" height="86%">
            <LineChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={C.line} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: C.muted, fontSize: 10 }} tickLine={false} axisLine={{ stroke: C.line }} />
              <YAxis tick={{ fill: C.muted, fontSize: 10 }} tickLine={false} axisLine={false} width={36} {...yAxis(data.map((x) => x.e1rm))} />
              <Tooltip contentStyle={{ background: C.surface2, border: `1px solid ${C.line}`, borderRadius: 10, color: C.ink }} labelStyle={{ color: C.muted }} />
              <Line type="monotone" dataKey="e1rm" stroke={C.amber} strokeWidth={2.5} dot={{ r: 2, fill: C.amber }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div style={emptyBox}><div style={{ color: C.muted }}>Need at least two sessions of {current}{gym !== null && choice.options.length > 0 ? ` at ${gymName(gym)}` : ""} to chart a trend.</div></div>
      )}
      </>)}
    </div>
  );
}

function RoutinesScreen({ meta, U, onStart, onDelete, onEdit, onCopy, onLoadStarters }) {
  const RoutineCard = (r) => (
    <div key={r.id} style={{ ...cardStatic, marginBottom: 10 }}>
      <div style={{ color: C.ink, fontSize: 15, fontWeight: 600 }}>{r.name}</div>
      <div style={{ margin: "6px 0 10px" }}>
        {r.exercises.map((e, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "4px 0", color: C.muted, fontSize: 13 }}>
            <span style={{ color: C.ink }}>{e.name}</span>
            <span style={{ fontFamily: MONO, whiteSpace: "nowrap" }}>{numbersText(e, U)}</span>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={() => onStart(r)} style={{ ...cardBtn, color: C.amber, borderColor: C.amber }}><Play size={14} />Start</button>
        <button onClick={() => onEdit(r)} style={cardBtn}><Pencil size={14} />Edit</button>
        <button onClick={() => onCopy(r)} style={cardBtn}><Copy size={14} />Copy</button>
        <button onClick={() => onDelete(r)} style={{ ...cardBtn, flex: "0 0 44px" }} aria-label={`Delete ${r.name}`}><Trash2 size={14} /></button>
      </div>
    </div>
  );
  return (
    <div>
      <Header title="Routines" sub={`${meta.routines.length} saved`} />
      <button onClick={() => onEdit(null)} style={{ ...sheetBtn, width: "100%" }}><Plus size={16} />New routine</button>
      {meta.routines.length === 0 && (
        <div style={emptyBox}>
          <div style={{ color: C.ink, fontWeight: 600 }}>No routines yet</div>
          <div style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>Load starters built from your history, or finish any workout and tap “Save as routine.”</div>
          <button onClick={onLoadStarters} style={{ ...primaryBtn, marginTop: 14 }}>Load starter routines (Main + HOA)</button>
        </div>
      )}
      {meta.gyms.map((g) => {
        const rs = meta.routines.filter((r) => (r.gym || "main") === g.id);
        if (!rs.length) return null;
        return (
          <div key={g.id}>
            <SubLabel>{g.name}</SubLabel>
            {rs.map(RoutineCard)}
          </div>
        );
      })}
      {meta.routines.length > 0 && (
        <div style={{ color: C.muted, fontSize: 12, marginTop: 8, lineHeight: 1.5 }}>
          Workouts start at what you lifted last time. Change an exercise's numbers here and the next workout starts at those instead.
        </div>
      )}
    </div>
  );
}

/* ------------------------------ shells/atoms ----------------------------- */
function Shell({ children }) {
  return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.ink, fontFamily: SANS }}>
      <div style={{ maxWidth: 480, margin: "0 auto", position: "relative" }}>{children}</div>
    </div>
  );
}
const Header = ({ title, sub }) => (
  <div style={{ marginBottom: 16 }}>
    <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.5 }}>{title}</div>
    {sub && <div style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>{sub}</div>}
  </div>
);
const SubLabel = ({ children }) => (
  <div style={{ color: C.muted, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.6, margin: "18px 0 8px" }}>{children}</div>
);
function Sheet({ children, onClose, title }) {
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 60, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 480, background: C.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTop: `1px solid ${C.line}`, padding: 16, maxHeight: "80vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontSize: 17, fontWeight: 700 }}>{title}</div>
          <button onClick={onClose} style={miniBtn}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
function FileButton({ label, accept, onFile, icon: Icon = Upload, style }) {
  const ref = useRef();
  return (
    <>
      <button onClick={() => ref.current.click()} style={{ ...ghostBtn, ...style }}>
        <Icon size={16} /> {label}
      </button>
      <input ref={ref} type="file" accept={accept} style={{ display: "none" }}
        onChange={(e) => { if (e.target.files[0]) onFile(e.target.files[0]); e.target.value = ""; }} />
    </>
  );
}

/* styles */
const primaryBtn = { width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: C.amber, color: C.onAccent, border: "none", borderRadius: 16, padding: "14px", fontSize: 15, fontWeight: 700, cursor: "pointer", margin: "4px 0", boxShadow: "0 2px 8px rgba(37,99,235,.22)" };
const ghostBtn = { display: "flex", alignItems: "center", gap: 6, background: C.surface, color: C.ink, border: `1px solid ${C.line}`, borderRadius: 12, padding: "10px 14px", fontSize: 13, cursor: "pointer" };
const sheetBtn = { ...ghostBtn, justifyContent: "center", padding: "13px", borderRadius: 14, fontSize: 14, fontWeight: 600 };
const cardBtn = { ...ghostBtn, flex: 1, justifyContent: "center", height: 44, padding: 0, fontWeight: 600 };
const card = { width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 16, padding: "14px", marginBottom: 10, cursor: "pointer", textAlign: "left", boxShadow: C.shadow };
const cardStatic = { background: C.surface, border: `1px solid ${C.line}`, borderRadius: 16, padding: "14px", boxShadow: C.shadow };
const rowBtn = { width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", background: "transparent", border: "none", borderBottom: `1px solid ${C.line}`, padding: "12px 2px", cursor: "pointer", textAlign: "left" };
const miniBtn = { background: C.surface2, border: `1px solid ${C.line}`, color: C.muted, borderRadius: 10, padding: "6px 8px", fontSize: 12, cursor: "pointer", display: "flex", alignItems: "center", gap: 4 };
const emptyBox = { ...cardStatic, textAlign: "center", padding: "28px 18px", marginTop: 12 };
const navWrap = { position: "fixed", bottom: 0, left: 0, right: 0, maxWidth: 480, margin: "0 auto", background: C.surface, borderTop: `1px solid ${C.line}`, display: "flex", padding: "8px 0 calc(12px + env(safe-area-inset-bottom))", zIndex: 30, boxShadow: "0 -2px 12px rgba(20,22,30,.05)" };
const navBtn = (active) => ({ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", background: "transparent", border: "none", color: active ? C.amber : C.muted, cursor: "pointer", padding: "4px 0" });
