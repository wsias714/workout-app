import { test } from "node:test";
import assert from "node:assert/strict";
import { TOMBSTONE_DAYS, mergeData, pruneTombstones, sameData, withTomb } from "./merge.ts";
import { parseData } from "./remote.ts";
import { addExam, deleteExam, deleteWeight, finishExam, logWeight, saveProfile, saveResult } from "../lib/bodyMeta.ts";
import type { Exam, GymData, Meta } from "./types.ts";

/* Invented numbers throughout. */
const meta = (over: Partial<Meta> = {}): Meta => ({ gyms: [{ id: "main", name: "Main Gym" }], activeGym: "main", routines: [], customExercises: [], settings: { unit: "lb" }, ...over });
const data = (m: Meta = meta()): GymData => ({ workouts: [], meta: m, activity: [] });
const exam = (id: string): Exam => ({ id, started: "2026-03-01T10:00:00.000Z", results: {}, updated: 10 });
const r = (value: number | null) => ({ value, date: "2026-03-01T10:00:00.000Z", src: "exam" as const });
const both = (a: Meta, b: Meta) => {
  const ab = mergeData(data(a), data(b));
  const ba = mergeData(data(b), data(a));
  assert.ok(sameData(ab, ba), "merge(a, b) and merge(b, a) agree");
  assert.ok(sameData(mergeData(ab, data(b)), ab), "merging again changes nothing");
  assert.ok(sameData(mergeData(ab, ab), ab));
  return ab.meta;
};

test("profile: later edit wins whole, apart from settings", () => {
  const a = { ...saveProfile(meta(), { birthYear: 1990, table: "m" }, 100), settings: { unit: "kg" }, settingsAt: 900 };
  const b = saveProfile(meta(), { birthYear: 1991, table: "w", compare: "peak" }, 200);
  const m = both(a, b);
  assert.deepEqual(m.profile, { compare: "peak", birthYear: 1991, table: "w", updated: 200 });
  assert.deepEqual(m.settings, { unit: "kg" });
  assert.equal(both(a, meta()).profile!.birthYear, 1990);
});

test("profile: a tie is settled the same way on both phones", () => {
  both(saveProfile(meta(), { birthYear: 1990 }, 5), saveProfile(meta(), { birthYear: 1991 }, 5));
});

test("body weight: union by day, a same-day edit replaces the first", () => {
  const a = logWeight(logWeight(meta(), { date: "2026-03-01", weight: 201, unit: "lb" }, 10), { date: "2026-03-08", weight: 200, unit: "lb" }, 20);
  const b = logWeight(logWeight(meta(), { date: "2026-03-01", weight: 199, unit: "lb" }, 30), { date: "2026-03-15", weight: 198, unit: "lb" }, 40);
  assert.deepEqual(both(a, b).bodyweight!.map((x) => [x.date, x.weight]), [["2026-03-01", 199], ["2026-03-08", 200], ["2026-03-15", 198]]);
  assert.equal(logWeight(a, { date: "2026-03-08", weight: 190, unit: "lb" }, 21).bodyweight!.length, 2);
});

test("body weight: a deleted day stays deleted from a stale copy, but can be logged again", () => {
  const stale = logWeight(meta(), { date: "2026-03-01", weight: 999, unit: "lb" }, 10);
  const gone = deleteWeight(stale, "bw_2026-03-01", 20);
  assert.equal(both(stale, gone).bodyweight, undefined);
  const again = logWeight(gone, { date: "2026-03-01", weight: 200, unit: "lb" }, 20); // same millisecond as the delete
  assert.equal(both(stale, again).bodyweight![0].weight, 200);
  assert.equal(both(gone, again).bodyweight![0].weight, 200);
});

test("body weight: deleting an entry stamped ahead of this phone's clock still deletes it", () => {
  const ahead = logWeight(meta(), { date: "2026-03-01", weight: 200, unit: "lb" }, 5000);
  assert.equal(both(ahead, deleteWeight(ahead, "bw_2026-03-01", 10)).bodyweight, undefined);
});

test("exam: two phones filling different tests lose nothing, and the later entry wins per test", () => {
  const start = addExam(meta(), exam("e1"));
  const a = saveResult(saveResult(start, "e1", "squat", r(200), 50), "e1", "plank", r(60), 100);
  const b = saveResult(saveResult(start, "e1", "squat", r(210), 60), "e1", "grip", r(45), 40);
  const m = both(a, b).exams![0];
  assert.deepEqual(Object.fromEntries(Object.entries(m.results).map(([k, v]) => [k, v.value])), { squat: 210, plank: 60, grip: 45 });
});

