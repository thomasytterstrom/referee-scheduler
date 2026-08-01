# Referee Scheduler

Assigns referees to volleyball tournament matches across multiple days, balancing load and other soft constraints while respecting availability.

## Language

**Duty**:
A single referee assignment to one match, as Head, Assistant, or an optional line judge. A match always has one Head duty, may have one Assistant duty, and may also carry a LineRef-1 / LineRef-2 pair. Load fairness is still measured separately for Head and Assistant; line judges are scheduled manually but still occupy the referee for conflict checking.
_Avoid_: match (a match is the game; a duty is one ref's role in it), assignment (the persisted record; a duty is the conceptual unit)

**Carryover**:
The cumulative duty, pairing, and availability totals a referee has accrued on all earlier days of the tournament, folded into the current day's scoring so load balances across the whole tournament, not just within one day. Derived live from earlier days' assignments — never stored.
_Avoid_: history, running total

**Head** / **Assistant**:
The two referee roles on a match. Head is always required; Assistant only when the match requires one. Balanced independently.

**LineRef-1** / **LineRef-2**:
Optional per-match line judge roles. They are toggled manually in the grid, always appear as a pair, and follow the same no-double-booking rule as Head and Assistant slots.

**Round** / **Time slot**:
A synchronized clock-time slot within a day; all matches sharing a round play simultaneously. The solver uses the round _index_ (rest rule, synchronization); the start-time string is the slot's identity for both import and the manual builder.
_Avoid_: timeslot, period

**Manual match**:
A match created by hand in the manual builder (`match-<uuid>`), keyed by (day, round, court) and left untouched by import. Contrast the **Imported match** (`match-fed-*` / `match-imp-*`), reconciled on re-import.
_Avoid_: custom match

**Manual builder**:
The Setup surface for constructing days, time slots, courts, and matches by hand, with no Profixio export. Import is a fast-fill overlay over it, never a replacement.
_Avoid_: manual entry, editor
