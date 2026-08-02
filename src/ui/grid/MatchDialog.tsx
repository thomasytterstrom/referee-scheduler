// src/ui/grid/MatchDialog.tsx
// Add/edit a manual match (issue #13). One dialog serves both: empty-cell click -> add (blank);
// match-cell click -> edit (prefilled) with Delete. Gender required; teams optional; the
// needs-Assistant + line-judges toggles set the match's slot requirements.

import { useEffect, useState } from "react";
import type { Gender } from "../../model/tournament.ts";
import { t } from "../../i18n/t.ts";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/ui/shadcn/ui/dialog";
import { Button } from "@/ui/shadcn/ui/button";
import { Input } from "@/ui/shadcn/ui/input";
import { Checkbox } from "@/ui/shadcn/ui/checkbox";

export interface MatchFormValue {
  gender: Gender;
  homeTeam: string;
  awayTeam: string;
  requiresAssistant: boolean;
  requiresLineJudges: boolean;
}

export interface MatchDialogProps {
  open: boolean;
  mode: "add" | "edit";
  initial?: Partial<MatchFormValue>;
  onSubmit: (value: MatchFormValue) => void;
  onDelete?: () => void;
  onClose: () => void;
}

const DEFAULTS: MatchFormValue = {
  gender: "M",
  homeTeam: "",
  awayTeam: "",
  requiresAssistant: true,
  requiresLineJudges: false,
};

export function MatchDialog({ open, mode, initial, onSubmit, onDelete, onClose }: MatchDialogProps) {
  const [value, setValue] = useState<MatchFormValue>(DEFAULTS);
  useEffect(() => {
    if (open) setValue({ ...DEFAULTS, ...initial });
  }, [open, initial]);

  const set = <K extends keyof MatchFormValue>(k: K, v: MatchFormValue[K]) =>
    setValue((prev) => ({ ...prev, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(mode === "add" ? "wizard.build.addMatch" : "wizard.build.editMatch")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex gap-2" role="radiogroup" aria-label={t("wizard.build.gender")}>
            {(["M", "W"] as const).map((g) => (
              <Button
                key={g}
                type="button"
                size="sm"
                variant={value.gender === g ? "default" : "outline"}
                role="radio"
                aria-checked={value.gender === g}
                onClick={() => set("gender", g)}
              >
                {t(g === "W" ? "common.gender.w" : "common.gender.m")}
              </Button>
            ))}
          </div>
          <Input placeholder={t("wizard.build.home")} value={value.homeTeam} onChange={(e) => set("homeTeam", e.target.value)} />
          <Input placeholder={t("wizard.build.away")} value={value.awayTeam} onChange={(e) => set("awayTeam", e.target.value)} />
          <label className="flex items-center gap-2">
            <Checkbox checked={!value.requiresAssistant} onCheckedChange={(v) => set("requiresAssistant", v !== true)} />
            {t("wizard.build.removeAssistant")}
          </label>
          <label className="flex items-center gap-2">
            <Checkbox checked={value.requiresLineJudges} onCheckedChange={(v) => set("requiresLineJudges", v === true)} />
            {t("wizard.build.lineJudges")}
          </label>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {mode === "edit" && onDelete ? (
            <Button variant="destructive" onClick={onDelete}>{t("wizard.build.delete")}</Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>{t("wizard.build.cancel")}</Button>
            <Button onClick={() => onSubmit(value)}>{t(mode === "add" ? "wizard.build.add" : "wizard.build.save")}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