test("exam: a cleared result is not brought back by the older value", () => {
  const start = saveResult(addExam(meta(), exam("e1")), "e1", "squat", r(200), 50);
  const cleared = saveResult(start, "e1", "squat", r(null), 60);
  assert.equal(both(start, cleared).exams![0].results.squat.value, null);
});

test("exam: finished and body weight follow the later edit", () => {
  const start = addExam(meta(), { ...exam("e1"), bw: 200, bwUnit: "lb" });
  const done = finishExam(start, "e1", 1000);
  assert.ok(both(start, done).exams![0].finished);
  assert.equal(both(start, done).exams![0].bw, 200);
});

test("exam: a tie on `updated` with different results still merges the same both ways", () => {
  const e = (over: Partial<Exam>) => meta({ exams: [{ ...exam("e1"), ...over }] });
  both(e({ bw: 200, results: { squat: { ...r(1), at: 5 } } }), e({ bw: 190, results: { squat: { ...r(2), at: 5 } } }));
});

test("exam: a delete is final, even against a later edit elsewhere", () => {
  const start = addExam(addExam(meta(), exam("e1")), exam("e2"));
  const gone = deleteExam(start, "e1", 100);
  const edited = saveResult(start, "e1", "squat", r(200), 500);
  assert.deepEqual(both(gone, edited).exams!.map((e) => e.id), ["e2"]);
});

test("merge is associative across three phones", () => {
  const start = addExam(logWeight(meta(), { date: "2026-03-01", weight: 200, unit: "lb" }, 1), exam("e1"));
  const xs = [
    data(saveResult(deleteWeight(start, "bw_2026-03-01", 30), "e1", "squat", r(200), 50)),
    data(saveProfile(saveResult(start, "e1", "squat", r(190), 70), { birthYear: 1990 }, 5)),
    data(deleteExam(logWeight(start, { date: "2026-03-01", weight: 180, unit: "lb" }, 40), "e9", 9)),
  ];
  const left = mergeData(mergeData(xs[0], xs[1]), xs[2]);
  const right = mergeData(xs[0], mergeData(xs[1], xs[2]));
  assert.ok(sameData(left, right));
  assert.equal(left.meta.bodyweight![0].weight, 180);
});

test("tombstones: every kind survives a merge and expires on its own clock", () => {
  const now = Date.UTC(2026, 9, 11);
  const old = now - (TOMBSTONE_DAYS + 1) * 86_400_000;
  let m = meta();
  for (const kind of ["workouts", "routines", "bodyweight", "exams"] as const) m = withTomb(withTomb(m, kind, "old", old), kind, "fresh", now);
  const merged = mergeData(data(), data(m));
  const p = pruneTombstones(merged, now);
  for (const kind of ["workouts", "routines", "bodyweight", "exams"] as const) assert.deepEqual(Object.keys(p.meta.tomb![kind]!), ["fresh"], kind);
  assert.equal(pruneTombstones(p, now), p);
});

test("everything survives the trip through data.json", () => {
  const m = deleteWeight(logWeight(addExam(saveProfile(meta(), { table: "w" }, 1), exam("e1")), { date: "2026-03-01", weight: 200, unit: "lb" }, 1), "bw_2020-01-01", 2);
  const back = parseData(JSON.stringify(data(m)));
  assert.ok(sameData(back, data(m)));
  assert.deepEqual(back.meta.exams, m.exams);
});

test("a file or backup without the new fields merges, compares equal, and gains nothing", () => {
  const legacy = data();
  const m = mergeData(legacy, data());
  for (const k of ["profile", "bodyweight", "exams"]) assert.ok(!(k in m.meta), k);
  assert.deepEqual(Object.keys(m.meta.tomb!).sort(), ["routines", "workouts"]); // an older app would see a change otherwise
  assert.ok(sameData(m, legacy));
  assert.ok(sameData(data(meta({ bodyweight: [], exams: [] })), legacy));
  const mine = logWeight(meta(), { date: "2026-03-01", weight: 200, unit: "lb" }, 1);
  assert.equal(both(mine, meta()).bodyweight!.length, 1);
});
