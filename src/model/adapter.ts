// Connective tissue between the rich Tournament graph and the flattened solver core. The domain
// speaks index arrays (Problem/Sol, src/domain/types.ts); the app speaks stable ids. Ref indices are
// TOURNAMENT-WIDE and stable (position in tournament.referees) so carryover accumulators line up
// across days.

import type { Tournament, Day, Match as TMatch, Slot } from "./tournament.ts";
import type { Problem, Sol, Match } from "../domain/types.ts";
import { emptySol } from "../domain/types.ts";

// refId <-> integer index, keyed on roster order (stable for the whole tournament).
export interface RefIndexMap {
  toIndex: Map<string, number>;
  toId: string[]; // toId[index] = refId
}

export interface DayProblem {
  problem: Problem;
  sol: Sol; // current day state mirrored into a Sol: assigned refIds -> indices + pin flags
  map: RefIndexMap;
}

export interface ToProblemOptions {
  purpose?: "analysis" | "solve";
}

export function refIndexMap(t: Tournament): RefIndexMap {
  const toId = t.referees.map((r) => r.id);
  const toIndex = new Map<string, number>();
  toId.forEach((id, i) => toIndex.set(id, i));
  return { toIndex, toId };
}

// Deterministic match order shared by toProblem/applySol so Sol arrays stay aligned: rounds in
// order, each round's matches in order, filtered to available courts (drops idle/excluded cells).
function orderedMatches(day: Day): Array<{ match: TMatch; round: number }> {
  const courts = new Set(day.availableCourtIds);
  const out: Array<{ match: TMatch; round: number }> = [];
  for (const round of day.rounds) {
    for (const match of round.matches) {
      if (courts.has(match.courtId)) out.push({ match, round: round.index });
    }
  }
  return out;
}

export function toProblem(
  t: Tournament,
  dayIndex: number,
  options: ToProblemOptions = {},
): DayProblem {
  const day = t.days[dayIndex];
  const map = refIndexMap(t);
  const N = t.referees.length;
  const R = day.rounds.length;
  const purpose = options.purpose ?? "analysis";

  // Court index within the day = position in availableCourtIds.
  const courtIndex = new Map<string, number>();
  day.availableCourtIds.forEach((id, i) => courtIndex.set(id, i));

  const ordered = orderedMatches(day);
  const matches: Match[] = ordered.map(({ match, round }) => ({
    court: courtIndex.get(match.courtId)!,
    round,
    gender: match.gender === "W" ? 0 : 1,
    needA: match.requiresAssistant,
    matchNo: match.matchNo,
  }));

  const roundMatches: number[][] = Array.from({ length: R }, () => []);
  ordered.forEach((_, m) => roundMatches[matches[m].round].push(m));

  // availability -> avail Uint8Array per ref over the day's rounds.
  const avail: Uint8Array[] = t.referees.map((ref) => {
    const a = new Uint8Array(R);
    const spec = day.availability[ref.id];
    if (spec === undefined) return a; // absent -> unavailable this day
    if (spec === null) return a.fill(1); // present, unrestricted -> all rounds
    for (const rd of spec) if (rd >= 0 && rd < R) a[rd] = 1;
    return a;
  });

  const asgByMatchId = new Map(day.assignments.map((a) => [a.matchId, a]));
  const manualBusy: Uint8Array[] = t.referees.map(() => new Uint8Array(R));
  const extraDutyDemandByRound = new Int32Array(R);
  ordered.forEach(({ match, round }) => {
    const asg = asgByMatchId.get(match.id);
    if (!match.requiresLineJudges) return;
    const slots = [asg?.lineRef1 ?? null, asg?.lineRef2 ?? null];
    for (const slot of slots) {
      const lockedInSolve = purpose === "solve" && slot?.pinned === true && slot.refId !== null;
      const reservedInAnalysis = purpose === "analysis" && slot?.refId !== null;
      if (slot?.refId && (lockedInSolve || reservedInAnalysis)) {
        const refIndex = map.toIndex.get(slot.refId);
        if (refIndex !== undefined) manualBusy[refIndex][round] = 1;
      }
      if (purpose === "solve" && !lockedInSolve) extraDutyDemandByRound[round] += 1;
    }
  });

  const problem: Problem = { N, R, matches, avail, manualBusy, extraDutyDemandByRound, roundMatches };

  // Mirror the day's current assignments (incl. pins) into a Sol aligned with `matches`.
  const sol = emptySol(matches.length);
  ordered.forEach(({ match }, m) => {
    const asg = asgByMatchId.get(match.id);
    if (!asg) return; // unsolved match -> slots stay empty (-1)
    const h = asg.head.refId;
    if (h !== null) sol.head[m] = map.toIndex.get(h) ?? -1;
    if (asg.head.pinned) sol.headPin[m] = 1;
    if (match.requiresAssistant && asg.assistant) {
      const a = asg.assistant.refId;
      if (a !== null) sol.asst[m] = map.toIndex.get(a) ?? -1;
      if (asg.assistant.pinned) sol.asstPin[m] = 1;
    }
  });

  return { problem, sol, map };
}

