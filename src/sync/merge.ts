import type { Activity, BodyWeight, Exam, ExamResult, GymData, Meta, Profile, Routine, Tomb, TombKind, Workout } from "./types.ts";

/* Pure, deterministic merge of two copies of the gym data (phone vs Dropbox, or two phones).
   Rules, per the sync design:
   - workouts: union by id. They are never edited, only added or deleted, so there are no field conflicts.
   - routines: union by id, later `updated` wins. A delete is a tombstone that beats any edit older than it.
   - settings: one object, later `settingsAt` wins as a whole.
   - customExercises by name, gyms by id, activity by id: plain unions.
   - profile: one object, later `updated` wins as a whole. Apart from settings, so a rest-timer edit can't undo it.
   - bodyweight: union by id (one a day), later `updated` wins. A delete beats entries up to its own time.
   - exams: union by id; `results` merge per test, later `at` wins; the rest from the later `updated`. A delete is final.
   - activeGym is a per-device preference: always the local side's.
   - A compact (rolled-up) workout beats its full twin. Compacting is a deliberate, one-way size decision.
   Merge never drops data except what a tombstone says was deleted. */

/** Must exceed the longest time a device can stay offline, or a deleted item reappears from it. */
export const TOMBSTONE_DAYS = 180;
const DAY = 86_400_000;

/** JSON with sorted keys, so two equal objects built in different key order compare equal. */
const canon = (x: unknown): string =>
  JSON.stringify(x, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
/** Deterministic tie-break so merge(a, b) and merge(b, a) agree. */
const pick = <T>(a: T, b: T): T => (canon(a) <= canon(b) ? a : b);

const TOMB_KINDS: TombKind[] = ["workouts", "routines", "bodyweight", "exams"];
const emptyTomb = (): Tomb => ({ workouts: {}, routines: {} });

function mergeTomb(a: Meta["tomb"], b: Meta["tomb"]): Tomb {
  const out = emptyTomb();
  for (const src of [a, b]) {
    for (const kind of TOMB_KINDS) {
      for (const [id, t] of Object.entries(src?.[kind] ?? {})) {
        const m = (out[kind] ??= {});
        if (!(m[id] >= t)) m[id] = t;
      }
    }
  }
  return out;
}

const list = <T>(x: T[] | undefined): T[] => (Array.isArray(x) ? x : []);
const byIdAsc = (x: { id: string }, y: { id: string }) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0);
/** The one with the later stamp; a tie goes to `pick`, so both sides agree. */
const later = <T>(a: T, b: T, at: (x: T) => number | undefined): T => {
  const ta = at(a) ?? 0;
  const tb = at(b) ?? 0;
  return ta > tb ? a : tb > ta ? b : pick(a, b);
};

function mergeProfile(a: Profile | undefined, b: Profile | undefined): Profile | undefined {
  return a && b ? later(a, b, (p) => p.updated) : (a ?? b);
}

function mergeBodyweight(a: BodyWeight[], b: BodyWeight[], tomb: Record<string, number> = {}): BodyWeight[] {
  const out = new Map<string, BodyWeight>();
  for (const x of [...a, ...b]) {
    if (tomb[x.id] >= (x.updated ?? 0)) continue;
    const have = out.get(x.id);
    out.set(x.id, have ? later(have, x, (e) => e.updated) : x);
  }
  return [...out.values()].sort(byIdAsc);
}

function mergeExam(a: Exam, b: Exam): Exam {
  const results: Record<string, ExamResult> = { ...a.results };
  for (const [test, r] of Object.entries(b.results ?? {})) {
    results[test] = Object.hasOwn(results, test) ? later(results[test], r, (x) => x.at) : r;
  }
  // Compare without `results`, or a tie on `updated` could pick by something the merge has already settled.
  const { results: _a, ...ha } = a;
  const { results: _b, ...hb } = b;
  void _a;
  void _b;
  return { ...later(ha, hb, (e) => e.updated), results };
}

function mergeExams(a: Exam[], b: Exam[], tomb: Record<string, number> = {}): Exam[] {
  const out = new Map<string, Exam>();
  for (const x of [...a, ...b]) {
    if (Object.hasOwn(tomb, x.id)) continue;
    const have = out.get(x.id);
    out.set(x.id, have ? mergeExam(have, x) : x);
  }
  return [...out.values()].sort(byIdAsc);
}

function mergeWorkout(a: Workout, b: Workout): Workout {
  if (!!a.compact !== !!b.compact) return a.compact ? a : b;
  return pick(a, b);
}

const byDateDesc = (x: { date: string; id: string }, y: { date: string; id: string }) =>
  x.date < y.date ? 1 : x.date > y.date ? -1 : x.id < y.id ? -1 : x.id > y.id ? 1 : 0;

