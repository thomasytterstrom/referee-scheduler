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
