import { t } from "../../i18n/t.ts";
import {
  DocHeader,
  RefLabel,
  makeRefColorMap,
  byId,
  assignmentsByMatch,
  dayCourts,
  sortedRounds,
  slotRef,
} from "./shared.tsx";
import type { PrintProps } from "./shared.tsx";

export type CallSheetsProps = PrintProps;

export function CallSheets({ tournament, dayIndex, generatedAt, tournamentName }: CallSheetsProps) {
  const day = tournament.days[dayIndex];
  const refs = byId(tournament.referees);
  const courts = dayCourts(tournament, day);
  const rounds = sortedRounds(day);
  const assignments = assignmentsByMatch(day);
  const name = tournamentName ?? t("common.appName");
  const colorMap = makeRefColorMap(tournament.referees.map((r) => r.id));

  return (
    <section className="print-artifact call-sheets">
      {courts.map((court) => {
        const entries = rounds.flatMap((round) => {
          const match = round.matches.find((m) => m.courtId === court.id);
          if (!match) return [];
          const a = assignments.get(match.id);
          return [
            {
              round,
              match,
              head: slotRef(refs, a?.head.refId ?? null),
              asst: slotRef(refs, a?.assistant?.refId ?? null),
              lineRef1: slotRef(refs, a?.lineRef1?.refId ?? null),
              lineRef2: slotRef(refs, a?.lineRef2?.refId ?? null),
            },
          ];
        });
        const showLineJudges = entries.some(({ match }) => match.requiresLineJudges);
        return (
          <section className="call-court" key={court.id}>
            <DocHeader
              tournamentName={name}
              subtitle={t("print.header.callSheet", { day: dayIndex + 1, court: court.name })}
              generatedAt={generatedAt}
            />
            <h2 className="cs-title">{court.name}</h2>
            <table className="cs-table">
              <thead>
                <tr>
                  <th>{t("print.col.time")}</th>
                  <th>{t("print.col.match")}</th>
                  <th>{t("print.col.head")}</th>
                  <th>{t("print.col.assistant")}</th>
                   {showLineJudges && <th>{t("print.col.lineRef1")}</th>}
                   {showLineJudges && <th>{t("print.col.lineRef2")}</th>}
                </tr>
              </thead>
              <tbody>
                {entries.map(({ round, match, head, asst, lineRef1, lineRef2 }) => {
                  const gender =
                    match.gender === "W" ? t("common.gender.w") : t("common.gender.m");
                  return (
                  <tr key={match.id}>
                    <td className="cs-time">
                      {round.startTime ?? t("print.roundLabel", { round: round.index + 1 })}
                    </td>
                    <td className="cs-match">
                      {match.matchName ? `${match.matchName} - ${gender}` : gender}
                    </td>
                    <td>
                      <RefLabel ref={head} colorMap={colorMap} />
                    </td>
                    <td>
                      {match.requiresAssistant ? (
                        <RefLabel ref={asst} colorMap={colorMap} />
                      ) : (
                        <span className="print-none">—</span>
                      )}
                    </td>
                    {showLineJudges && (
                      <td>
                        {match.requiresLineJudges ? (
                          <RefLabel ref={lineRef1} colorMap={colorMap} />
                        ) : (
                          <span className="print-none">—</span>
                        )}
                      </td>
                    )}
                    {showLineJudges && (
                      <td>
                        {match.requiresLineJudges ? (
                          <RefLabel ref={lineRef2} colorMap={colorMap} />
                        ) : (
                          <span className="print-none">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </section>
  );
}
