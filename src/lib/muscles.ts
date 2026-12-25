/* Which muscles an exercise trains. A set counts 1 for each "full" muscle and 0.5 for each "half" muscle
   (the fractional set count of Pelland et al., SportRxiv 460). Full or half per exercise is an anatomical
   judgment call, not a published table. These weights only drive weekly volume, never a strength level. */

export const MUSCLES = [
  "chest", "frontdelt", "siderear", "upperback", "lats", "lowerback", "biceps", "triceps",
  "forearms", "abs", "glutes", "quads", "hams", "adductors", "calves",
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const MUSCLE_NAMES: Record<Muscle, string> = {
  chest: "Chest", frontdelt: "Front shoulders", siderear: "Side and rear shoulders", upperback: "Upper back",
  lats: "Lats", lowerback: "Lower back", biceps: "Biceps", triceps: "Triceps", forearms: "Forearms and grip",
  abs: "Abs and obliques", glutes: "Glutes", quads: "Quads", hams: "Hamstrings", adductors: "Adductors", calves: "Calves",
};

export interface Work { full: Muscle[]; half: Muscle[] }
type Row = [full: string, half: string, names: string[]];

// Every exercise name in the imported history, the home gym program and the app's own library.
const TABLE: Row[] = [
  ["chest", "frontdelt triceps", ["Bench Press (Barbell)", "Dumbbell Bench Press", "Incline Bench Press (Barbell)", "Decline Bench Press (Barbell)", "Incline Chest Press (Machine)", "Chest Press (Machine)", "Decline Press (Plated)", "Seated Press - Plate"]],
  ["chest", "frontdelt", ["Pec Deck (Machine)", "Chest Fly (Band)", "Chest Fly (Dumbbell)"]],
  ["chest", "frontdelt triceps abs", ["Push Up"]],
  ["chest triceps", "frontdelt", ["Chest Dip"]],
  ["frontdelt", "siderear triceps", ["Shoulder Press (Plate Loaded)", "Shoulder Press (Machine)", "Overhead Press (Dumbbell)", "Seated Overhead Press (Dumbbell)", "Arnold Press (Dumbbell)"]],
  ["frontdelt", "siderear", ["Front Raise (Dumbbell)"]],
  ["siderear", "frontdelt", ["Lateral Raise (Dumbbell)"]],
  ["siderear", "upperback", ["Deltoid Fly"]],
  ["lats", "upperback biceps", ["Lat Pulldown (Machine)", "Lat Pulldown (Cable)"]],
  ["lats", "upperback biceps forearms", ["Pull Up", "Pull Up (Band)"]],
  ["upperback", "lats biceps siderear", ["Vertical Row", "High Row (Plated)", "Seated Row (Machine)", "Seated Row (Cable)", "Incline Row (Dumbbell)"]],
  ["lats", "upperback biceps siderear", ["Bent Over One Arm Row (Dumbbell)"]],
  ["upperback", "lats biceps siderear lowerback", ["Bent Over Row (Barbell)"]],
  ["upperback", "forearms", ["Shrug (Machine)", "Shrug (Barbell)"]],
  ["lowerback", "glutes hams", ["Back Extension"]],
  ["lowerback", "glutes", ["Back Extension (Machine)"]],
  ["biceps", "forearms", ["Bicep Curl (Cable)", "Bicep Curl (Dumbbell)", "Bicep Curl (Barbell)", "Preacher Curl (Barbell)"]],
  ["triceps", "", ["Triceps Pushdown (Cable - Straight Bar)", "Triceps Extension", "Triceps Extension (Dumbbell)", "Triceps Extension (Machine)"]],
  ["forearms", "", ["Seated Palms Up Wrist Curl (Dumbbell)"]],
  ["abs", "", ["Decline Crunch", "Crunch (Stability Ball)"]],
  ["quads", "glutes adductors lowerback", ["Squat (Barbell)"]],
  ["quads", "glutes adductors", ["Squat (Bodyweight)", "Hack Squat", "Leg Press", "Seated Leg Press (Machine)"]],
  ["quads", "", ["Leg Extension (Machine)"]],
  ["quads glutes", "hams adductors", ["Lunge (Barbell)", "Lunge (Dumbbell)"]],
  ["hams glutes lowerback", "quads upperback forearms", ["Deadlift (Barbell)", "Deadlift (Smith Machine)"]],
  ["hams glutes", "lowerback adductors", ["Single Leg Deadlift / Lunge (KB)"]],
  ["glutes", "hams", ["Hip Thrust (Barbell)", "Glute Kickback (Machine)"]],
  ["glutes", "", ["Hip Abductor (Machine)"]],
  ["adductors", "", ["Hip Adductor (Machine)"]],
  ["hams", "", ["Seated Leg Curl (Machine)"]],
  ["hams", "calves", ["Lying Leg Curl (Machine)"]],
  ["calves", "", ["Seated Calf Raise (Plate Loaded)", "Seated Calf Raise (Machine)", "Calf Press on Seated Leg Press"]],
  ["", "", ["Run", "Stationary Bike"]],

  // Home gym program. Its cable moves are "(Home Cable)" on purpose: another stack's weight must not carry over.
  ["frontdelt", "siderear triceps", ["Overhead Press (Barbell)"]],
  ["hams glutes", "lowerback forearms", ["Romanian Deadlift (Barbell)", "Romanian Deadlift (Dumbbell)"]],
  ["chest", "frontdelt triceps", ["Incline Bench Press (Dumbbell)"]],
  ["quads glutes", "hams adductors", ["Bulgarian Split Squat (Dumbbell)"]],
  ["quads", "glutes adductors", ["Goblet Squat (Dumbbell)"]],
  ["lats", "upperback biceps", ["Lat Pulldown (Home Cable)"]],
  ["upperback", "lats biceps siderear", ["Seated Row (Home Cable)"]],
  ["triceps", "", ["Triceps Pushdown (Home Cable)"]],
  ["siderear", "upperback", ["Face Pull (Home Cable)"]],
  ["abs", "", ["Crunch (Home Cable)", "Plank"]],
  ["abs", "forearms", ["Hanging Leg Raise"]],
  ["quads", "", ["Leg Extension (Bench Attachment)"]],
  ["hams", "", ["Leg Curl (Bench Attachment)"]],
  ["calves", "", ["Standing Calf Raise (Smith Machine)"]],

  // The app's own library and starter routines, where the names differ from the above.
  ["chest", "frontdelt triceps", ["Barbell Bench Press", "Incline Bench Press"]],
  ["quads", "glutes adductors lowerback", ["Squat", "Front Squat"]],
  ["quads", "glutes adductors", ["Goblet Squat"]],
  ["hams glutes lowerback", "quads upperback forearms", ["Deadlift"]],
  ["hams glutes", "lowerback forearms", ["Romanian Deadlift"]],
  ["upperback", "lats biceps siderear lowerback", ["Barbell Row"]],
  ["frontdelt", "siderear triceps", ["Overhead Press", "Dumbbell Shoulder Press"]],
];

/* Names not in the table, first hit wins, so the specific patterns come before the general ones:
   "leg curl" before "curl", "rear delt" before "fly", "lat pulldown (close grip)" must not read as grip work. */
const FALLBACK: [RegExp, string, string][] = [
  [/farmer|suitcase|loaded carry|dead ?hang|plate pinch|gripper|grip (strength|trainer|hold|squeeze)|wrist|forearm/, "forearms", ""],
  [/monster walk|lateral (band )?walk|band walk|clam ?shell|fire hydrant|donkey kick/, "glutes", ""],
  [/\b(run|running|jog|jogging|treadmill|bike|cycling|elliptical|rower|rowing machine|stair ?(climber|master)|jump rope|swimming)\b|\bwalk(ing)?\b(?!.*lunge)/, "", ""],
  [/adductor|adduction|copenhagen|thigh squeeze/, "adductors", ""],
  [/crunch|sit ?up|plank|(leg|knee) (raise|tuck)|hollow|dead ?bug|bird ?dog|wood ?chop|pallof|russian twist|mountain climber|side bend|\bv ?up|toes to bar|torso rotation|\babs?\b|ab ?wheel|roll ?out/, "abs", ""],
  [/(leg|ham(string)?) curl|nordic|glute ham/, "hams", ""],
  [/(leg|knee) extension|wall sit|sissy squat/, "quads", ""],
  [/calf|calves|toe press|tibialis/, "calves", ""],
  [/abductor|abduction|hip thrust|(glute|cable|hip) kick ?back|glute|hip extension/, "glutes", "hams"],
  [/rear delt|deltoid fly|reverse (pec|fly|cable fly)|face ?pull|pull ?apart|external rotation|\b[yt] raise/, "siderear", "upperback"],
  [/upright row/, "siderear upperback", "biceps frontdelt"],
  [/lateral raise|side raise/, "siderear", "frontdelt"],
  [/front raise/, "frontdelt", "siderear"],
  [/bench dip/, "triceps", "chest frontdelt"],
  [/\bdips?\b/, "chest triceps", "frontdelt"],
  [/tricep|push ?down|press ?down|skull|french press|overhead.*extension/, "triceps", ""],
  [/close[ -]grip.*(bench|push)|diamond push/, "triceps chest", "frontdelt"],
  [/curl/, "biceps", "forearms"],
  [/swing|pull ?through/, "glutes hams", "lowerback"],
  [/romanian|\brdl\b|stiff leg/, "hams glutes", "lowerback forearms"],
  [/dead ?lift|rack pull|\bclean\b|snatch/, "hams glutes lowerback", "quads upperback forearms"],
  [/lunge|split squat|step ?up/, "quads glutes", "hams adductors"],
  [/squat|leg press|hack|thruster/, "quads", "glutes adductors"],
  [/(back|hyper) ?extension|good ?morning|superman/, "lowerback", "glutes hams"],
  [/shrug/, "upperback", "forearms"],
  [/straight arm|pull ?over|lat prayer/, "lats", ""],
  [/pull ?down|pull ?up|chin ?up|muscle ?up/, "lats", "upperback biceps"],
  [/\brows?\b/, "upperback", "lats biceps siderear"],
  [/shoulder|overhead|arnold|military|push press|landmine press|z press|pike|handstand/, "frontdelt", "siderear triceps"],
  [/push ?up/, "chest", "frontdelt triceps abs"],
  [/\bpec\b|\bfly(es|s)?\b|cross ?over/, "chest", "frontdelt"],
  [/bench|chest|floor press|(incline|decline|dumbbell|machine) (.*)?press/, "chest", "frontdelt triceps"],
];

const list = (s: string) => (s ? s.split(" ") : []) as Muscle[];
const EXACT = new Map<string, Work>(TABLE.flatMap(([f, h, names]) => names.map((n) => [n, { full: list(f), half: list(h) }] as const)));
/** Listed by name above, not placed by a fallback pattern. */
export const inTable = (name: string) => EXACT.has(name);
const isMuscle = (g: string): g is Muscle => (MUSCLES as readonly string[]).includes(g);

/** A muscle group typed on a custom exercise ("Chest", "Back"...). "Other" and "Arms" say too little to place it. */
const GROUP: Record<string, Muscle> = {
  chest: "chest", back: "upperback", shoulders: "frontdelt", core: "abs", biceps: "biceps", triceps: "triceps", forearms: "forearms",
};

export interface WorkOptions {
  /** The person's own answers for names nothing else can place: name -> muscle. */
  sorted?: Record<string, string>;
  custom?: { name: string; group?: string }[];
}

/** Muscles for an exercise name; null when unknown (shown to the person to sort, never guessed). Cardio is known, with no muscles. */
export function muscleWork(name: string, { sorted, custom }: WorkOptions = {}): Work | null {
  const own = sorted && Object.hasOwn(sorted, name) ? sorted[name] : undefined;
  if (own && isMuscle(own)) return { full: [own], half: [] };
  const exact = EXACT.get(name);
  if (exact) return exact;
  const n = name.toLowerCase().replace(/[-_/]+/g, " ").replace(/\s+/g, " ");
  const hit = FALLBACK.find(([re]) => re.test(n));
  if (hit) return { full: list(hit[1]), half: list(hit[2]) };
  const group = GROUP[(custom?.find((c) => c.name === name)?.group ?? "").toLowerCase()];
  return group ? { full: [group], half: [] } : null;
}

const COARSE: Record<Muscle, string> = {
  chest: "Chest", frontdelt: "Shoulders", siderear: "Shoulders", upperback: "Back", lats: "Back", lowerback: "Back",
  biceps: "Biceps", triceps: "Triceps", forearms: "Forearms", abs: "Core",
  glutes: "Legs", quads: "Legs", hams: "Legs", adductors: "Legs", calves: "Legs",
};
/** The old coarse group, for the exercise picker. */
export const muscleOf = (name: string): string => {
  const first = muscleWork(name)?.full[0];
  return first ? COARSE[first] : "Other";
};

interface WorkoutLike { date: string; exercises: { name: string; sets: unknown[]; n?: number }[] }
export interface MuscleSets {
  total: number;
  by: { name: string; sets: number; weight: 1 | 0.5 }[];
}

/** Fractional sets per muscle since `from`, plus the exercise names nothing could place. */
export function setsByMuscle(workouts: WorkoutLike[], from: number, opts: WorkOptions = {}) {
  const muscles = Object.fromEntries(MUSCLES.map((m) => [m, { total: 0, by: [] }])) as unknown as Record<Muscle, MuscleSets>;
  const unmapped = new Set<string>();
  const counts = new Map<string, number>();
  for (const w of workouts) {
    if (new Date(w.date).getTime() < from) continue;
    for (const e of w.exercises) counts.set(e.name, (counts.get(e.name) ?? 0) + (e.n ?? e.sets.length));
  }
  for (const [name, sets] of counts) {
    const work = muscleWork(name, opts);
    if (!work) { unmapped.add(name); continue; }
    for (const [ms, weight] of [[work.full, 1], [work.half, 0.5]] as const) {
      for (const m of ms) {
        muscles[m].total += sets * weight;
        muscles[m].by.push({ name, sets, weight });
      }
    }
  }
  for (const m of MUSCLES) muscles[m].by.sort((a, b) => b.sets * b.weight - a.sets * a.weight);
  return { muscles, unmapped: [...unmapped].sort() };
}
