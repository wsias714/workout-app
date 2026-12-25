import { test } from "node:test";
import assert from "node:assert/strict";
import { MUSCLES, muscleOf, muscleWork, setsByMuscle } from "./muscles.ts";

const full = (n: string) => muscleWork(n)?.full.join(" ");

test("names that used to be misread land on the right muscle", () => {
  assert.equal(full("Shoulder Press (Plate Loaded)"), "frontdelt");
  assert.equal(full("Seated Press - Plate"), "chest");
  assert.equal(full("Deltoid Fly"), "siderear");
  assert.equal(full("Hip Adductor (Machine)"), "adductors");
  assert.equal(full("Hip Abductor (Machine)"), "glutes");
});

test("every home gym program name is in the table with its agreed muscles", () => {
  const want: Record<string, string> = {
    "Bench Press (Barbell)": "chest/frontdelt triceps", "Bent Over One Arm Row (Dumbbell)": "lats/upperback biceps siderear",
    "Bent Over Row (Barbell)": "upperback/lats biceps siderear lowerback", "Bicep Curl (Dumbbell)": "biceps/forearms",
    "Bulgarian Split Squat (Dumbbell)": "quads glutes/hams adductors", "Crunch (Home Cable)": "abs/",
    "Deadlift (Barbell)": "hams glutes lowerback/quads upperback forearms", "Dumbbell Bench Press": "chest/frontdelt triceps",
    "Face Pull (Home Cable)": "siderear/upperback", "Goblet Squat (Dumbbell)": "quads/glutes adductors", "Hanging Leg Raise": "abs/forearms",
    "Incline Bench Press (Dumbbell)": "chest/frontdelt triceps", "Lat Pulldown (Home Cable)": "lats/upperback biceps",
    "Lateral Raise (Dumbbell)": "siderear/frontdelt", "Leg Curl (Bench Attachment)": "hams/", "Leg Extension (Bench Attachment)": "quads/",
    "Overhead Press (Barbell)": "frontdelt/siderear triceps", Plank: "abs/", "Pull Up": "lats/upperback biceps forearms",
    "Push Up": "chest/frontdelt triceps abs", "Romanian Deadlift (Barbell)": "hams glutes/lowerback forearms",
    "Romanian Deadlift (Dumbbell)": "hams glutes/lowerback forearms", "Seated Overhead Press (Dumbbell)": "frontdelt/siderear triceps",
    "Seated Row (Home Cable)": "upperback/lats biceps siderear", "Squat (Barbell)": "quads/glutes adductors lowerback",
    "Standing Calf Raise (Smith Machine)": "calves/", "Triceps Extension (Dumbbell)": "triceps/", "Triceps Pushdown (Home Cable)": "triceps/",
  };
  for (const [name, w] of Object.entries(want)) {
    const got = muscleWork(name)!;
    assert.equal(`${got.full.join(" ")}/${got.half.join(" ")}`, w, name);
  }
});

test("the fallback places common cable, dumbbell and bodyweight names it has never seen", () => {
  const want: Record<string, string> = {
    "Close Grip Lat Pulldown": "lats", "Wide-Grip Pull-Up": "lats", "Close Grip Bench Press": "triceps chest", "Cable Crossover": "chest",
    "Cable Lateral Raise": "siderear", "Reverse Fly (Cable)": "siderear", "Band Pull Apart": "siderear", "Upright Row (Barbell)": "siderear upperback",
    "Tricep Rope Pushdown": "triceps", "Cable Overhead Extension": "triceps", "Triceps Kickback": "triceps", "Glute Kickback (Cable)": "glutes",
    "Hammer Curl (Dumbbell)": "biceps", "Nordic Curl": "hams", "Leg Curl": "hams", "Cable Pull Through": "glutes hams", "Kettlebell Swing": "glutes hams",
    "Bulgarian Split Squat": "quads glutes", "Walking Lunge (Dumbbell)": "quads glutes", "Goblet Squat": "quads", "Step-Up": "quads glutes",
    "Good Morning (Barbell)": "lowerback", "T Bar Row": "upperback", "Inverted Row": "upperback", "Straight Arm Pulldown (Cable)": "lats",
    "Pike Push Up": "frontdelt", "Landmine Press": "frontdelt", "Incline Push Up": "chest", "Incline Dumbbell Press": "chest", "Dumbbell Fly": "chest",
    "Bench Dip": "triceps", "Triceps Dip": "chest triceps", "Hanging Knee Raise": "abs", "Cable Woodchop": "abs", "Pallof Press (Cable)": "abs",
    "Ab Wheel Rollout": "abs", "Side Plank": "abs", "Farmer's Walk (Dumbbell)": "forearms", "Dead Hang": "forearms", "Standing Calf Raise": "calves",
    "Romanian Deadlift (Cable)": "hams glutes", "Hip Thrust (Smith Machine)": "glutes", "Copenhagen Plank": "adductors",
    "Treadmill": "", "Rowing Machine": "", "1 Mile Walk": "",
  };
  for (const [name, w] of Object.entries(want)) assert.equal(full(name), w, name);
});

test('"Cable" does not count as ab work, and an unknown name is not guessed', () => {
  assert.equal(muscleWork("Cable Mystery Move"), null);
  assert.equal(muscleWork("toString"), null);
  assert.deepEqual(muscleWork("Mystery Move", { custom: [{ name: "Mystery Move", group: "Back" }] })?.full, ["upperback"]);
  assert.equal(muscleWork("Mystery Move", { custom: [{ name: "Mystery Move", group: "Other" }] }), null);
  assert.deepEqual(muscleWork("Mystery Move", { sorted: { "Mystery Move": "calves" } })?.full, ["calves"]);
  assert.equal(muscleWork("Mystery Move", { sorted: { "Mystery Move": "nonsense" } }), null);
});

test("the picker still gets the old coarse groups", () => {
  assert.equal(muscleOf("Deadlift (Barbell)"), "Legs");
  assert.equal(muscleOf("Seated Row (Cable)"), "Back");
  assert.equal(muscleOf("Run"), "Other");
});

test("weekly sets: 1 for a main muscle, half for a helper, rolled-up workouts keep their real count", () => {
  const w = (date: string, name: string, sets: number, n?: number) => ({ date, exercises: [{ name, sets: Array(sets).fill({}), ...(n && { n }) }] });
  const { muscles, unmapped } = setsByMuscle([
    w("2026-03-02T10:00:00Z", "Bench Press (Barbell)", 3), w("2026-03-02T10:00:00Z", "Shoulder Press (Machine)", 1, 4),
    w("2026-01-01T10:00:00Z", "Bench Press (Barbell)", 9), w("2026-03-02T10:00:00Z", "Mystery Move", 2),
  ], Date.parse("2026-03-01"));
  assert.equal(muscles.chest.total, 3);
  assert.equal(muscles.triceps.total, 3.5);
  assert.equal(muscles.frontdelt.total, 5.5);
  assert.deepEqual(muscles.frontdelt.by.map((b) => b.name), ["Shoulder Press (Machine)", "Bench Press (Barbell)"]);
  assert.deepEqual(unmapped, ["Mystery Move"]);
  assert.equal(Object.keys(muscles).length, MUSCLES.length);
});
