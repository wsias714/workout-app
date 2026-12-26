# Dropbox sync and data budget

Why: history lived only in the phone's `localStorage` (one iOS storage purge or a phone swap
loses it). It now syncs to Dropbox, merges safely across devices, and cleans up after itself so
the Dropbox folder stays small. Pattern and rules: the `mobile-dropbox-sync` skill
(`~/.claude/skills/mobile-dropbox-sync`), first built in `~/Projects/ListenMore`.

## Who writes what
Dropbox folder `Apps/WadeGymTracker/` (a Dropbox "App folder": the app can reach nothing else).

| Path | Written by | Contents |
|---|---|---|
| `data.json` | the app | workouts, meta (routines, gyms, settings, profile, body weight, exams, tombstones), activity |
| `archive/<year>.json` | the app | full-detail workouts that were rolled up (cold storage) |
| `backups/premigration-*.json` | the app, once per phone | safety copy before the first sync |
| `backups/auto-YYYY-MM-DD.json` | the app, weekly | copy of the file about to be replaced |
| `coach.json` | desktop job (ai-housekeeping `bin/coach_review.py`, Fridays) | weekly coach review; the app only reads it (`src/sync/coachReview.ts`), never merges or writes it. Its `tweaks` list suggests routine weight changes; the Coach tab's Apply button edits the routine through `applyTweak` (`src/lib/routineTweak.ts`, stamps `updated`), so it syncs as an ordinary routine edit |
| `coach-questions/<id>.json` | the app (Coach tab → Ask coach), one new file per question, create-only | the Friday job answers each into `coach.json` `answers`, then moves the file to `coach-questions/done/` |
| `inbox/` | reserved | phase 2: Health auto-export drops |

One writer per file. Writes are rev-checked: on a conflict the app re-reads, merges and retries.

## Merge rules (`src/sync/merge.ts`, pure, tested)
- **workouts:** union by id; they are never edited, only added or deleted. Deletes are tombstones.
  "Fix this workout" (newest workout only, `src/lib/fixWorkout.ts`) is a delete plus an add: tombstone the old id, same
  date, name and gym under a new id (`abc` -> `abc~2`, the same on every phone, so fixing it on two phones leaves one).
- **routines:** union by id, later `updated` wins; a delete beats any older edit. An exercise in a routine may carry
  `setAt` (ms): its numbers were changed in the routine editor or by a coach tweak. If that is later than the exercise's last
  logged session, the next workout starts at them; otherwise workouts start at last time's sets (`src/lib/prefill.ts`).
- **Home Gym program** (`src/lib/homeGym.ts`): added only by a tap on Today, as gym `home` plus routines with fixed ids
  (`home_...`), so two phones adding it leave one copy. Each routine is stamped `updated` at the tap, so it beats an earlier delete.
- **settings:** the whole object, later `settingsAt` wins. **customExercises** by name, **gyms** by id.
- **profile** (birth year, table, age or peak, exercises sorted by hand): one object, later `updated` wins whole.
  Kept apart from `settings`, so a rest-timer edit on another phone can't undo it.
- **bodyweight:** one entry a day (`bw_YYYY-MM-DD`), later `updated` wins. A delete beats entries up to its own time,
  so the same day can be logged again.
- **exams:** union by id. `results` merge per test, later `at` wins; `finished` and `bw` come from the later `updated`.
  Deleting an exam is final. Clearing one result saves `value: null` with a new `at`, it is not removed.
- **Exam workout** (`src/lib/examWorkout.ts`): "Finish exam" also adds one workout, `exam_<examId>`, with the lifts done in the exam
  (`src: "exam"`, never ones filled in from the log). Correcting a finished exam replaces it (tombstone, then `~2`) only while it still
  holds exactly what the exam put there: one that was deleted or fixed by hand in History stays as it is. Deleting the exam keeps it.
  Ids starting `exam_` are skipped by "last time", Repeat last and the exam's own fill-in from the log (`src/lib/examId.ts`).
- **activity:** union by id. **activeGym:** per device, never synced.
- A rolled-up ("compact") workout beats its full twin.
- Strong CSV imports get deterministic ids, so importing the same CSV twice or on two phones can't duplicate.
- Restore (JSON) merges back and never deletes.

### Body levels and exam data
- It lives inside `meta`: `parseData` drops any new top-level key. Edit it only through `src/lib/bodyMeta.ts`, which sets
  the stamps. Only raw numbers are stored; levels are computed from `src/lib/standards.ts`, so fixing a table fixes history.
- `profile`, `bodyweight`, `exams` and their tombstones are left out of the file while empty, and a missing field equals an empty one.
- **An app copy older than 2026-12-25** knows none of this. It keeps the fields it first downloaded and, on its next sync,
  writes that stale copy over newer entries and drops the two new tombstone kinds. Workouts and routines are not affected.
  Any current copy puts everything back on its own next sync, because it still holds the newer entries. So reload the app
  on every device after the update; the only way to lose something is wiping the updated phone before it syncs again.
- To add another tombstone kind, extend `TOMB_KINDS` in `merge.ts`: merge, prune and the change check all use it.
- Exams are never rolled up (five are about 8 KB).

- `node scripts/coach-levels.mjs <data.json>` prints the levels for the weekly AI coach. That text goes to outside model providers:
  level names only, never a body weight, age, table, ratio, result or distance. Its test guards that.

## Size budget (`src/sync/archive.ts`)
- `data.json`: stays under 1 MB (minified). Whole folder: under 25 MB. Settings shows both meters and warns at 70%.
- Over 1 MB, workouts older than the keep window (24, then 12, 6, 3 months until it fits) are rolled
  up to each exercise's best set (same shape, so charts, PRs and progression keep working) and the
  **full originals are written to `archive/<year>.json` first**. Still over: activity older than
  12 months collapses to monthly totals (whole months only; merge drops the originals a total covers).
- Tombstones expire after 180 days (must exceed the longest a phone stays offline).
- Backups: premigration copies are kept; auto backups keep the newest 3 plus the newest of each of the last 6 months.
- "Export everything" in Settings merges the archive back in.

## In-progress workout
Saved to device-local `gym:session` on every change and restored on reload (up to 12 hours old). Never synced.

## One-time setup
1. <https://www.dropbox.com/developers/apps> -> Create app -> Scoped access -> App folder -> name `WadeGymTracker` ("GymTracker" was taken; names are global).
2. Permissions: `files.metadata.read/write`, `files.content.read/write` -> Submit.
3. Settings -> OAuth 2: Redirect URIs (add each): `https://wsias714.github.io/workout-app/`,
   `http://localhost:5173/`, `http://localhost:4173/`. Allow public clients (PKCE). Short-lived tokens.
4. App key `g2xf5zqvdss6wi8` is in `src/config.ts` (public under PKCE; never add a secret).
5. On the phone: Settings (gear) -> Connect Dropbox. If the sign-in doesn't return to the app, use "Use a code".

Note: `vite.config.js` uses `base: "./"`, so the redirect URI is built from `location.pathname`,
not `BASE_URL`.

## Tests
`npm test` (merge, archive, sync engine against an in-memory fake Dropbox), `npm run typecheck`.
Real phone backups go in `.local/` (gitignored, never commit).

## Phase 2 (designed, not built)
Weekly desktop job reads `data.json`, asks Claude Haiku for a short coaching note, writes `coach.json`
for the Coach tab; a daily iPhone Shortcut drops Apple Health numbers into `inbox/`.
