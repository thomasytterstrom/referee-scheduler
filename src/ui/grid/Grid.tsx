// Task 6 — dense round x court editing grid for ONE day. Pure presentational: driven entirely by
// props + callbacks, the parent owns all state. Rows = rounds, cols = the day's selected courts.
// Each cell renders its match (gender, teams, matchNo) and Head + optional Assistant slots; every
// mutation (pin / override) flows out through the callbacks.

import type {
  Assignment,
  Court,
  Match,
  Referee,
  Slot,
  Tournament,
} from "../../model/tournament.ts";
import {
  assignmentSlotKey,
  getAssignmentSlot,
  slotKindsForMatch,
  type AssignmentSlotKind,
} from "../../model/assignments.ts";
import { t } from "../../i18n/t.ts";
import { makeRefColorMap } from "./refColor.ts";
import styles from "./Grid.module.css";

export type SlotKind = AssignmentSlotKind;
type SlotIssueCode = "doubleBooked" | "unavailable";

export interface GridProps {
  tournament: Tournament;
  dayIndex: number;
  onPin: (matchId: string, slot: SlotKind, pinned: boolean) => void;
  onOverride: (matchId: string, slot: SlotKind, refId: string | null) => void;
  onToggleAssistant: (matchId: string, enabled: boolean) => void;
  onToggleLineJudges: (matchId: string, enabled: boolean) => void;
  /** Read-only mode (e.g. while generating): controls are inert. */
  disabled?: boolean;
}

// Shared placeholder for an unsolved slot — read-only in render; mutation goes through callbacks.
const EMPTY_SLOT: Slot = { refId: null, pinned: false };

function buildSlotIssueMap(tournament: Tournament, dayIndex: number): Map<string, SlotIssueCode> {
  const day = tournament.days[dayIndex];
  const issues = new Map<string, SlotIssueCode>();
  if (!day) return issues;

  const visibleCourts = new Set(day.availableCourtIds);
  const roundAssignments = new Map<string, string[]>();
  const isAvailable = (refId: string, round: number): boolean => {
    const spec = day.availability[refId];
    if (spec === undefined) return false;
    if (spec === null) return true;
    return spec.includes(round);
  };

  for (const round of day.rounds) {
    for (const match of round.matches) {
      if (!visibleCourts.has(match.courtId)) continue;
      const assignment = day.assignments.find((a) => a.matchId === match.id);
      if (!assignment) continue;
      for (const kind of slotKindsForMatch(match)) {
        const slot = getAssignmentSlot(assignment, kind);
        if (!slot?.refId) continue;
        const key = assignmentSlotKey(match.id, kind);
        if (!isAvailable(slot.refId, round.index)) issues.set(key, "unavailable");
        const refRoundKey = `${slot.refId}:${round.index}`;
        const existing = roundAssignments.get(refRoundKey) ?? [];
        existing.push(key);
        roundAssignments.set(refRoundKey, existing);
      }
    }
  }

  for (const keys of roundAssignments.values()) {
    if (keys.length < 2) continue;
    for (const key of keys) issues.set(key, "doubleBooked");
  }

  return issues;
}

function roleLabel(kind: SlotKind): string {
  return t(`common.role.${kind}`);
}

