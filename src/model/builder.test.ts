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
