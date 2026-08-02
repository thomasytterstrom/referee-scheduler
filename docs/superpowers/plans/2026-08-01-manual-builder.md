# Manual Builder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let an organizer build a full tournament schedule by hand (days, time slots, matches) with no Profixio import, in the Setup step.

**Architecture:** Mutation logic lives as pure functions in a new `src/model/builder.ts` (unit-tested with vitest, no React), which the store wraps as thin methods inside `mutate()`. A new presentational `BuildGrid` (rounds×courts) in Setup renders empty cells as add-buttons and match cells with edit/delete, driven by a shared `MatchDialog`. The import merge already carries manual matches (`match-<uuid>`) untouched; we only add a collision warning.

**Tech Stack:** TypeScript, React, vitest, shadcn/ui (Dialog/Button/Input/Checkbox), hand-rolled i18n (`t()`).

## Global Constraints

- Tournament is mutated ONLY through `store.mutate((t) => …)` (structural clone → fresh object). Builder functions mutate the passed `Tournament` in place; the store clones before calling. Never mutate outside the store.
- All user-facing text goes through `t("dotted.key")`; add keys to `src/i18n/en.json`. Merge-warning strings in `fixtures.ts` are plain English literals (existing convention).
- Manual matches use `newMatchId()` → `match-<uuid>`. Never `match-fed-*` / `match-imp-*` (those are import-owned).
- Every new source file opens with a short purpose comment.
- Run `npx tsc -b` (must exit 0) and `npx oxlint` (no new warnings) before every commit.
- Ids are identity; names/teams are mutable display labels.
- No new dependencies.

## File Structure

- **Create** `src/model/builder.ts` — pure manual-builder mutations (`addDay`, `removeDay`, `addRound`, `removeRound`, `addMatch`, `removeMatch`, `editMatch`, `setRequiresAssistant`).
- **Create** `src/model/builder.test.ts` — unit tests for the above.
- **Modify** `src/import/fixtures.ts` — collision warning in `mergeImport`.
- **Modify** `src/import/fixtures.test.ts` — collision test.
- **Modify** `src/ui/state/store.tsx` — expose builder functions as store methods.
- **Create** `src/ui/grid/MatchDialog.tsx` — add/edit match dialog.
- **Create** `src/ui/grid/BuildGrid.tsx` — rounds×courts build grid (reuses `Grid.module.css`).
- **Modify** `src/ui/wizard/SetupStep.tsx` — add-day / add-slot controls + `BuildGrid` + empty state.
- **Modify** `src/i18n/en.json` — new `wizard.build.*` + `wizard.setup.*` keys.
- **Modify** `src/ui/grid/Grid.tsx` — add the per-match "needs Assistant" toggle (the documented gap) using `setRequiresAssistant`.

---

### Task 1: builder.ts — addDay / removeDay

**Files:**
- Create: `src/model/builder.ts`
- Test: `src/model/builder.test.ts`

**Interfaces:**
- Consumes: `Tournament`, `Day` from `src/model/tournament.ts`.
- Produces: `addDay(t: Tournament): void`, `removeDay(t: Tournament, dayIndex: number): void`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "vitest";
import type { Tournament } from "./tournament.ts";
import { addDay, removeDay } from "./builder.ts";

function emptyT(): Tournament {
  return {
    referees: [{ id: "ref-1", name: "A" }],
    courts: [{ id: "court-1", name: "SC1" }, { id: "court-2", name: "SC2" }],
    days: [],
  };
}

