import type { Assignment, Match, Slot, Tournament } from "./tournament.ts";

function normalizeSlot(slot: Slot | null | undefined): Slot {
  return {
    refId: slot?.refId ?? null,
    pinned: slot?.pinned === true,
  };
}

function normalizeAssignment(assignment: Assignment, match: Match | undefined): void {
  assignment.head = normalizeSlot(assignment.head);
  assignment.assistant = match?.requiresAssistant ? normalizeSlot(assignment.assistant) : null;
  if (match?.requiresLineJudges) {
    assignment.lineRef1 = normalizeSlot(assignment.lineRef1);
    assignment.lineRef2 = normalizeSlot(assignment.lineRef2);
  } else {
    assignment.lineRef1 = null;
    assignment.lineRef2 = null;
  }
}

export function normalizeTournament(tournament: Tournament): Tournament {
  const matchById = new Map<string, Match>();
  for (const day of tournament.days)
    for (const round of day.rounds)
      for (const match of round.matches) {
        if (match.requiresLineJudges === undefined) match.requiresLineJudges = false;
        matchById.set(match.id, match);
      }

  for (const day of tournament.days)
    for (const assignment of day.assignments)
      normalizeAssignment(assignment, matchById.get(assignment.matchId));

  return tournament;
}
