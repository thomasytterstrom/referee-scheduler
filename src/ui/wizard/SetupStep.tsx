// Setup — manual roster entry (referees are NOT imported) + which courts run on the selected day.

import { useState } from "react";
import { useStore } from "../state/store.tsx";
import { useDirectory } from "../state/directory.tsx";
import { sortByName } from "../../model/directory.ts";
import { t } from "../../i18n/t.ts";
import { makeRefColorMap } from "../grid/refColor.ts";
import { BuildGrid } from "../grid/BuildGrid.tsx";
import type { MatchFormValue } from "../grid/MatchDialog.tsx";
import { Button } from "@/ui/shadcn/ui/button";
import { Input } from "@/ui/shadcn/ui/input";
import { Checkbox } from "@/ui/shadcn/ui/checkbox";
import { StepHeader } from "../components/StepHeader.tsx";

export function SetupStep({ readOnly = false }: { readOnly?: boolean }) {
  const store = useStore();
  const dir = useDirectory();
  const [refName, setRefName] = useState("");
  const [courtName, setCourtName] = useState("");
  const [slotTime, setSlotTime] = useState("");
  const day = store.tournament.days[store.dayIndex];

  const colorMap = makeRefColorMap(store.tournament.referees.map((r) => r.id));

  // Suggest directory referees not already in this roster (add-existing); a new name creates one.
  const rosterIds = new Set(store.tournament.referees.map((r) => r.id));
  const suggestions = sortByName(dir.library).filter((r) => !rosterIds.has(r.id));

  const addReferee = () => {
    if (readOnly) return;
    const name = refName.trim();
    if (!name) return;
    const { ref } = dir.addByName(name); // create-or-reuse in the directory (auto-upsert)
    store.addReferee(ref); // add the snapshot to this tournament's roster
    setRefName("");
  };
  const addCourt = () => {
    if (readOnly) return;
    if (courtName.trim()) {
      store.addCourt(courtName);
      setCourtName("");
    }
  };
  const addSlot = () => {
    if (readOnly || !slotTime.trim()) return;
    store.addRound(store.dayIndex, slotTime);
    setSlotTime("");
  };
  // A form value maps to editMatch (fields) + the two toggle mutators (slot requirements).
  const applyMatch = (matchId: string, v: MatchFormValue) => {
    store.editMatch(matchId, { gender: v.gender, homeTeam: v.homeTeam, awayTeam: v.awayTeam });
    store.setRequiresAssistant(matchId, v.requiresAssistant);
    store.toggleLineJudges(matchId, v.requiresLineJudges);
  };

  return (
    <div className="max-w-[760px]">
      <StepHeader title={t("wizard.setup.title")} subtitle={t("wizard.setup.subtitle")} />

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <section>
          <h3 className="mb-2 text-sm text-muted-foreground">{t("wizard.setup.referees")}</h3>
          <ul className="mb-2 flex list-none flex-col gap-1.5">
            {store.tournament.referees.map((r) => (
              <li key={r.id} className="flex items-center gap-1.5">
                <span className="size-3 flex-none rounded-[3px]" style={{ background: colorMap.get(r.id) }} aria-hidden />
                <Input
                  className="flex-1"
                  value={r.name}
                  disabled={readOnly}
                  onChange={(e) => store.renameReferee(r.id, e.target.value)}
                />
                <Button
                  variant="destructive"
                  size="icon"
                  aria-label={t("common.delete")}
                  disabled={readOnly}
                  onClick={() => store.removeReferee(r.id)}
                >
                  ×
                </Button>
              </li>
            ))}
            {store.tournament.referees.length === 0 && (
              <li className="list-none text-muted-foreground italic">{t("wizard.setup.noReferees")}</li>
            )}
          </ul>
          <div className="flex gap-1.5">
            <Input
              className="flex-1"
              value={refName}
              list="referee-library"
              placeholder={t("wizard.setup.refereeName")}
              disabled={readOnly}
              onChange={(e) => setRefName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addReferee()}
            />
            <datalist id="referee-library">
              {suggestions.map((r) => (
                <option key={r.id} value={r.name} />
              ))}
            </datalist>
            <Button disabled={readOnly || !refName.trim()} onClick={addReferee}>
              {t("wizard.setup.addReferee")}
            </Button>
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-sm text-muted-foreground">{t("wizard.setup.courts")}</h3>
          <ul className="mb-2 flex list-none flex-col gap-1.5">
            {store.tournament.courts.map((c) => (
              <li key={c.id} className="flex items-center gap-1.5">
                <Input
                  className="flex-1"
                  value={c.name}
                  disabled={readOnly}
                  onChange={(e) => store.renameCourt(c.id, e.target.value)}
                />
                <Button
                  variant="destructive"
                  size="icon"
                  aria-label={t("common.delete")}
                  disabled={readOnly}
                  onClick={() => store.removeCourt(c.id)}
                >
                  ×
                </Button>
              </li>
            ))}
            {store.tournament.courts.length === 0 && (
              <li className="list-none text-muted-foreground italic">{t("wizard.setup.noCourts")}</li>
            )}
          </ul>
          <div className="flex gap-1.5">
            <Input
              className="flex-1"
              value={courtName}
              placeholder={t("wizard.setup.courtName")}
              disabled={readOnly}
              onChange={(e) => setCourtName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addCourt()}
            />
            <Button disabled={readOnly || !courtName.trim()} onClick={addCourt}>
              {t("wizard.setup.addCourt")}
            </Button>
          </div>
        </section>
      </div>

      {day && store.tournament.courts.length > 0 && (
        <section className="mt-6">
          <h3 className="mb-2 text-sm text-muted-foreground">
            {t("wizard.setup.courtsOnDay", { day: store.dayIndex + 1 })}
          </h3>
          <div className="flex flex-wrap gap-3">
            {store.tournament.courts.map((c) => (
              <label key={c.id} className="flex items-center gap-2 rounded-md border px-2.5 py-1.5">
                <Checkbox
                  disabled={readOnly}
                  checked={day.availableCourtIds.includes(c.id)}
                  onCheckedChange={(v) => store.toggleCourtOnDay(store.dayIndex, c.id, v === true)}
                />
                {c.name}
              </label>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8 border-t pt-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm text-muted-foreground">{t("wizard.setup.buildHeading")}</h3>
          {day ? (
            <Button
              variant="outline"
              size="sm"
              disabled={readOnly}
              onClick={() => {
                if (day.rounds.some((r) => r.matches.length) && !confirm(t("wizard.setup.deleteDayConfirm", { day: store.dayIndex + 1 }))) return;
                store.removeDay(store.dayIndex);
              }}
            >
              {t("wizard.setup.deleteDay")}
            </Button>
          ) : (
            <Button size="sm" disabled={readOnly} onClick={() => store.addDay()}>
              {t("wizard.setup.addDay")}
            </Button>
          )}
        </div>

        {!day ? (
          <p className="text-muted-foreground italic">{t("wizard.setup.noDays")}</p>
        ) : store.tournament.courts.length === 0 ? (
          <p className="text-muted-foreground italic">{t("wizard.setup.noCourts")}</p>
        ) : (
          <>
            <div className="mb-3 flex gap-1.5">
              <Input
                className="max-w-40"
                value={slotTime}
                placeholder={t("wizard.setup.slotPlaceholder")}
                disabled={readOnly}
                onChange={(e) => setSlotTime(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addSlot()}
              />
              <Button disabled={readOnly || !slotTime.trim()} onClick={addSlot}>
                {t("wizard.setup.addSlot")}
              </Button>
            </div>
            <BuildGrid
              tournament={store.tournament}
              dayIndex={store.dayIndex}
              onAddMatch={(roundIndex, courtId, v) =>
                store.addMatch(store.dayIndex, roundIndex, courtId, {
                  gender: v.gender,
                  homeTeam: v.homeTeam,
                  awayTeam: v.awayTeam,
                  requiresAssistant: v.requiresAssistant,
                  requiresLineJudges: v.requiresLineJudges,
                })
              }
              onEditMatch={applyMatch}
              onRemoveMatch={store.removeMatch}
              onRemoveRound={(roundIndex) => store.removeRound(store.dayIndex, roundIndex)}
              disabled={readOnly}
            />
          </>
        )}
      </section>
    </div>
  );
}
