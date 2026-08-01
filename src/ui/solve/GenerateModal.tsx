// Blocking Generate modal. Two states:
//   • solving → spinner + Cancel button
//   • error   → red banner + "Close & fix" button
// Presentational only — all logic lives in solveController. Idle renders nothing.

import { Loader2 } from "lucide-react";
import { t } from "../../i18n/t.ts";
import { Button } from "@/ui/shadcn/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/ui/shadcn/ui/dialog";
import type { PrecheckFailure, SolveState } from "./solveController.ts";

export interface GenerateModalProps {
  state: SolveState;
  onCancel: () => void;
  onClose: () => void;
}

export function GenerateModal({ state, onCancel, onClose }: GenerateModalProps) {
  const solving = state.phase === "solving";

  // Blocking: no Esc / outside-click / X dismissal — the organizer must Cancel or Close & fix.
  const block = (e: Event) => e.preventDefault();

  return (
    <Dialog open={state.phase !== "idle"} onOpenChange={() => {}}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={block}
        onInteractOutside={block}
        className="items-center text-center sm:max-w-md"
      >
        {solving ? (
          <Solving onCancel={onCancel} />
        ) : (
          <ErrorState failures={state.phase === "error" ? state.failures : []} message={state.phase === "error" ? state.message : undefined} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Solving({
  onCancel,
}: Pick<GenerateModalProps, "onCancel">) {
  return (
    <>
      <DialogHeader className="items-center">
        <Loader2 className="size-10 animate-spin text-primary motion-reduce:[animation-duration:2s]" aria-hidden />
        <DialogTitle>{t("wizard.generate.inProgress")}</DialogTitle>
        <DialogDescription className="sr-only">{t("wizard.generate.subtitle")}</DialogDescription>
      </DialogHeader>
      <Button variant="outline" onClick={onCancel}>
        {t("wizard.generate.cancel")}
      </Button>
    </>
  );
}

function ErrorState({ failures, message, onClose }: { failures: PrecheckFailure[]; message?: string; onClose: () => void }) {
  return (
    <>
      <DialogHeader className="items-center">
        <DialogTitle className="text-destructive">{t("wizard.generate.blockedTitle")}</DialogTitle>
        <DialogDescription className="sr-only">{t("wizard.generate.blockedTitle")}</DialogDescription>
      </DialogHeader>
      <div
        className="w-full rounded-md border border-destructive/30 bg-destructive/10 p-3 text-left text-sm text-destructive"
        role="alert"
      >
        {message ? (
          <p>{message}</p>
        ) : (
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            {failures.map((f, i) => (
              <li key={i}>
                {t("warnings.blocker.tooManyDuties", {
                  time: f.time ?? t("common.round", { round: f.round }),
                  demand: f.demand,
                  available: f.available,
                })}
              </li>
            ))}
          </ul>
        )}
      </div>
      <Button onClick={onClose}>{t("wizard.generate.closeFix")}</Button>
    </>
  );
}
