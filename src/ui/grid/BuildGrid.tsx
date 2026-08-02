// src/ui/grid/BuildGrid.tsx
// Manual builder grid (issue #13): rounds x courts for ONE day. Empty cell -> add a manual match;
// match cell -> gender/teams summary + edit/delete. No referee-slot editing (that is the Review
// Grid). Presentational: SetupStep owns the day state and passes the mutation callbacks.

import { useState } from "react";
import type { Court, Match, Tournament } from "../../model/tournament.ts";
import { t } from "../../i18n/t.ts";
import { MatchDialog, type MatchFormValue } from "./MatchDialog.tsx";
import styles from "./Grid.module.css";

export interface BuildGridProps {
  tournament: Tournament;
  dayIndex: number;
  onAddMatch: (roundIndex: number, courtId: string, value: MatchFormValue) => void;
  onEditMatch: (matchId: string, value: MatchFormValue) => void;
  onRemoveMatch: (matchId: string) => void;
  onRemoveRound: (roundIndex: number) => void;
  disabled?: boolean;
}

type DialogState =
  | { open: false }
  | { open: true; mode: "add"; roundIndex: number; courtId: string }
  | { open: true; mode: "edit"; match: Match };

export function BuildGrid({
  tournament,
  dayIndex,
  onAddMatch,
  onEditMatch,
  onRemoveMatch,
  onRemoveRound,
  disabled = false,
}: BuildGridProps) {
  const day = tournament.days[dayIndex];
  const [dialog, setDialog] = useState<DialogState>({ open: false });
  if (!day) return null;

  const courts = day.availableCourtIds
    .map((id) => tournament.courts.find((c) => c.id === id))
    .filter((c): c is Court => c !== undefined);
  const rounds = [...day.rounds].sort((a, b) => a.index - b.index);

  const submit = (value: MatchFormValue) => {
    if (dialog.open && dialog.mode === "add") onAddMatch(dialog.roundIndex, dialog.courtId, value);
    else if (dialog.open && dialog.mode === "edit") onEditMatch(dialog.match.id, value);
    setDialog({ open: false });
  };

  return (
    <div className={styles.wrap} data-disabled={disabled}>
      <table className={styles.grid}>
        <thead>
          <tr>
            <th className={styles.corner} scope="col">{t("grid.header.round")}</th>
            {courts.map((c) => (
              <th key={c.id} className={styles.courtHead} scope="col">{c.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rounds.map((round) => (
            <tr key={round.index}>
              <th className={styles.roundHead} scope="row">
                <span>{round.startTime ?? t("grid.roundShort", { round: round.index + 1 })}</span>
                <button
                  type="button"
                  className="ml-1 text-destructive"
                  aria-label={t("wizard.build.deleteSlot")}
                  disabled={disabled}
                  onClick={() => {
                    if (
                      round.matches.length &&
                      !confirm(t("wizard.setup.deleteSlotConfirm", { time: round.startTime ?? String(round.index + 1) }))
                    )
                      return;
                    onRemoveRound(round.index);
                  }}
                >
                  ×
                </button>
              </th>
              {courts.map((court) => {
                const match = round.matches.find((m) => m.courtId === court.id);
                return (
                  <td key={court.id} className={match ? styles.cell : `${styles.cell} ${styles.idleCell}`}>
                    {match ? (
                      <div className={styles.match}>
                        <div className={styles.meta}>
                          <span className={`${styles.gender} ${match.gender === "W" ? styles.genderW : styles.genderM}`}>
                            {t(match.gender === "W" ? "common.gender.w" : "common.gender.m")}
                          </span>
                        </div>
                        {(match.homeTeam || match.awayTeam) && (
                          <div className={styles.teams}>{[match.homeTeam, match.awayTeam].filter(Boolean).join(" – ")}</div>
                        )}
                        <div className="mt-1 flex gap-2 text-xs">
                          <button type="button" className="underline" disabled={disabled} onClick={() => setDialog({ open: true, mode: "edit", match })}>
                            {t("wizard.build.editMatch")}
                          </button>
                          <button type="button" className="text-destructive underline" disabled={disabled} onClick={() => onRemoveMatch(match.id)}>
                            {t("wizard.build.delete")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="w-full py-2 text-muted-foreground hover:text-primary"
                        disabled={disabled}
                        aria-label={t("wizard.build.addMatch")}
                        onClick={() => setDialog({ open: true, mode: "add", roundIndex: round.index, courtId: court.id })}
                      >
                        +
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <MatchDialog
        open={dialog.open}
        mode={dialog.open ? dialog.mode : "add"}
        initial={
          dialog.open && dialog.mode === "edit"
            ? {
                gender: dialog.match.gender,
                homeTeam: dialog.match.homeTeam ?? "",
                awayTeam: dialog.match.awayTeam ?? "",
                requiresAssistant: dialog.match.requiresAssistant,
                requiresLineJudges: dialog.match.requiresLineJudges,
              }
            : undefined
        }
        onSubmit={submit}
        onDelete={
          dialog.open && dialog.mode === "edit"
            ? () => {
                onRemoveMatch(dialog.match.id);
                setDialog({ open: false });
              }
            : undefined
        }
        onClose={() => setDialog({ open: false })}
      />
    </div>
  );
}
