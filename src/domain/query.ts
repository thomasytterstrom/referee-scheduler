import type { Problem } from "./types.ts";

export function isManualBusy(p: Problem, ref: number, round: number): boolean {
  return p.manualBusy?.[ref]?.[round] === 1;
}

export function canAssign(p: Problem, ref: number, round: number): boolean {
  return p.avail[ref][round] === 1 && !isManualBusy(p, ref, round);
}
