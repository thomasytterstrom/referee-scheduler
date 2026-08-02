// Manual builder mutations (issue #13): construct days, time slots (rounds), and matches by hand,
// no federation import. Each function mutates the passed Tournament in place — the store clones
// first (store.mutate), so these never clone. Manual matches use newMatchId() (`match-<uuid>`),
// which the import merge carries untouched (fixtures.ts §step 5).

import type { Day, Gender, Match, Tournament } from "./tournament.ts";
import { newMatchId } from "./tournament.ts";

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

function sortRounds(day: Day): void {
  day.rounds.sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  day.rounds.forEach((r, i) => (r.index = i));
}

// Zero-pad the hour of an "H:MM" slot so string sort (sortRounds) is chronological ("9:00" -> "09:00").
// Non-"H:MM" input is left as typed — the builder stays permissive about slot labels.
function normalizeTime(s: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : s;
}

export function addRound(t: Tournament, dayIndex: number, startTime: string): void {
  const day = t.days[dayIndex];
  if (!day) return;
  const time = normalizeTime(startTime.trim());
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