describe("builder — days", () => {
  test("addDay appends an empty day with all courts selected and every ref available", () => {
    const t = emptyT();
    addDay(t);
    expect(t.days).toHaveLength(1);
    expect(t.days[0].index).toBe(0);
    expect(t.days[0].availableCourtIds).toEqual(["court-1", "court-2"]);
    expect(t.days[0].availability).toEqual({ "ref-1": null });
    expect(t.days[0].rounds).toEqual([]);
  });

  test("removeDay drops the day and reindexes the rest", () => {
    const t = emptyT();
    addDay(t);
    addDay(t);
    removeDay(t, 0);
    expect(t.days).toHaveLength(1);
    expect(t.days[0].index).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/model/builder.test.ts`
Expected: FAIL — cannot find module `./builder.ts` / `addDay is not a function`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/model/builder.ts
// Manual builder mutations (issue #13): construct days, time slots (rounds), and matches by hand,
// no federation import. Each function mutates the passed Tournament in place — the store clones
// first (store.mutate), so these never clone. Manual matches use newMatchId() (`match-<uuid>`),
// which the import merge carries untouched (fixtures.ts §step 5).

import type { Tournament } from "./tournament.ts";

export function addDay(t: Tournament): void {
  t.days.push({
    index: t.days.length,
    availableCourtIds: t.courts.map((c) => c.id),
    availability: Object.fromEntries(t.referees.map((r) => [r.id, null])),
    rounds: [],
    assignments: [],
  });
}

export function removeDay(t: Tournament, dayIndex: number): void {
  if (dayIndex < 0 || dayIndex >= t.days.length) return;
  t.days.splice(dayIndex, 1);
  t.days.forEach((d, i) => (d.index = i));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/model/builder.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/model/builder.ts src/model/builder.test.ts
git commit -m "feat: manual builder addDay/removeDay"
```

---

### Task 2: builder.ts — addRound / removeRound

**Files:**
- Modify: `src/model/builder.ts`
- Test: `src/model/builder.test.ts`

**Interfaces:**
- Consumes: `Day` from `src/model/tournament.ts`.
- Produces: `addRound(t: Tournament, dayIndex: number, startTime: string): void` (dedup within a day, keep rounds sorted by `startTime`, reindex), `removeRound(t: Tournament, dayIndex: number, roundIndex: number): void` (cascade matches + assignments, reindex).

- [ ] **Step 1: Write the failing test**

```ts
import { addDay, addRound, removeRound } from "./builder.ts";

describe("builder — rounds", () => {
  test("addRound inserts in time order and reindexes; duplicate times are ignored", () => {
    const t = emptyT();
    addDay(t);
    addRound(t, 0, "10:00");
    addRound(t, 0, "09:00");
    addRound(t, 0, "09:00"); // duplicate -> ignored
    expect(t.days[0].rounds.map((r) => r.startTime)).toEqual(["09:00", "10:00"]);
    expect(t.days[0].rounds.map((r) => r.index)).toEqual([0, 1]);
  });

  test("removeRound drops its matches and assignments and reindexes", () => {
    const t = emptyT();
    addDay(t);
    addRound(t, 0, "09:00");
    // seed a match + assignment directly (addMatch arrives in Task 3)
    t.days[0].rounds[0].matches.push({
      id: "match-x", courtId: "court-1", gender: "M",
      requiresAssistant: true, requiresLineJudges: false, startTime: "09:00",
    });
    t.days[0].assignments.push({
      matchId: "match-x", head: { refId: null, pinned: false },
      assistant: { refId: null, pinned: false }, lineRef1: null, lineRef2: null,
    });
    removeRound(t, 0, 0);
    expect(t.days[0].rounds).toHaveLength(0);
    expect(t.days[0].assignments).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/model/builder.test.ts`
Expected: FAIL — `addRound is not a function`.

- [ ] **Step 3: Write minimal implementation**

Append to `src/model/builder.ts`:

```ts
import type { Day, Tournament } from "./tournament.ts"; // widen the existing import

function sortRounds(day: Day): void {
  day.rounds.sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  day.rounds.forEach((r, i) => (r.index = i));
}

export function addRound(t: Tournament, dayIndex: number, startTime: string): void {
  const day = t.days[dayIndex];
  if (!day) return;
  const time = startTime.trim();
  if (!time) return;
  if (day.rounds.some((r) => r.startTime === time)) return; // dedup within the day
  day.rounds.push({ index: day.rounds.length, startTime: time, matches: [] });
  sortRounds(day);
}

export function removeRound(t: Tournament, dayIndex: number, roundIndex: number): void {
  const day = t.days[dayIndex];
  if (!day) return;
  const round = day.rounds.find((r) => r.index === roundIndex);
  if (!round) return;
  const goneIds = new Set(round.matches.map((m) => m.id));
  day.rounds = day.rounds.filter((r) => r !== round);
  day.assignments = day.assignments.filter((a) => !goneIds.has(a.matchId));
  day.rounds.forEach((r, i) => (r.index = i));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/model/builder.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/model/builder.ts src/model/builder.test.ts
git commit -m "feat: manual builder addRound/removeRound"
```

---

### Task 3: builder.ts — addMatch / removeMatch

**Files:**
- Modify: `src/model/builder.ts`
- Test: `src/model/builder.test.ts`

**Interfaces:**
- Consumes: `Match`, `Gender`, `newMatchId` from `src/model/tournament.ts`.
- Produces:
  - `interface NewMatchInput { gender: Gender; homeTeam?: string; awayTeam?: string; requiresAssistant?: boolean; requiresLineJudges?: boolean }`
  - `addMatch(t, dayIndex, roundIndex, courtId, input: NewMatchInput): string | null` — returns the new id, or `null` if the round is missing or the (round, court) cell is already occupied. Defaults `requiresAssistant=true`, `requiresLineJudges=false`.
  - `removeMatch(t, matchId): void` — removes the match and its assignment.

- [ ] **Step 1: Write the failing test**

```ts
import { addDay, addRound, addMatch, removeMatch } from "./builder.ts";

describe("builder — matches", () => {
  test("addMatch places a manual match (match-<uuid>) and defaults requiresAssistant true", () => {
    const t = emptyT();
    addDay(t);
    addRound(t, 0, "09:00");
    const id = addMatch(t, 0, 0, "court-1", { gender: "W", homeTeam: "A", awayTeam: "B" });
    expect(id).toMatch(/^match-[0-9a-f-]+$/);
    const m = t.days[0].rounds[0].matches[0];
    expect(m.gender).toBe("W");
    expect(m.homeTeam).toBe("A");
    expect(m.requiresAssistant).toBe(true);
    expect(m.startTime).toBe("09:00");
  });

  test("addMatch refuses an occupied cell", () => {
    const t = emptyT();
    addDay(t);
    addRound(t, 0, "09:00");
    addMatch(t, 0, 0, "court-1", { gender: "M" });
    const second = addMatch(t, 0, 0, "court-1", { gender: "W" });
    expect(second).toBeNull();
    expect(t.days[0].rounds[0].matches).toHaveLength(1);
  });

  test("removeMatch drops the match and its assignment", () => {
    const t = emptyT();
    addDay(t);
    addRound(t, 0, "09:00");
    const id = addMatch(t, 0, 0, "court-1", { gender: "M" })!;
    t.days[0].assignments.push({
      matchId: id, head: { refId: "ref-1", pinned: false },
      assistant: { refId: null, pinned: false }, lineRef1: null, lineRef2: null,
    });
    removeMatch(t, id);
    expect(t.days[0].rounds[0].matches).toHaveLength(0);
    expect(t.days[0].assignments).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/model/builder.test.ts`
Expected: FAIL — `addMatch is not a function`.

- [ ] **Step 3: Write minimal implementation**

Append to `src/model/builder.ts` (and widen the tournament import to add `Match`, `Gender` and `newMatchId`):

```ts
import type { Day, Gender, Match, Tournament } from "./tournament.ts";
import { newMatchId } from "./tournament.ts";

export interface NewMatchInput {
  gender: Gender;
  homeTeam?: string;
  awayTeam?: string;
  requiresAssistant?: boolean;
  requiresLineJudges?: boolean;
}

export function addMatch(
  t: Tournament,
  dayIndex: number,
  roundIndex: number,
  courtId: string,
  input: NewMatchInput,
): string | null {
  const round = t.days[dayIndex]?.rounds.find((r) => r.index === roundIndex);
  if (!round) return null;
  if (round.matches.some((m) => m.courtId === courtId)) return null; // one match per cell
  const match: Match = {
    id: newMatchId(),
    courtId,
    gender: input.gender,
    requiresAssistant: input.requiresAssistant ?? true,
    requiresLineJudges: input.requiresLineJudges ?? false,
    startTime: round.startTime,
  };
  if (input.homeTeam?.trim()) match.homeTeam = input.homeTeam.trim();
  if (input.awayTeam?.trim()) match.awayTeam = input.awayTeam.trim();
  round.matches.push(match);
  return match.id;
}

export function removeMatch(t: Tournament, matchId: string): void {
  for (const day of t.days) {
    for (const round of day.rounds) {
      const before = round.matches.length;
      round.matches = round.matches.filter((m) => m.id !== matchId);
      if (round.matches.length !== before) {
        day.assignments = day.assignments.filter((a) => a.matchId !== matchId);
        return;
      }
    }
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/model/builder.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git add src/model/builder.ts src/model/builder.test.ts
git commit -m "feat: manual builder addMatch/removeMatch"
```

---

### Task 4: builder.ts — editMatch / setRequiresAssistant

**Files:**
- Modify: `src/model/builder.ts`
- Test: `src/model/builder.test.ts`

**Interfaces:**
- Produces:
  - `interface MatchPatch { gender?: Gender; homeTeam?: string; awayTeam?: string; matchName?: string; matchNo?: string }`
  - `editMatch(t, matchId, patch): void` — sets provided fields; an empty string clears an optional field.
  - `setRequiresAssistant(t, matchId, enabled): void` — sets `match.requiresAssistant` and adds/removes the assistant slot on an existing assignment (mirrors `store.toggleLineJudges`).

- [ ] **Step 1: Write the failing test**

```ts
import { addDay, addRound, addMatch, editMatch, setRequiresAssistant } from "./builder.ts";

describe("builder — edit", () => {
  test("editMatch updates gender/teams and clears an emptied field", () => {
    const t = emptyT();
    addDay(t);
    addRound(t, 0, "09:00");
    const id = addMatch(t, 0, 0, "court-1", { gender: "M", homeTeam: "A" })!;
    editMatch(t, id, { gender: "W", homeTeam: "", awayTeam: "B" });
    const m = t.days[0].rounds[0].matches[0];
    expect(m.gender).toBe("W");
    expect(m.homeTeam).toBeUndefined();
    expect(m.awayTeam).toBe("B");
  });

  test("setRequiresAssistant off removes the assistant slot from the assignment", () => {
    const t = emptyT();
    addDay(t);
    addRound(t, 0, "09:00");
    const id = addMatch(t, 0, 0, "court-1", { gender: "M" })!;
    t.days[0].assignments.push({
      matchId: id, head: { refId: "ref-1", pinned: false },
      assistant: { refId: "ref-1", pinned: false }, lineRef1: null, lineRef2: null,
    });
    setRequiresAssistant(t, id, false);
    expect(t.days[0].rounds[0].matches[0].requiresAssistant).toBe(false);
    expect(t.days[0].assignments[0].assistant).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/model/builder.test.ts`
Expected: FAIL — `editMatch is not a function`.

- [ ] **Step 3: Write minimal implementation**

Append to `src/model/builder.ts`:

```ts
export interface MatchPatch {
  gender?: Gender;
  homeTeam?: string;
  awayTeam?: string;
  matchName?: string;
  matchNo?: string;
}

function locate(t: Tournament, matchId: string): { day: Day; match: Match } | null {
  for (const day of t.days)
    for (const round of day.rounds) {
      const match = round.matches.find((m) => m.id === matchId);
      if (match) return { day, match };
    }
  return null;
}

// Set when non-empty, delete the key when the caller passes "" (undefined = leave as-is).
function patchField(match: Match, key: "homeTeam" | "awayTeam" | "matchName" | "matchNo", value?: string): void {
  if (value === undefined) return;
  const trimmed = value.trim();
  if (trimmed) match[key] = trimmed;
  else delete match[key];
}

export function editMatch(t: Tournament, matchId: string, patch: MatchPatch): void {
  const found = locate(t, matchId);
  if (!found) return;
  if (patch.gender) found.match.gender = patch.gender;
  patchField(found.match, "homeTeam", patch.homeTeam);
  patchField(found.match, "awayTeam", patch.awayTeam);
  patchField(found.match, "matchName", patch.matchName);
  patchField(found.match, "matchNo", patch.matchNo);
}

export function setRequiresAssistant(t: Tournament, matchId: string, enabled: boolean): void {
  const found = locate(t, matchId);
  if (!found) return;
  found.match.requiresAssistant = enabled;
  const asg = found.day.assignments.find((a) => a.matchId === matchId);
  if (!asg) return;
  asg.assistant = enabled ? asg.assistant ?? { refId: null, pinned: false } : null;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/model/builder.test.ts`
Expected: PASS (9 tests).

- [ ] **Step 5: Commit**

```bash
git add src/model/builder.ts src/model/builder.test.ts
git commit -m "feat: manual builder editMatch/setRequiresAssistant"
```

---

### Task 5: fixtures.ts — import↔manual collision warning

**Files:**
- Modify: `src/import/fixtures.ts:369-379` (step 5, the manual-match carry loop)
- Test: `src/import/fixtures.test.ts`

**Interfaces:**
- Consumes: existing `mergeImport` / `MergeResult.warnings`.
- Produces: a warning string `Manual match collides with imported match at Day <n>, <time>, <court>` when an incoming imported match already occupies the (day, round, court) a manual match is carried into. Neither match is dropped.

- [ ] **Step 1: Write the failing test**

Append inside the first `describe("mergeImport …")` block in `src/import/fixtures.test.ts`:

```ts
test("warns when a manual match collides with an imported match on the same cell", () => {
  const base = parseImport(SAMPLE).tournament;
  // find an existing imported match's placement to collide with
  const day0 = base.days[0];
  const round0 = day0.rounds[0];
  const imported = round0.matches[0];
  const manualId = "match-" + crypto.randomUUID();
  round0.matches.push({
    id: manualId, courtId: imported.courtId, gender: "M",
    requiresAssistant: true, requiresLineJudges: false, startTime: round0.startTime,
  });

  const merged = mergeImport(base, SAMPLE);
  expect(merged.warnings.some((w) => w.includes("collides"))).toBe(true);
  const ids = merged.tournament.days.flatMap((d) => d.rounds.flatMap((r) => r.matches.map((m) => m.id)));
  expect(ids).toContain(manualId); // never dropped
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/import/fixtures.test.ts`
Expected: FAIL — no warning contains "collides".

- [ ] **Step 3: Write minimal implementation**

In `src/import/fixtures.ts`, in step 5's manual-match loop, detect a same-court match already in the target round before pushing. Replace:

```ts
      for (const m of round.matches) {
        if (isImported(m.id)) continue;
        findOrCreateRound(incDay, round.startTime).matches.push(m);
        const asg = exDay.assignments.find((a) => a.matchId === m.id);
        if (asg) incDay.assignments.push(asg);
      }
```

with:

```ts
      for (const m of round.matches) {
        if (isImported(m.id)) continue;
        const target = findOrCreateRound(incDay, round.startTime);
        if (target.matches.some((x) => x.courtId === m.courtId)) {
          const court = courtNameOf(finalCourts, m.courtId);
          warnings.push(
            `Manual match collides with imported match at Day ${di + 1}, ${round.startTime ?? m.startTime ?? "?"}, ${court}`,
          );
        }
        target.matches.push(m);
        const asg = exDay.assignments.find((a) => a.matchId === m.id);
        if (asg) incDay.assignments.push(asg);
      }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/import/fixtures.test.ts`
Expected: PASS (all, including the new collision test).

- [ ] **Step 5: Commit**

```bash
git add src/import/fixtures.ts src/import/fixtures.test.ts
git commit -m "feat: warn on manual↔import match collision"
```

---

### Task 6: store.tsx — expose builder methods

**Files:**
- Modify: `src/ui/state/store.tsx` (the `Store` interface + the `store` object)

**Interfaces:**
- Consumes: everything from `src/model/builder.ts`.
- Produces on `Store`:
  - `addDay(): void`, `removeDay(dayIndex: number): void`
  - `addRound(dayIndex: number, startTime: string): void`, `removeRound(dayIndex: number, roundIndex: number): void`
  - `addMatch(dayIndex: number, roundIndex: number, courtId: string, input: NewMatchInput): void`
  - `removeMatch(matchId: string): void`
  - `editMatch(matchId: string, patch: MatchPatch): void`
  - `setRequiresAssistant(matchId: string, enabled: boolean): void`

- [ ] **Step 1: Add the import**

At the top of `src/ui/state/store.tsx`, next to the other model imports:

```ts
import * as builder from "../../model/builder.ts";
import type { MatchPatch, NewMatchInput } from "../../model/builder.ts";
```

- [ ] **Step 2: Extend the `Store` interface**

Add to the `Store` interface (near `toggleLineJudges`):

```ts
  // Manual builder (issue #13) — construct the schedule by hand. Each wraps a pure builder fn.
  addDay(): void;
  removeDay(dayIndex: number): void;
  addRound(dayIndex: number, startTime: string): void;
  removeRound(dayIndex: number, roundIndex: number): void;
  addMatch(dayIndex: number, roundIndex: number, courtId: string, input: NewMatchInput): void;
  removeMatch(matchId: string): void;
  editMatch(matchId: string, patch: MatchPatch): void;
  setRequiresAssistant(matchId: string, enabled: boolean): void;
```

- [ ] **Step 3: Implement the methods**

Add to the `store` object (after `toggleLineJudges`):

```ts
    addDay() { mutate((t) => builder.addDay(t)); },
    removeDay(dayIndex) { mutate((t) => builder.removeDay(t, dayIndex)); },
    addRound(dayIndex, startTime) { mutate((t) => builder.addRound(t, dayIndex, startTime)); },
    removeRound(dayIndex, roundIndex) { mutate((t) => builder.removeRound(t, dayIndex, roundIndex)); },
    addMatch(dayIndex, roundIndex, courtId, input) {
      mutate((t) => { builder.addMatch(t, dayIndex, roundIndex, courtId, input); });
    },
    removeMatch(matchId) { mutate((t) => builder.removeMatch(t, matchId)); },
    editMatch(matchId, patch) { mutate((t) => builder.editMatch(t, matchId, patch)); },
    setRequiresAssistant(matchId, enabled) { mutate((t) => builder.setRequiresAssistant(t, matchId, enabled)); },
```

- [ ] **Step 4: Verify (no RTL in repo — typecheck + lint + full suite)**

Run: `npx tsc -b && npx oxlint && npx vitest run`
Expected: tsc exits 0, no new lint warnings, all tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/ui/state/store.tsx
git commit -m "feat: expose manual builder mutations on the store"
```

---

### Task 7: en.json — builder i18n keys

**Files:**
- Modify: `src/i18n/en.json`

- [ ] **Step 1: Add keys under `wizard.setup`**

Inside the existing `"setup": { … }` object, add:

```json
      "buildHeading": "Schedule",
      "noDays": "No days yet — add one to start building the schedule.",
      "addDay": "Add day",
      "deleteDay": "Delete day",
      "deleteDayConfirm": "Delete Day {day} and its matches?",
      "addSlot": "Add time slot",
      "slotPlaceholder": "e.g. 09:00",
      "deleteSlotConfirm": "Delete the {time} slot and its matches?"
```

- [ ] **Step 2: Add a `wizard.build` section**

As a new sibling of `"setup"` inside `"wizard"`:

```json
    "build": {
      "addMatch": "Add match",
      "editMatch": "Edit",
      "gender": "Gender",
      "home": "Home team",
      "away": "Away team",
      "needsAssistant": "Needs Assistant",
      "lineJudges": "Line judges",
      "add": "Add",
      "save": "Save",
      "delete": "Delete",
      "cancel": "Cancel",
      "deleteSlot": "Delete slot"
    },
```

- [ ] **Step 3: Verify JSON parses**

Run: `node -e "require('./src/i18n/en.json'); console.log('ok')"`
Expected: prints `ok`.

- [ ] **Step 4: Commit**

```bash
git add src/i18n/en.json
git commit -m "feat: i18n keys for the manual builder"
```

---

### Task 8: MatchDialog.tsx

**Files:**
- Create: `src/ui/grid/MatchDialog.tsx`

**Interfaces:**
- Consumes: `Gender`; shadcn `Dialog`/`Button`/`Input`/`Checkbox`; `t`.
- Produces:
  - `interface MatchFormValue { gender: Gender; homeTeam: string; awayTeam: string; requiresAssistant: boolean; requiresLineJudges: boolean }`
  - `MatchDialog(props: { open; mode: "add" | "edit"; initial?: Partial<MatchFormValue>; onSubmit(v: MatchFormValue): void; onDelete?(): void; onClose(): void })`

- [ ] **Step 1: Write the component**

```tsx
// src/ui/grid/MatchDialog.tsx
// Add/edit a manual match (issue #13). One dialog serves both: empty-cell click -> add (blank);
// match-cell click -> edit (prefilled) with Delete. Gender required; teams optional; the
// needs-Assistant + line-judges toggles set the match's slot requirements.

import { useEffect, useState } from "react";
import type { Gender } from "../../model/tournament.ts";
import { t } from "../../i18n/t.ts";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/ui/shadcn/ui/dialog";
import { Button } from "@/ui/shadcn/ui/button";
import { Input } from "@/ui/shadcn/ui/input";
import { Checkbox } from "@/ui/shadcn/ui/checkbox";

export interface MatchFormValue {
  gender: Gender;
  homeTeam: string;
  awayTeam: string;
  requiresAssistant: boolean;
  requiresLineJudges: boolean;
}

export interface MatchDialogProps {
  open: boolean;
  mode: "add" | "edit";
  initial?: Partial<MatchFormValue>;
  onSubmit: (value: MatchFormValue) => void;
  onDelete?: () => void;
  onClose: () => void;
}

const DEFAULTS: MatchFormValue = {
  gender: "M",
  homeTeam: "",
  awayTeam: "",
  requiresAssistant: true,
  requiresLineJudges: false,
};

export function MatchDialog({ open, mode, initial, onSubmit, onDelete, onClose }: MatchDialogProps) {
  const [value, setValue] = useState<MatchFormValue>(DEFAULTS);
  useEffect(() => {
    if (open) setValue({ ...DEFAULTS, ...initial });
  }, [open, initial]);

  const set = <K extends keyof MatchFormValue>(k: K, v: MatchFormValue[K]) =>
    setValue((prev) => ({ ...prev, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(mode === "add" ? "wizard.build.addMatch" : "wizard.build.editMatch")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex gap-4" role="radiogroup" aria-label={t("wizard.build.gender")}>
            {(["M", "W"] as const).map((g) => (
              <label key={g} className="flex items-center gap-1.5">
                <input type="radio" name="gender" checked={value.gender === g} onChange={() => set("gender", g)} />
                {t(g === "W" ? "common.gender.w" : "common.gender.m")}
              </label>
            ))}
          </div>
          <Input placeholder={t("wizard.build.home")} value={value.homeTeam} onChange={(e) => set("homeTeam", e.target.value)} />
          <Input placeholder={t("wizard.build.away")} value={value.awayTeam} onChange={(e) => set("awayTeam", e.target.value)} />
          <label className="flex items-center gap-2">
            <Checkbox checked={value.requiresAssistant} onCheckedChange={(v) => set("requiresAssistant", v === true)} />
            {t("wizard.build.needsAssistant")}
          </label>
          <label className="flex items-center gap-2">
            <Checkbox checked={value.requiresLineJudges} onCheckedChange={(v) => set("requiresLineJudges", v === true)} />
            {t("wizard.build.lineJudges")}
          </label>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {mode === "edit" && onDelete ? (
            <Button variant="destructive" onClick={onDelete}>{t("wizard.build.delete")}</Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>{t("wizard.build.cancel")}</Button>
            <Button onClick={() => onSubmit(value)}>{t(mode === "add" ? "wizard.build.add" : "wizard.build.save")}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: Verify (typecheck + lint)**

Run: `npx tsc -b && npx oxlint src/ui/grid/MatchDialog.tsx`
Expected: tsc exits 0; no warnings.

- [ ] **Step 3: Commit**

```bash
git add src/ui/grid/MatchDialog.tsx
git commit -m "feat: manual match add/edit dialog"
```

---

### Task 9: BuildGrid.tsx

**Files:**
- Create: `src/ui/grid/BuildGrid.tsx` (reuses `src/ui/grid/Grid.module.css`)

**Interfaces:**
- Consumes: `Court`, `Match`, `Tournament`; `MatchDialog` + `MatchFormValue`; `Grid.module.css`; `t`.
- Produces: `BuildGrid(props: { tournament; dayIndex; onAddMatch(roundIndex, courtId, value); onEditMatch(matchId, value); onRemoveMatch(matchId); onRemoveRound(roundIndex); disabled? })`.

- [ ] **Step 1: Write the component**

```tsx
// src/ui/grid/BuildGrid.tsx
// Manual builder grid (issue #13): rounds x courts for ONE day. Empty cell -> add a manual match;
// match cell -> gender/teams summary + edit/delete. No referee-slot editing (that is the Review
// Grid). Presentational: SetupStep owns the day state and passes the mutation callbacks.

import { useState } from "react";
import type { Court, Match, Tournament } from "../../model/tournament.ts";
import { t } from "../../i18n/t.ts";
import { MatchDialog, type MatchFormValue } from "./MatchDialog.tsx";
import styles from "./Grid.module.css";

export interface BuildGridProps {
  tournament: Tournament;
  dayIndex: number;
  onAddMatch: (roundIndex: number, courtId: string, value: MatchFormValue) => void;
  onEditMatch: (matchId: string, value: MatchFormValue) => void;
  onRemoveMatch: (matchId: string) => void;
  onRemoveRound: (roundIndex: number) => void;
  disabled?: boolean;
}

type DialogState =
  | { open: false }
  | { open: true; mode: "add"; roundIndex: number; courtId: string }
  | { open: true; mode: "edit"; match: Match };

export function BuildGrid({
  tournament,
  dayIndex,
  onAddMatch,
  onEditMatch,
  onRemoveMatch,
  onRemoveRound,
  disabled = false,
}: BuildGridProps) {
  const day = tournament.days[dayIndex];
  const [dialog, setDialog] = useState<DialogState>({ open: false });
  if (!day) return null;

  const courts = day.availableCourtIds
    .map((id) => tournament.courts.find((c) => c.id === id))
    .filter((c): c is Court => c !== undefined);
  const rounds = [...day.rounds].sort((a, b) => a.index - b.index);

  const submit = (value: MatchFormValue) => {
    if (dialog.open && dialog.mode === "add") onAddMatch(dialog.roundIndex, dialog.courtId, value);
    else if (dialog.open && dialog.mode === "edit") onEditMatch(dialog.match.id, value);
    setDialog({ open: false });
  };

  return (
    <div className={styles.wrap} data-disabled={disabled}>
      <table className={styles.grid}>
        <thead>
          <tr>
            <th className={styles.corner} scope="col">{t("grid.header.round")}</th>
            {courts.map((c) => (
              <th key={c.id} className={styles.courtHead} scope="col">{c.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rounds.map((round) => (
            <tr key={round.index}>
              <th className={styles.roundHead} scope="row">
                <span>{round.startTime ?? t("grid.roundShort", { round: round.index + 1 })}</span>
                <button
                  type="button"
                  className="ml-1 text-destructive"
                  aria-label={t("wizard.build.deleteSlot")}
                  disabled={disabled}
                  onClick={() => {
                    if (
                      round.matches.length &&
                      !confirm(t("wizard.setup.deleteSlotConfirm", { time: round.startTime ?? String(round.index + 1) }))
                    )
                      return;
                    onRemoveRound(round.index);
                  }}
                >
                  ×
                </button>
              </th>
              {courts.map((court) => {
                const match = round.matches.find((m) => m.courtId === court.id);
                return (
                  <td key={court.id} className={match ? styles.cell : `${styles.cell} ${styles.idleCell}`}>
                    {match ? (
                      <div className={styles.match}>
                        <div className={styles.meta}>
                          <span className={`${styles.gender} ${match.gender === "W" ? styles.genderW : styles.genderM}`}>
                            {t(match.gender === "W" ? "common.gender.w" : "common.gender.m")}
                          </span>
                        </div>
                        {(match.homeTeam || match.awayTeam) && (
                          <div className={styles.teams}>{[match.homeTeam, match.awayTeam].filter(Boolean).join(" – ")}</div>
                        )}
                        <div className="mt-1 flex gap-2 text-xs">
                          <button type="button" className="underline" disabled={disabled} onClick={() => setDialog({ open: true, mode: "edit", match })}>
                            {t("wizard.build.editMatch")}
                          </button>
                          <button type="button" className="text-destructive underline" disabled={disabled} onClick={() => onRemoveMatch(match.id)}>
                            {t("wizard.build.delete")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="w-full py-2 text-muted-foreground hover:text-primary"
                        disabled={disabled}
                        aria-label={t("wizard.build.addMatch")}
                        onClick={() => setDialog({ open: true, mode: "add", roundIndex: round.index, courtId: court.id })}
                      >
                        +
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <MatchDialog
        open={dialog.open}
        mode={dialog.open ? dialog.mode : "add"}
        initial={
          dialog.open && dialog.mode === "edit"
            ? {
                gender: dialog.match.gender,
                homeTeam: dialog.match.homeTeam ?? "",
                awayTeam: dialog.match.awayTeam ?? "",
                requiresAssistant: dialog.match.requiresAssistant,
                requiresLineJudges: dialog.match.requiresLineJudges,
              }
            : undefined
        }
        onSubmit={submit}
        onDelete={
          dialog.open && dialog.mode === "edit"
            ? () => {
                onRemoveMatch(dialog.match.id);
                setDialog({ open: false });
              }
            : undefined
        }
        onClose={() => setDialog({ open: false })}
      />
    </div>
  );
}
```

- [ ] **Step 2: Verify (typecheck + lint)**

Run: `npx tsc -b && npx oxlint src/ui/grid/BuildGrid.tsx`
Expected: tsc exits 0; no warnings.

- [ ] **Step 3: Commit**

```bash
git add src/ui/grid/BuildGrid.tsx
git commit -m "feat: manual builder grid"
```

---

### Task 10: SetupStep.tsx — day/slot controls + BuildGrid

**Files:**
- Modify: `src/ui/wizard/SetupStep.tsx`

**Interfaces:**
- Consumes: `store.addDay/removeDay/addRound/removeRound/addMatch/editMatch/removeMatch/setRequiresAssistant`, `store.toggleLineJudges`; `BuildGrid`; `MatchFormValue`.

- [ ] **Step 1: Add imports + slot input state**

At the top of `SetupStep.tsx` add:

```tsx
import { BuildGrid } from "../grid/BuildGrid.tsx";
import type { MatchFormValue } from "../grid/MatchDialog.tsx";
```

Inside the component, next to the other `useState` calls:

```tsx
  const [slotTime, setSlotTime] = useState("");

  const addSlot = () => {
    if (readOnly || !slotTime.trim()) return;
    store.addRound(store.dayIndex, slotTime);
    setSlotTime("");
  };
  // A form value maps to editMatch (fields) + the two toggle mutators (slot requirements).
  const applyMatch = (matchId: string, v: MatchFormValue) => {
    store.editMatch(matchId, { gender: v.gender, homeTeam: v.homeTeam, awayTeam: v.awayTeam });
    store.setRequiresAssistant(matchId, v.requiresAssistant);
    store.toggleLineJudges(matchId, v.requiresLineJudges);
  };
```

- [ ] **Step 2: Add the build section to the JSX**

Insert this as the last block inside the outer `<div className="w-full">` (after the existing "Courts on Day" section):

```tsx
      <section className="mt-8 border-t pt-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm text-muted-foreground">{t("wizard.setup.buildHeading")}</h3>
          {day ? (
            <Button
              variant="outline"
              size="sm"
              disabled={readOnly}
              onClick={() => {
                if (day.rounds.some((r) => r.matches.length) && !confirm(t("wizard.setup.deleteDayConfirm", { day: store.dayIndex + 1 }))) return;
                store.removeDay(store.dayIndex);
              }}
            >
              {t("wizard.setup.deleteDay")}
            </Button>
          ) : (
            <Button size="sm" disabled={readOnly} onClick={() => store.addDay()}>
              {t("wizard.setup.addDay")}
            </Button>
          )}
        </div>

        {!day ? (
          <p className="text-muted-foreground italic">{t("wizard.setup.noDays")}</p>
        ) : store.tournament.courts.length === 0 ? (
          <p className="text-muted-foreground italic">{t("wizard.setup.noCourts")}</p>
        ) : (
          <>
            <div className="mb-3 flex gap-1.5">
              <Input
                className="max-w-40"
                value={slotTime}
                placeholder={t("wizard.setup.slotPlaceholder")}
                disabled={readOnly}
                onChange={(e) => setSlotTime(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addSlot()}
              />
              <Button disabled={readOnly || !slotTime.trim()} onClick={addSlot}>
                {t("wizard.setup.addSlot")}
              </Button>
            </div>
            <BuildGrid
              tournament={store.tournament}
              dayIndex={store.dayIndex}
              onAddMatch={(roundIndex, courtId, v) =>
                store.addMatch(store.dayIndex, roundIndex, courtId, {
                  gender: v.gender,
                  homeTeam: v.homeTeam,
                  awayTeam: v.awayTeam,
                  requiresAssistant: v.requiresAssistant,
                  requiresLineJudges: v.requiresLineJudges,
                })
              }
              onEditMatch={applyMatch}
              onRemoveMatch={store.removeMatch}
              onRemoveRound={(roundIndex) => store.removeRound(store.dayIndex, roundIndex)}
              disabled={readOnly}
            />
          </>
        )}
      </section>
```

- [ ] **Step 3: Verify (typecheck + lint + full suite)**

Run: `npx tsc -b && npx oxlint && npx vitest run`
Expected: tsc exits 0; no new warnings; all tests pass.

- [ ] **Step 4: Manual smoke test**

Run: `npm run dev`, open the app, create a **New tournament**, in Setup: add a court, click **Add day**, add a time slot `09:00`, click **+** in a cell, add a W match with teams, edit it, delete it, delete the slot, delete the day. Confirm each behaves and autosave persists (reload).

- [ ] **Step 5: Commit**

```bash
git add src/ui/wizard/SetupStep.tsx
git commit -m "feat: manual builder controls in Setup"
```

---

### Task 11: Grid.tsx — per-match "needs Assistant" toggle (documented gap)

**Files:**
- Modify: `src/ui/grid/Grid.tsx:228-245` (the `.toggles` block in `MatchCell`)

**Interfaces:**
- Consumes: a new prop `onToggleAssistant: (matchId: string, enabled: boolean) => void` threaded from `ReviewStep` → `store.setRequiresAssistant`.

- [ ] **Step 1: Thread the callback**

In `GridProps` add `onToggleAssistant: (matchId: string, enabled: boolean) => void;`. Pass it through `MatchCell` (add to `MatchCellProps` and the call site) exactly as `onToggleLineJudges` is threaded.

- [ ] **Step 2: Add the toggle button**

In `MatchCell`'s `<div className={styles.toggles}>`, before the line-judges button, add:

```tsx
        <button
          type="button"
          className={match.requiresAssistant ? `${styles.toggle} ${styles.toggleActive}` : styles.toggle}
          onClick={() => onToggleAssistant(match.id, !match.requiresAssistant)}
          disabled={disabled}
          aria-pressed={match.requiresAssistant}
        >
          {t("wizard.build.needsAssistant")}
        </button>
```

- [ ] **Step 3: Wire it in ReviewStep**

In `src/ui/wizard/ReviewStep.tsx`, pass `onToggleAssistant={store.setRequiresAssistant}` to `<Grid …>`.

- [ ] **Step 4: Verify**

Run: `npx tsc -b && npx oxlint && npx vitest run`
Expected: tsc exits 0; no new warnings; all tests pass.

- [ ] **Step 5: Manual smoke test**

`npm run dev`: on an imported day in Review, toggle **Needs Assistant** off on a match → its Assistant slot disappears; toggle on → it returns.

- [ ] **Step 6: Commit**

```bash
git add src/ui/grid/Grid.tsx src/ui/wizard/ReviewStep.tsx
git commit -m "feat: per-match needs-Assistant toggle in Review grid"
```

---

## Self-Review

**Spec coverage (issue #13 work surface):**
- Store mutators `addDay/removeDay/addRound/removeRound/addMatch/removeMatch/editMatch/setRequiresAssistant` → Tasks 1–4 (logic) + Task 6 (store). ✅
- New-day defaults (all courts selected, `ensureAvailability`) → Task 1 `addDay` sets `availableCourtIds` = all courts + availability for all refs. ✅
- Setup UI: add-day/add-slot + build-grid with per-cell add/edit/delete + gender/needs-Assistant/line-judges → Tasks 8–10. ✅
- Collision warning + test → Task 5. ✅
- Documented "needs Assistant" toggle gap → Task 11. ✅
- CONTEXT.md terms → already written in a prior session (not repeated here).

**Placeholder scan:** No TBD/"handle edge cases"/"similar to". All code is concrete.

**Type consistency:** `NewMatchInput`/`MatchPatch` (builder) reused verbatim in store (Task 6). `MatchFormValue` (Task 8) consumed by BuildGrid (Task 9) and SetupStep (Task 10). `onToggleAssistant` name identical across Grid + ReviewStep (Task 11). `builder.*` function names match between definition (Tasks 1–4) and store wrappers (Task 6).

**Known limitation (by design):** when a manual and imported match share a cell, the grid renders the first; Task 5 surfaces this via a warning rather than resolving it (per issue #13 decision "warn, never auto-delete").
