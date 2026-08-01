// Import — drop one or more files (.xlsx/.csv/.tsv), run the fixture parser as a
// fast-fill overlay onto the current tournament (via store.mergeImport), and surface the merge report
// (per-file counts, union added/moved/removed, warnings, per-row errors). Referees are never touched.

import { useState } from "react";
import { useStore } from "../state/store.tsx";
import type { MergeResult } from "../../import/fixtures.ts";
import { t } from "../../i18n/t.ts";
import { FileDrop } from "../components/FileDrop.tsx";

function importedCount(result: MergeResult): number {
  return result.fileCounts.reduce((sum, file) => sum + file.matchCount, 0);
}

const PROFIXIO_URL =
  "https://www.profixio.com/app/tournaments?term=&filters[open_registration]=false&filters[land_id]=se&filters[type]=turnering&filters[idrett]=SVB&filters[listingtype]=competitions&filters[show_club_tournaments]=false&tab=cuper";

export function ImportStep({ readOnly = false }: { readOnly?: boolean }) {
  const store = useStore();
  const [result, setResult] = useState<MergeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onFiles = async (files: File[]) => {
    if (readOnly) return;
    try {
      setError(null);
      const inputs = await Promise.all(
        files.map(async (file) => ({
          name: file.name,
          input: /\.xlsx$/i.test(file.name) ? await file.arrayBuffer() : await file.text(),
        })),
      );
      setResult(store.importMatches(inputs));
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="w-full">
      <header className="mb-4">
        <h3 className="text-base font-semibold">{t("wizard.import.title")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("wizard.import.instructions")}{" "}
          <a href={PROFIXIO_URL} target="_blank" rel="noopener noreferrer" className="underline text-primary hover:text-primary/80">
            {t("wizard.import.profixioLabel")}
          </a>
        </p>
      </header>

      <FileDrop
        accept=".xlsx,.csv,.tsv"
        label={t("wizard.import.upload")}
        multiple
        disabled={readOnly}
        onFiles={onFiles}
      />

      <details className="mt-3 text-sm text-muted-foreground">
        <summary className="cursor-pointer font-medium hover:text-foreground">
          {t("wizard.import.helpSummary")}
        </summary>
        <ol className="mt-2 list-decimal pl-5 space-y-1">
          <li>{t("wizard.import.helpStep1")}</li>
          <li>{t("wizard.import.helpStep2")}</li>
          <li>{t("wizard.import.helpStep3")}</li>
          <li>{t("wizard.import.helpStep4")}</li>
        </ol>
      </details>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {result && (
        <div className="mt-4 flex flex-col gap-2">
          <p className="font-semibold">
            {t("wizard.import.rowsImported", { count: importedCount(result) })}{" "}
            <span className="font-normal text-muted-foreground">
              {t("wizard.import.added", { count: result.added.length })} ·{" "}
              {t("wizard.import.moved", { count: result.moved.length })} ·{" "}
              {t("wizard.import.removed", { count: result.removed.length })}
            </span>
          </p>
          {result.fileCounts.length > 0 && (
            <details>
              <summary>{t("wizard.import.fileCountsHeading")} ({result.fileCounts.length})</summary>
              <ul className="mt-1 pl-5 text-muted-foreground">
                {result.fileCounts.map((file, i) => (
                  <li key={`${file.fileName}-${i}`}>
                    {t("wizard.import.fileCount", { file: file.fileName, count: file.matchCount })}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {result.warnings.length > 0 && (
            <details>
              <summary>{t("wizard.import.warningsHeading")} ({result.warnings.length})</summary>
              <ul className="mt-1 pl-5 text-muted-foreground">
                {result.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </details>
          )}
          {result.errors.length > 0 && (
            <details open>
              <summary className="text-destructive">
                {t("wizard.import.errorsHeading")} ({result.errors.length})
              </summary>
              <ul className="mt-1 pl-5 text-muted-foreground">
                {result.errors.map((er, i) => (
                  <li key={i}>{er}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
