import { describe, expect, test } from "vitest";
import type { Tournament } from "./tournament.ts";
import { addDay, addRound, removeRound, removeDay } from "./builder.ts";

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