export function mergeData(local: GymData, remote: GymData): GymData {
  const tomb = mergeTomb(local.meta.tomb, remote.meta.tomb);

  const w = new Map<string, Workout>();
  for (const x of [...local.workouts, ...remote.workouts]) {
    if (tomb.workouts[x.id]) continue;
    const have = w.get(x.id);
    w.set(x.id, have ? mergeWorkout(have, x) : x);
  }

  const r = new Map<string, Routine>();
  for (const x of [...local.meta.routines, ...remote.meta.routines]) {
    const have = r.get(x.id);
    if (!have) r.set(x.id, x);
    else {
      const ua = have.updated ?? 0;
      const ub = x.updated ?? 0;
      r.set(x.id, ua > ub ? have : ub > ua ? x : pick(have, x));
    }
  }
  for (const [id, x] of r) {
    const t = tomb.routines[id];
    if (t !== undefined && t >= (x.updated ?? 0)) r.delete(id);
  }

  const gyms = new Map<string, Meta["gyms"][number]>();
  for (const g of [...local.meta.gyms, ...remote.meta.gyms]) if (!gyms.has(g.id)) gyms.set(g.id, g);
  const custom = new Map<string, Meta["customExercises"][number]>();
  for (const c of [...local.meta.customExercises, ...remote.meta.customExercises]) if (!custom.has(c.name)) custom.set(c.name, c);

  const la = local.meta.settingsAt ?? 0;
  const ra = remote.meta.settingsAt ?? 0;
  const settings =
    la > ra ? local.meta.settings : ra > la ? remote.meta.settings : pick(local.meta.settings, remote.meta.settings);

  const act = new Map<string, Activity>();
  for (const x of [...local.activity, ...remote.activity]) {
    const have = act.get(x.id);
    act.set(x.id, have ? pick(have, x) : x);
  }

  // A monthly total already counts its month's sessions; a phone still holding them must not add them back.
  for (const [id, x] of act) if (!id.startsWith("am_") && act.has(`am_${x.date.slice(0, 7)}_${x.type}`)) act.delete(id);

  const profile = mergeProfile(local.meta.profile, remote.meta.profile);
  const bodyweight = mergeBodyweight(list(local.meta.bodyweight), list(remote.meta.bodyweight), tomb.bodyweight);
  const exams = mergeExams(list(local.meta.exams), list(remote.meta.exams), tomb.exams);

  const { profile: _p, bodyweight: _w, exams: _e, ...rest } = { ...remote.meta, ...local.meta };
  void _p;
  void _w;
  void _e;
  const meta: Meta = {
    ...rest,
    ...(profile && { profile }),
    ...(bodyweight.length && { bodyweight }),
    ...(exams.length && { exams }),
    gyms: [...gyms.values()],
    activeGym: local.meta.activeGym,
    routines: [...r.values()],
    customExercises: [...custom.values()],
    settings,
    settingsAt: Math.max(la, ra),
    tomb,
  };
  return { workouts: [...w.values()].sort(byDateDesc), meta, activity: [...act.values()].sort(byDateDesc) };
}

/** Order-insensitive fingerprint, ignoring per-device fields, for "did anything change?" */
function normal(d: GymData): string {
  const { activeGym: _ignored, ...meta } = d.meta;
  void _ignored;
  const byId = <T extends { id: string }>(xs: T[] | undefined) => [...list(xs)].sort(byIdAsc);
  return canon({
    workouts: byId(d.workouts),
    activity: byId(d.activity),
    meta: {
      ...meta,
      routines: byId(meta.routines),
      gyms: byId(meta.gyms),
      customExercises: [...meta.customExercises].sort((a, b) => (a.name < b.name ? -1 : 1)),
      tomb: Object.fromEntries(TOMB_KINDS.map((k) => [k, meta.tomb?.[k] ?? {}])),
      settingsAt: meta.settingsAt ?? 0,
      profile: meta.profile ?? {},
      bodyweight: byId(meta.bodyweight),
      exams: byId(meta.exams),
    },
  });
}
export const sameData = (a: GymData, b: GymData) => a === b || normal(a) === normal(b);

/** Drop tombstones older than TOMBSTONE_DAYS. Run before writing to Dropbox, never inside merge. */
export function pruneTombstones(d: GymData, nowMs: number): GymData {
  const t = d.meta.tomb;
  if (!t) return d;
  const cutoff = nowMs - TOMBSTONE_DAYS * DAY;
  const keep = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).filter(([, ts]) => ts >= cutoff));
  const next = emptyTomb();
  let same = true;
  for (const kind of TOMB_KINDS) {
    const old = t[kind];
    if (!old) continue;
    next[kind] = keep(old);
    if (Object.keys(next[kind]).length !== Object.keys(old).length) same = false;
  }
  return same ? d : { ...d, meta: { ...d.meta, tomb: next } };
}

/** Record a delete. Call this next to the code that removes the item. */
export function withTomb(meta: Meta, kind: TombKind, id: string, nowMs: number): Meta {
  const t = meta.tomb ?? emptyTomb();
  return { ...meta, tomb: { ...t, [kind]: { ...t[kind], [id]: nowMs } } };
}
