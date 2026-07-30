import type { Assignment, Match, Slot } from "./tournament.ts";

export type AssignmentSlotKind = "head" | "assistant" | "lineRef1" | "lineRef2";

export function slotKindsForMatch(match: Match): AssignmentSlotKind[] {
  const kinds: AssignmentSlotKind[] = ["head"];
  if (match.requiresAssistant) kinds.push("assistant");
  if (match.requiresLineJudges) kinds.push("lineRef1", "lineRef2");
  return kinds;
}

export function getAssignmentSlot(assignment: Assignment, kind: AssignmentSlotKind): Slot | null {
  if (kind === "head") return assignment.head;
  if (kind === "assistant") return assignment.assistant;
  if (kind === "lineRef1") return assignment.lineRef1;
  return assignment.lineRef2;
}

export function setAssignmentSlot(
  assignment: Assignment,
  kind: AssignmentSlotKind,
  slot: Slot | null,
): void {
  if (kind === "head") assignment.head = slot ?? { refId: null, pinned: false };
  else if (kind === "assistant") assignment.assistant = slot;
  else if (kind === "lineRef1") assignment.lineRef1 = slot;
  else assignment.lineRef2 = slot;
}

export function assignmentSlotKey(matchId: string, kind: AssignmentSlotKind): string {
  return `${matchId}:${kind}`;
}
