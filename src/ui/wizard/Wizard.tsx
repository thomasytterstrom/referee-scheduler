// Guided-wizard shell: left vertical stepper Setup -> Import -> Generate -> Review -> Export, a
// persistent day switcher + editable tournament name in the top bar, and one work area per step.
// Steps remain freely navigable (not a locked funnel).

import { useState } from "react";
import { useStore } from "../state/store.tsx";
import { t } from "../../i18n/t.ts";
import { DaySwitcher } from "./DaySwitcher.tsx";
import { SetupStep } from "./SetupStep.tsx";
import { ImportStep } from "./ImportStep.tsx";
import { GenerateStep } from "./GenerateStep.tsx";
import { ReviewStep } from "./ReviewStep.tsx";
import { ExportStep } from "./ExportStep.tsx";
import { useSolveController } from "../solve/solveController.ts";
import { GenerateModal } from "../solve/GenerateModal.tsx";
import { Button } from "@/ui/shadcn/ui/button";
import { Input } from "@/ui/shadcn/ui/input";
import { ThemeToggle } from "../theme.tsx";
import { LanguageToggle } from "../language.tsx";

const STEPS = ["setup", "import", "generate", "review", "export"] as const;
type Step = (typeof STEPS)[number];

export interface WizardProps {
  /** Return to the tournament picker. */
  onExit?: () => void;
}

export function Wizard({ onExit }: WizardProps) {
  const store = useStore();
  const [step, setStep] = useState<Step>("setup");
  const solve = useSolveController();

  return (
    <div className="flex h-dvh items-stretch overflow-hidden bg-background text-left">
      <aside className="flex w-52 shrink-0 flex-col gap-3 border-r bg-card/80 p-3 xl:w-56 xl:p-4">
        <div className="border-b px-2 pt-1 pb-4 text-base font-bold tracking-tight">
          {t("common.appName")}
        </div>
        <nav className="flex flex-col gap-1">
          {STEPS.map((s, i) => {
            const active = step === s;
            return (
              <button
                key={s}
                type="button"
                className={
                  "flex items-center gap-2 rounded-md px-2.5 py-2 text-left font-medium transition-colors " +
                  (active
                    ? "bg-accent font-semibold text-accent-foreground shadow-sm ring-1 ring-border"
                    : "text-foreground/70 hover:bg-accent hover:text-accent-foreground")
                }
                aria-current={active ? "step" : undefined}
                onClick={() => setStep(s)}
              >
                <span
                  className={
                    "grid size-5 shrink-0 place-items-center rounded-full border text-xs " +
                    (active ? "border-primary bg-primary text-primary-foreground" : "bg-card")
                  }
                >
                  {i + 1}
                </span>
                {t(`wizard.step.${s}`)}
              </button>
            );
          })}
        </nav>
        {onExit && (
          <Button variant="outline" size="sm" className="mt-auto" onClick={onExit}>
            {t("wizard.picker.switch")}
          </Button>
        )}
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="z-10 flex min-h-16 items-center justify-between gap-4 border-b bg-background/95 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
          <Input
            className="h-9 max-w-xl flex-1 border-transparent bg-transparent text-lg font-semibold shadow-none hover:border-input focus-visible:border-input"
            value={store.name}
            aria-label={t("wizard.nameLabel")}
            disabled={store.readOnly}
            readOnly={store.readOnly}
            onChange={(e) => store.setName(e.target.value)}
          />
          <DaySwitcher />
          <div className="flex items-center gap-0.5">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </header>

        {store.conflict && (
          <div className="flex items-center gap-3 border-b bg-destructive/10 px-5 py-2 text-sm text-destructive">
            <span>{t("tournamentCloud.conflict")}</span>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                store.clearConflict();
                window.location.reload();
              }}
            >
              {t("tournamentCloud.conflictReload")}
            </Button>
            <Button size="sm" variant="ghost" onClick={store.clearConflict}>
              {t("common.cancel")}
            </Button>
          </div>
        )}

        {store.readOnly && (
          <div className="border-b bg-muted/70 px-5 py-2 text-sm text-muted-foreground">
            {t("tournamentCloud.readOnlyArchived")}
          </div>
        )}

        <section className="min-h-0 flex-1 overflow-auto bg-muted/15 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {step === "setup" && <SetupStep readOnly={store.readOnly} />}
          {step === "import" && <ImportStep readOnly={store.readOnly} />}
          {step === "generate" && <GenerateStep onGenerate={solve.start} disabled={store.readOnly} />}
          {step === "review" && (
            <ReviewStep
              bent={solve.lastRun?.bent ?? false}
              runReason={solve.lastRun?.reason === "converged" ? null : (solve.lastRun?.reason ?? null)}
              readOnly={store.readOnly}
            />
          )}
          {step === "export" && <ExportStep />}
        </section>
      </main>

      <GenerateModal
        state={solve.state}
        onCancel={solve.cancel}
        onClose={solve.dismiss}
      />
    </div>
  );
}
