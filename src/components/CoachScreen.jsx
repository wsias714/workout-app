import React, { useEffect, useMemo, useState } from "react";
import { muscleStatuses } from "../lib/levels.ts";
import AboutYou from "./coach/AboutYou";
import BodyTab from "./coach/BodyTab";
import ExamSession from "./coach/ExamSession";
import ExamTab from "./coach/ExamTab";
import ExamTest from "./coach/ExamTest";
import MuscleScreen from "./coach/MuscleScreen";
import NotesTab from "./coach/NotesTab";
import Sources from "./coach/Sources";
import { Segments, Title } from "./coach/ui";

/* Kept while the app is open, so checking another tab in the middle of an exam doesn't lose your place. */
const place = { segment: "body", view: null, scroll: 0 };

/** `view` is a page on top of the three segments: a muscle, about you, sources, an exam session or one test. */
export default function CoachScreen({ workouts, meta, setMeta, setLib, flash, ...notes }) {
  const [segment, setSegment] = useState(place.segment);
  const [view, setView] = useState(place.view);

  const go = (next) => {
    if (!view && next) place.scroll = window.scrollY;
    setView(next);
  };
  useEffect(() => {
    place.segment = segment;
    place.view = view;
  }, [segment, view]);
  useEffect(() => { window.scrollTo(0, view ? 0 : place.scroll); }, [view]);

  const { profile, bodyweight, exams, settings, customExercises, gyms } = meta;
  const body = useMemo(() => ({
    profile, bodyweight: bodyweight ?? [], exams: exams ?? [], unit: settings.unit === "kg" ? "kg" : "lb", step: settings.increment > 0 ? settings.increment : 5, now: Date.now(),
  }), [profile, bodyweight, exams, settings.unit, settings.increment, workouts]);
  const sorted = profile?.sorted;
  const workOpts = useMemo(() => ({ sorted, custom: customExercises }), [sorted, customExercises]);
  const statuses = useMemo(() => muscleStatuses(workouts, body), [workouts, body]);

  const shared = { workouts, body, statuses, workOpts, setMeta, setLib, flash, go };
  const exam = view?.exam && body.exams.find((e) => e.id === view.exam); // gone if it was deleted on another phone

  if (view?.kind === "muscle") return <MuscleScreen id={view.id} gymName={(id) => gyms.find((g) => g.id === id)?.name} {...shared} />;
  if (view?.kind === "about") return <AboutYou {...shared} />;
  if (view?.kind === "sources") return <Sources go={go} />;
  if (view?.kind === "session" && exam) return <ExamSession exam={exam} session={view.session} {...shared} />;
  if (view?.kind === "test" && exam) {
    const toSession = view.back === "session";
    return (
      <ExamTest exam={exam} id={view.test} {...shared} back={toSession ? (view.session ? `Session ${view.session}` : "All tests") : "Exam"}
        onDone={() => go(toSession ? { kind: "session", exam: exam.id, session: view.session } : null)} />
    );
  }

  return (
    <div>
      <Title>Coach</Title>
      <Segments value={segment} onChange={(s) => { place.scroll = 0; setSegment(s); window.scrollTo(0, 0); }} options={[["body", "Body"], ["exam", "Exam"], ["notes", "Notes"]]} />
      {segment === "body" && <BodyTab {...shared} />}
      {segment === "exam" && <ExamTab {...shared} />}
      {segment === "notes" && <NotesTab workouts={workouts} workOpts={workOpts} {...notes} />}
    </div>
  );
}