// Write a solved Sol back into the day's Assignments/Slots. Pinned flags are preserved (the solver
// never moved pinned slots, so writing their refId back is a no-op); assignments are created for any
// match that lacked one.
export function applySol(day: Day, sol: Sol, map: RefIndexMap): void {
  const ordered = orderedMatches(day);
  ordered.forEach(({ match }, m) => {
    const asg = ensureAssignment(day, match);
    asg.head.refId = sol.head[m] >= 0 ? map.toId[sol.head[m]] : null;
    if (match.requiresAssistant) {
      if (!asg.assistant) asg.assistant = { refId: null, pinned: false };
      asg.assistant.refId = sol.asst[m] >= 0 ? map.toId[sol.asst[m]] : null;
    }
  });
  assignLineJudges(day, ordered, map);
}

function assignLineJudges(
  day: Day,
  ordered: Array<{ match: TMatch; round: number }>,
  map: RefIndexMap,
): void {
  const load = new Map<string, number>(map.toId.map((id) => [id, 0]));
  const roundMatches = new Map<number, Array<{ match: TMatch; assignment: Day["assignments"][number] }>>();

  for (const { match, round } of ordered) {
    const asg = ensureAssignment(day, match);
    if (asg.head.refId) bump(load, asg.head.refId);
    if (match.requiresAssistant && asg.assistant?.refId) bump(load, asg.assistant.refId);
    if (!match.requiresLineJudges) {
      asg.lineRef1 = null;
      asg.lineRef2 = null;
      continue;
    }
    if (!asg.lineRef1) asg.lineRef1 = { refId: null, pinned: false };
    if (!asg.lineRef2) asg.lineRef2 = { refId: null, pinned: false };
    for (const slot of [asg.lineRef1, asg.lineRef2]) {
      if (!slot) continue;
      if (slot.pinned && slot.refId !== null) bump(load, slot.refId);
      else slot.refId = null;
    }
    const inRound = roundMatches.get(round) ?? [];
    inRound.push({ match, assignment: asg });
    roundMatches.set(round, inRound);
  }

  for (const [round, entries] of roundMatches) {
    const used = new Set<string>();
    for (const { match, assignment } of entries) {
      if (assignment.head.refId) used.add(assignment.head.refId);
      if (match.requiresAssistant && assignment.assistant?.refId) used.add(assignment.assistant.refId);
      if (assignment.lineRef1?.refId) used.add(assignment.lineRef1.refId);
      if (assignment.lineRef2?.refId) used.add(assignment.lineRef2.refId);
    }
    for (const { assignment } of entries) {
      fillLineSlot(day, round, assignment.lineRef1, used, load, map);
      fillLineSlot(day, round, assignment.lineRef2, used, load, map);
    }
  }
}

function fillLineSlot(
  day: Day,
  round: number,
  slot: Slot | null,
  used: Set<string>,
  load: Map<string, number>,
  map: RefIndexMap,
): void {
  if (!slot || slot.refId !== null) return;
  const refId = pickLineJudge(day, round, used, load, map);
  if (!refId) return;
  slot.refId = refId;
  used.add(refId);
  bump(load, refId);
}

function pickLineJudge(
  day: Day,
  round: number,
  used: Set<string>,
  load: Map<string, number>,
  map: RefIndexMap,
): string | null {
  let best: string | null = null;
  let bestLoad = Infinity;
  for (const refId of map.toId) {
    if (used.has(refId) || !isAvailable(day, refId, round)) continue;
    const refLoad = load.get(refId) ?? 0;
    if (refLoad < bestLoad) {
      best = refId;
      bestLoad = refLoad;
    }
  }
  return best;
}

function isAvailable(day: Day, refId: string, round: number): boolean {
  const spec = day.availability[refId];
  if (spec === undefined) return false;
  if (spec === null) return true;
  return spec.includes(round);
}

function bump(load: Map<string, number>, refId: string): void {
  load.set(refId, (load.get(refId) ?? 0) + 1);
}

function ensureAssignment(day: Day, match: TMatch): Day["assignments"][number] {
  let asg = day.assignments.find((a) => a.matchId === match.id);
  if (!asg) {
    asg = {
      matchId: match.id,
      head: { refId: null, pinned: false },
      assistant: match.requiresAssistant ? { refId: null, pinned: false } : null,
      lineRef1: match.requiresLineJudges ? { refId: null, pinned: false } : null,
      lineRef2: match.requiresLineJudges ? { refId: null, pinned: false } : null,
    };
    day.assignments.push(asg);
  }
  return asg;
}
