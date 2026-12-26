/* A finished exam's lifts are also saved as one workout, `exam_<examId>` (`~2`, `~3` after a fix or correction). */
const PREFIX = "exam_";
export const examWorkoutId = (examId: string) => PREFIX + examId;
/** A test set, not a working session: never the "last time" numbers or the workout to repeat. */
export const isExamWorkout = (w: { id?: string }) => !!w.id?.startsWith(PREFIX);
/** The exam a workout came from, or null. */
export const examOf = (workoutId: string) => (workoutId.startsWith(PREFIX) ? workoutId.slice(PREFIX.length).replace(/~\d+$/, "") : null);
