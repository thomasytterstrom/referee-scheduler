// Manual builder mutations (issue #13): construct days, time slots (rounds), and matches by hand,
// no federation import. Each function mutates the passed Tournament in place — the store clones
// first (store.mutate), so these never clone. Manual matches use newMatchId() (`match-<uuid>`),
// which the import merge carries untouched (fixtures.ts §step 5).

import type { Day, Tournament } from "./tournament.ts";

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
