/* Every edit to profile, body weight and exams goes through here, so the stamps sync relies on are never forgotten.
   A new stamp is always later than the one it replaces, even when this phone's clock runs behind. */
import { withTomb } from "../sync/merge.ts";
import type { BodyWeight, Exam, ExamResult, Meta, Profile } from "../sync/types.ts";

const after = (now: number, ...olds: (number | undefined)[]) => Math.max(now, ...olds.map((o) => (o ?? 0) + 1));

export function saveProfile(meta: Meta, patch: Partial<Profile>, now: number): Meta {
  const old = meta.profile;
  return { ...meta, profile: { compare: "age", ...old, ...patch, updated: after(now, old?.updated) } };
}

export const localDay = (now: number) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function logWeight(meta: Meta, entry: { date: string; weight: number; unit: "lb" | "kg" }, now: number): Meta {
  const id = `bw_${entry.date}`;
  const list = meta.bodyweight ?? [];
  const old = list.find((b) => b.id === id);
  const next: BodyWeight = { id, ...entry, updated: after(now, old?.updated, meta.tomb?.bodyweight?.[id]) };
  return { ...meta, bodyweight: [...list.filter((b) => b.id !== id), next].sort((a, b) => (a.id < b.id ? -1 : 1)) };
}

export function deleteWeight(meta: Meta, id: string, now: number): Meta {
  const old = meta.bodyweight?.find((b) => b.id === id);
  const rest = (meta.bodyweight ?? []).filter((b) => b.id !== id);
  return withTomb({ ...meta, bodyweight: rest }, "bodyweight", id, Math.max(now, old?.updated ?? 0));
}

export const updateExam = (meta: Meta, id: string, fn: (e: Exam) => Exam): Meta =>
  ({ ...meta, exams: (meta.exams ?? []).map((e) => (e.id === id ? fn(e) : e)) });

export const addExam = (meta: Meta, exam: Exam): Meta => ({ ...meta, exams: [...(meta.exams ?? []), exam] });

export function saveResult(meta: Meta, examId: string, test: string, result: Omit<ExamResult, "at">, now: number): Meta {
  return updateExam(meta, examId, (e) => ({
    ...e, results: { ...e.results, [test]: { ...result, at: after(now, e.results[test]?.at) } }, updated: after(now, e.updated),
  }));
}
export const finishExam = (meta: Meta, id: string, now: number): Meta =>
  updateExam(meta, id, (e) => ({ ...e, finished: new Date(now).toISOString(), updated: after(now, e.updated) }));
export const deleteExam = (meta: Meta, id: string, now: number): Meta =>
  withTomb({ ...meta, exams: (meta.exams ?? []).filter((e) => e.id !== id) }, "exams", id, now);