export function Grid({
  tournament,
  dayIndex,
  onPin,
  onOverride,
  onToggleAssistant,
  onToggleLineJudges,
  disabled = false,
}: GridProps) {
  const day = tournament.days[dayIndex];
  if (!day) return null;

  const refName = new Map<string, string>(
    tournament.referees.map((r) => [r.id, r.name] as const),
  );
  const colorMap = makeRefColorMap(tournament.referees.map((r) => r.id));
  // The day's available referees (absent from availability = not available this day).
  const availableRefs = tournament.referees.filter((r) => r.id in day.availability);
  const courts = day.availableCourtIds
    .map((id) => tournament.courts.find((c) => c.id === id))
    .filter((c): c is Court => c !== undefined);
  const rounds = [...day.rounds].sort((a, b) => a.index - b.index);
  const slotIssues = buildSlotIssueMap(tournament, dayIndex);

  // Preserve a comfortable editing width per court; large schedules scroll instead of crushing cells.
  const tableMinWidth = 72 + courts.length * 210;
  const gridMaxWidth = courts.length <= 3 ? 72 + courts.length * 400 + 18 : undefined;

  return (
    <div
      className={styles.wrap}
      style={{ maxWidth: gridMaxWidth }}
      data-disabled={disabled}
      role="region"
      aria-label={t("wizard.review.title")}
      tabIndex={0}
    >
      <table className={styles.grid} style={{ minWidth: tableMinWidth }}>
        <thead>
          <tr>
            <th className={styles.corner} scope="col">
              {t("grid.header.round")}
            </th>
            {courts.map((c) => (
              <th key={c.id} className={styles.courtHead} scope="col">
                {c.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rounds.map((round) => (
            <tr key={round.index}>
              <th className={styles.roundHead} scope="row">
                {round.startTime ?? t("grid.roundShort", { round: round.index + 1 })}
              </th>
              {courts.map((court) => {
                const match = round.matches.find((m) => m.courtId === court.id);
                return (
                  <td
                    key={court.id}
                    className={match ? styles.cell : `${styles.cell} ${styles.idleCell}`}
                  >
                    {match ? (
                      <MatchCell
                        match={match}
                        assignment={day.assignments.find((a) => a.matchId === match.id)}
                        refName={refName}
                       colorMap={colorMap}
                       availableRefs={availableRefs}
                       disabled={disabled}
                       slotIssues={slotIssues}
                       onPin={onPin}
                       onOverride={onOverride}
                       onToggleAssistant={onToggleAssistant}
                       onToggleLineJudges={onToggleLineJudges}
                      />
                    ) : (
                      <span className={styles.idle} title={t("grid.empty")}>
                        ·
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface MatchCellProps {
  match: Match;
  assignment: Assignment | undefined;
  refName: Map<string, string>;
  colorMap: Map<string, string>;
  availableRefs: Referee[];
  disabled: boolean;
  slotIssues: Map<string, SlotIssueCode>;
  onPin: GridProps["onPin"];
  onOverride: GridProps["onOverride"];
  onToggleAssistant: GridProps["onToggleAssistant"];
  onToggleLineJudges: GridProps["onToggleLineJudges"];
}

function MatchCell({
  match,
  assignment,
  refName,
  colorMap,
  availableRefs,
  disabled,
  slotIssues,
  onPin,
  onOverride,
  onToggleAssistant,
  onToggleLineJudges,
}: MatchCellProps) {
  const head = assignment?.head ?? EMPTY_SLOT;
  const assistant = match.requiresAssistant ? assignment?.assistant ?? EMPTY_SLOT : null;
  const lineRef1 = match.requiresLineJudges ? assignment?.lineRef1 ?? EMPTY_SLOT : null;
  const lineRef2 = match.requiresLineJudges ? assignment?.lineRef2 ?? EMPTY_SLOT : null;
  const pinned =
    head.pinned ||
    (assistant?.pinned ?? false) ||
    (lineRef1?.pinned ?? false) ||
    (lineRef2?.pinned ?? false);
  const teams = [match.homeTeam, match.awayTeam].filter(Boolean).join(" – ");
  const classes = [styles.match, pinned && styles.pinnedCell, match.matchName && styles.highlight]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes}>
      <div className={styles.meta}>
        <span
          className={`${styles.gender} ${match.gender === "W" ? styles.genderW : styles.genderM}`}
        >
          {t(match.gender === "W" ? "common.gender.w" : "common.gender.m")}
        </span>
        {match.matchNo && (
          <span className={styles.matchNo}>{t("grid.matchLabel", { match: match.matchNo })}</span>
        )}
        {match.matchName && <span className={styles.matchName}>{match.matchName}</span>}
      </div>
      {teams && <div className={styles.teams}>{teams}</div>}
      <div className={styles.toggles}>
        <button
          type="button"
          className={!match.requiresAssistant ? `${styles.toggle} ${styles.toggleActive}` : styles.toggle}
          onClick={() => onToggleAssistant(match.id, !match.requiresAssistant)}
          disabled={disabled}
          aria-pressed={!match.requiresAssistant}
        >
          {t("grid.toggle.removeAssistant")}
        </button>
        <button
          type="button"
          className={
            match.requiresLineJudges ? `${styles.toggle} ${styles.toggleActive}` : styles.toggle
          }
          onClick={() => {
              if (match.requiresLineJudges && (lineRef1?.refId || lineRef2?.refId)) {
                if (!confirm(t("grid.toggle.lineJudgesConfirmDisable"))) return;
              }
              onToggleLineJudges(match.id, !match.requiresLineJudges);
            }}
          disabled={disabled}
          aria-pressed={match.requiresLineJudges}
        >
          {t("grid.toggle.lineJudges")}
        </button>
      </div>
      <SlotControl
        kind="head"
        matchId={match.id}
        slot={head}
        refName={refName}
        colorMap={colorMap}
        availableRefs={availableRefs}
        disabled={disabled}
        issue={slotIssues.get(assignmentSlotKey(match.id, "head"))}
        onPin={onPin}
        onOverride={onOverride}
      />
      {assistant && (
        <SlotControl
          kind="assistant"
          matchId={match.id}
          slot={assistant}
          refName={refName}
          colorMap={colorMap}
          availableRefs={availableRefs}
          disabled={disabled}
          issue={slotIssues.get(assignmentSlotKey(match.id, "assistant"))}
          onPin={onPin}
          onOverride={onOverride}
        />
      )}
      {lineRef1 && (
        <SlotControl
          kind="lineRef1"
          matchId={match.id}
          slot={lineRef1}
          refName={refName}
          colorMap={colorMap}
          availableRefs={availableRefs}
          disabled={disabled}
          issue={slotIssues.get(assignmentSlotKey(match.id, "lineRef1"))}
          onPin={onPin}
          onOverride={onOverride}
        />
      )}
      {lineRef2 && (
        <SlotControl
          kind="lineRef2"
          matchId={match.id}
          slot={lineRef2}
          refName={refName}
          colorMap={colorMap}
          availableRefs={availableRefs}
          disabled={disabled}
          issue={slotIssues.get(assignmentSlotKey(match.id, "lineRef2"))}
          onPin={onPin}
          onOverride={onOverride}
        />
      )}
    </div>
  );
}

interface SlotControlProps {
  kind: SlotKind;
  matchId: string;
  slot: Slot;
  refName: Map<string, string>;
  colorMap: Map<string, string>;
  availableRefs: Referee[];
  disabled: boolean;
  issue?: SlotIssueCode;
  onPin: GridProps["onPin"];
  onOverride: GridProps["onOverride"];
}

function SlotControl({
  kind,
  matchId,
  slot,
  refName,
  colorMap,
  availableRefs,
  disabled,
  issue,
  onPin,
  onOverride,
}: SlotControlProps) {
  const color = slot.refId ? colorMap.get(slot.refId) : undefined;
  const name = slot.refId ? refName.get(slot.refId) ?? slot.refId : t("grid.noReferee");
  const issueText = issue ? t(`grid.issue.${issue}`) : null;

  return (
    <div className={issue ? `${styles.slot} ${styles.slotInvalid}` : styles.slot}>
      <div className={styles.slotMain}>
        <span className={styles.role}>{roleLabel(kind)}</span>
        <span className={styles.refName}>
          <span className={styles.dot} style={{ background: color ?? "transparent" }} aria-hidden />
          {name}
        </span>
        <button
          type="button"
          className={slot.pinned ? `${styles.pin} ${styles.pinActive}` : styles.pin}
          onClick={() => onPin(matchId, kind, !slot.pinned)}
          disabled={disabled}
          aria-pressed={slot.pinned}
          title={slot.pinned ? t("grid.unpin") : t("grid.pin")}
        >
          🔒
        </button>
        <select
          className={styles.override}
          value={slot.refId ?? ""}
          disabled={disabled}
          aria-label={`${roleLabel(kind)} — ${t("grid.override")}`}
          onChange={(e) => onOverride(matchId, kind, e.target.value === "" ? null : e.target.value)}
        >
          <option value="">{t("grid.noReferee")}</option>
          {availableRefs.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      {issueText && <div className={styles.slotIssue}>{issueText}</div>}
    </div>
  );
}
