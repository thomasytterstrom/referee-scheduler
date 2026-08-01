# Swedish Translation (sv locale) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a runtime English⇄Swedish language toggle over the existing hand-rolled i18n seam, defaulting to English, with a full Swedish catalogue and per-key English fallback.

**Architecture:** Add a module-global locale store (`src/i18n/locale.ts`) mirroring `theme.tsx`'s model — value persisted to `localStorage`, applied to `<html lang>`, with a tiny pub/sub. `t()` stays a bare function; it resolves the active locale's catalogue and falls back to English per key. One `useSyncExternalStore` in `AppInner` repaints the tree on locale change. A `LanguageToggle` button sits beside each existing `ThemeToggle`.

**Tech Stack:** React 19, TypeScript, Vite, Vitest (node environment, DOM-free), Tailwind, shadcn/radix `Button`. No i18n library.

## Global Constraints

- No i18n library — the hand-rolled seam stays.
- `t()` remains a bare function; the 21 existing call sites are NOT changed.
- All `{named}` placeholders in `sv.json` must match `en.json` exactly.
- Default locale is English; Swedish is opt-in via the toggle. No OS/`navigator.language` detection.
- Gender letters are per-locale: en = `W`/`M`, sv = `D`/`H` (Dam/Herr). Stored data model is unaffected (`gender` stays `"W"`/`"M"` in code).
- Tests run in a **DOM-free node environment** (no jsdom installed; `vite.config.ts` includes only `src/**/*.test.ts`, all pure layers). Any `localStorage`/`document` access in `locale.ts` MUST be guarded with `typeof … !== "undefined"` so its test runs in node. No React component/render tests (house style).
- Swedish glossary: Domare (referee), Huvuddomare (Head), Assisterande (Assistant), Linjedomare (line judge), Bana (court), Omgång (round), Dag (day).
- Keep `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` verbatim in translated strings.

---

### Task 1: Locale store (`locale.ts`)

**Files:**
- Create: `src/i18n/locale.ts`
- Test: `src/i18n/locale.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type Locale = "en" | "sv"`
  - `getLocale(): Locale`
  - `setLocale(next: Locale): void` — writes module var + `localStorage.locale` + `document.documentElement.lang`, notifies subscribers; no-op if unchanged.
  - `subscribeLocale(listener: () => void): () => void` — returns an unsubscribe fn.
  - `formatDateTime(iso: string): string` — `toLocaleString` with `sv-SE` or `en-GB` per active locale.

- [ ] **Step 1: Write the failing test**

Create `src/i18n/locale.test.ts`:

```ts
// locale.ts owns the active UI locale. Tests run in a DOM-free node environment, so they assert the
// in-memory behavior (default, switch, notify) and locale-aware date formatting; localStorage and
// <html lang> side effects are guarded in locale.ts and verified manually in the app.

import { describe, test, expect, beforeEach } from "vitest";
import { getLocale, setLocale, subscribeLocale, formatDateTime } from "./locale.ts";

beforeEach(() => setLocale("en"));

describe("locale store", () => {
  test("defaults to en", () => {
    expect(getLocale()).toBe("en");
  });

  test("setLocale switches the active locale", () => {
    setLocale("sv");
    expect(getLocale()).toBe("sv");
  });

  test("setLocale notifies subscribers on change", () => {
    let hits = 0;
    const off = subscribeLocale(() => {
      hits++;
    });
    setLocale("sv");
    setLocale("en");
    off();
    expect(hits).toBe(2);
  });

  test("setLocale does not notify when the locale is unchanged", () => {
    let hits = 0;
    const off = subscribeLocale(() => {
      hits++;
    });
    setLocale("en"); // already en from beforeEach
    off();
    expect(hits).toBe(0);
  });

  test("unsubscribe stops further notifications", () => {
    let hits = 0;
    const off = subscribeLocale(() => {
      hits++;
    });
    off();
    setLocale("sv");
    expect(hits).toBe(0);
  });

  test("formatDateTime differs by active locale", () => {
    const iso = "2026-08-01T14:30:00.000Z";
    setLocale("sv");
    const svOut = formatDateTime(iso);
    setLocale("en");
    const enOut = formatDateTime(iso);
    expect(svOut).not.toBe(enOut);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/i18n/locale.test.ts`
Expected: FAIL — `Cannot find module './locale.ts'`.

- [ ] **Step 3: Write minimal implementation**

Create `src/i18n/locale.ts`:

```ts
// Active UI locale for the hand-rolled i18n seam. Mirrors theme.tsx's model: a module-global value,
// persisted to localStorage and applied to <html lang>, with a tiny pub/sub so one useSyncExternalStore
// at the app root repaints the tree on change. Catalogues live in t.ts; this module owns only "which".
// localStorage/document are guarded: unit tests run in a DOM-free node environment.

export type Locale = "en" | "sv";

const KEY = "locale";
const listeners = new Set<() => void>();
const store = typeof localStorage !== "undefined" ? localStorage : undefined;

let current: Locale = store?.getItem(KEY) === "sv" ? "sv" : "en";
applyLang(current);

function applyLang(locale: Locale) {
  if (typeof document !== "undefined") document.documentElement.lang = locale;
}

export function getLocale(): Locale {
  return current;
}

export function setLocale(next: Locale) {
  if (next === current) return;
  current = next;
  store?.setItem(KEY, next);
  applyLang(next);
  for (const listener of listeners) listener();
}

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Locale-aware date/time for the picker's "Updated …" labels. Everything else is ISO storage.
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(current === "sv" ? "sv-SE" : "en-GB");
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/i18n/locale.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/i18n/locale.ts src/i18n/locale.test.ts
git commit -m "feat: add locale store for i18n runtime toggle"
```

---

### Task 2: Swedish catalogue (`sv.json`) + parity test

**Files:**
- Create: `src/i18n/sv.json`
- Test: `src/i18n/catalogues.test.ts`

**Interfaces:**
- Consumes: `src/i18n/en.json` (the structure to mirror).
- Produces: `src/i18n/sv.json` — same key paths as `en.json`, Swedish values, `{named}` placeholders intact. Later imported by `t.ts` (Task 3).

- [ ] **Step 1: Write the failing test**

Create `src/i18n/catalogues.test.ts`:

```ts
// The sv catalogue must mirror en exactly — same key paths, no gaps, no extras. Per-key English
// fallback (t.ts) makes a gap non-fatal at runtime, but this guards completeness so no Swedish
// screen silently shows English.

import { describe, test, expect } from "vitest";
import en from "./en.json";
import sv from "./sv.json";

// Every leaf key path in a nested catalogue, dot-joined.
function paths(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    paths(v, prefix ? `${prefix}.${k}` : k),
  );
}

describe("sv catalogue mirrors en", () => {
  test("every en key path exists in sv and vice versa", () => {
    expect(paths(sv).sort()).toEqual(paths(en).sort());
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/i18n/catalogues.test.ts`
Expected: FAIL — `Cannot find module './sv.json'`.

- [ ] **Step 3: Write minimal implementation**

Create `src/i18n/sv.json` (mirrors `en.json` exactly; gender `D`/`H`):

```json
{
  "common": {
    "appName": "Domarschema",
    "generate": "Generera",
    "reshuffle": "Blanda om",
    "import": "Importera",
    "export": "Exportera",
    "print": "Skriv ut",
    "cancel": "Avbryt",
    "back": "Tillbaka",
    "next": "Nästa",
    "save": "Spara",
    "delete": "Ta bort",
    "close": "Stäng",
    "day": "Dag {day}",
    "round": "omgång {round}",
    "gender": { "w": "D", "m": "H" },
    "role": {
      "head": "Huvuddomare",
      "assistant": "Assisterande",
      "lineRef1": "Linje-1",
      "lineRef2": "Linje-2"
    }
  },
  "wizard": {
    "step": {
      "setup": "Uppställning",
      "import": "Import",
      "generate": "Generera",
      "review": "Granska",
      "export": "Export"
    },
    "setup": {
      "title": "Uppställning",
      "subtitle": "Lägg till domare och banor, välj sedan vilka banor som spelar varje dag.",
      "referees": "Domare",
      "courts": "Banor",
      "refsPerMatch": "Domare per match",
      "availability": "Tillgänglighet",
      "addReferee": "Lägg till domare",
      "addCourt": "Lägg till bana",
      "refereeName": "Domarnamn (befintligt eller nytt)",
      "courtName": "Bannamn",
      "noReferees": "Inga domare än — lägg till din trupp.",
      "noCourts": "Inga banor än — lägg till banor eller importera ett schema.",
      "courtsOnDay": "Banor på dag {day}"
    },
    "import": {
      "title": "Importera från Profixio",
      "instructions": "Ladda upp den exporterade matchfilen från",
      "profixioLabel": "Profixio",
      "upload": "Ladda upp filer",
      "helpSummary": "Så exporterar du från Profixio",
      "helpStep1": "Öppna din turnering i Profixio",
      "helpStep2": "Gå till Matcher",
      "helpStep3": "Välj Matchlista/utskrift → Addons → Export",
      "helpStep4": "Ladda upp den nedladdade filen här",
      "rowsImported": "Importerade {count} matcher.",
      "rowsSkipped": "Hoppade över {count} rader.",
      "rowError": "Rad {row}: {message}",
      "added": "{count} nya",
      "moved": "{count} flyttade",
      "removed": "{count} borttagna",
      "fileCountsHeading": "Antal matcher per fil",
      "fileCount": "{file}: {count}",
      "warningsHeading": "Varningar",
      "errorsHeading": "Radfel"
    },
    "generate": {
      "title": "Generera schema",
      "subtitle": "Fyll varje match med huvuddomare och assisterande.",
      "run": "Generera",
      "reshuffle": "Blanda om",
      "inProgress": "Genererar…",
      "cancel": "Avbryt",
      "blockedTitle": "Kan inte generera än",
      "closeFix": "Stäng & åtgärda",
      "bentBanner": "Genererat med vissa rättviseregler tänjda — se varningar.",
      "placeholder": "Generering körs här i ett senare steg.",
      "noCourts": "Inga banor valda för denna dag — aktivera minst en bana i Uppställning."
    },
    "review": {
      "title": "Granska",
      "subtitle": "Nåla fast eller ändra valfri plats — rutnätet redigerar den valda dagen.",
      "empty": "Inga matcher än — importera ett schema för att granska."
    },
    "export": {
      "title": "Export",
      "subtitle": "Ladda ner en JSON-säkerhetskopia eller spara i webbläsarens bibliotek.",
      "downloadJson": "Ladda ner JSON",
      "importJson": "Läs in JSON",
      "saveLibrary": "Spara i bibliotek",
      "saved": "Sparat i webbläsarens bibliotek.",
      "print": "Skriv ut",
      "printSubtitle": "Skriv ut banblad för den valda dagen.",
      "printArtifact": "Skriv ut {artifact}",
      "noDay": "Inga matcher än — importera ett schema för att skriva ut."
    },
    "picker": {
      "new": "Ny turnering",
      "import": "Importera JSON",
      "importError": "Kunde inte importera filen: {error}",
      "empty": "Inga sparade turneringar än.",
      "updated": "Uppdaterad {date}",
      "defaultName": "Namnlös turnering",
      "switch": "Byt turnering",
      "tagline": "Rättvisa domarscheman för varje beachturnering.",
      "yourTournaments": "Dina turneringar"
    },
    "nameLabel": "Turneringsnamn"
  },
  "grid": {
    "toggle": { "overview": "Översikt", "grid": "Rutnät", "lineJudges": "Linjedomare", "lineJudgesConfirmDisable": "Ta bort tilldelade linjedomare?" },
    "header": { "round": "Omgång", "court": "Bana" },
    "matchLabel": "Match {match}",
    "noAssistant": "—",
    "empty": "Ingen match",
    "pin": "Nåla fast",
    "unpin": "Lossa",
    "pinned": "Fastnålad",
    "override": "Välj domare",
    "noReferee": "—",
    "roundShort": "O{round}",
    "issue": {
      "doubleBooked": "Konflikt: redan tilldelad denna omgång",
      "unavailable": "Konflikt: domare otillgänglig denna omgång"
    }
  },
  "warnings": {
    "header": {
      "clean": "Inga problem — alla domare är balanserade och utvilade.",
      "cleanSub": "Vila, balans och parning ligger inom målvärdena.",
      "yellowOnly": "Schemat ser bra ut — några mindre rättvisenoteringar.",
      "amber": "Några problem värda att titta på.",
      "blocker": "Lösning blockerad — åtgärda detta innan generering."
    },
    "run": {
      "budget": "Genereringen stoppade vid tidsgränsen — resultatet kanske inte är optimalt. Generera igen för att fortsätta förbättra.",
      "cancelled": "Du stoppade genereringen tidigt — visar bästa resultatet hittills. Generera igen för att fortsätta."
    },
    "blocker": {
      "tooManyDuties": "För många uppdrag för tillgängliga domare {time} — behöver {demand}, har {available}. Lägg till en domare eller tillgänglighet där."
    },
    "hint": {
      "generic": "Blanda om eller ändra för att förbättra.",
      "forcedRest": "Inte tillräckligt med domare {t1}–{t2} — lägg till tillgänglighet eller en domare där."
    },
    "rest": {
      "headline": "Vileregel tänjd — {n} domare arbetar för länge utan paus",
      "instance": "{ref}: {s} uppdrag i rad, {t1}–{t2}"
    },
    "headBalance": {
      "headline": "Huvuddomaruppdrag ojämna — {n} domare utanför mål",
      "over": "{ref}: {k} huvuddomaruppdrag över mål",
      "under": "{ref}: {k} huvuddomaruppdrag under mål"
    },
    "asstBalance": {
      "headline": "Assisterandeuppdrag ojämna — {n} domare utanför mål",
      "over": "{ref}: {k} assisterandeuppdrag över mål",
      "under": "{ref}: {k} assisterandeuppdrag under mål"
    },
    "minor": {
      "collapsed": "Mindre rättvisenoteringar ({n})",
      "gender": "{ref}: ojämn könsfördelning i {role}-uppdrag",
      "pair": "{refA} → {refB} parade {count}×, över det vanliga {cap}",
      "sits": "{ref}: {k} omgångar vila i rad, {t1}–{t2}",
      "backToBack": "{ref}: huvuddomare {t1} och sedan {t2} — kan varvas"
    }
  },
  "print": {
    "artifact": {
      "wallGrid": "Stort väggschema",
      "dutySlips": "Domaruppdragslappar",
      "callSheets": "Banblad"
    },
    "header": {
      "allCourts": "Dag {day} — alla banor",
      "dutySlips": "Dag {day} — domaruppdragslappar",
      "callSheet": "Dag {day} — {court}",
      "generatedAt": "Genererat {timestamp}"
    },
    "slip": {
      "title": "Dina uppdrag idag",
      "dutyCount": "{count} uppdrag",
      "none": "Inga uppdrag idag."
    },
    "roundLabel": "O{round}",
    "roleShort": {
      "head": "H",
      "assistant": "A",
      "lineRef1": "L1",
      "lineRef2": "L2"
    },
    "col": {
      "round": "Omgång",
      "time": "Tid",
      "court": "Bana",
      "match": "Match",
      "class": "Klass",
      "role": "Roll",
      "head": "Huvuddomare",
      "assistant": "Assisterande",
      "lineRef1": "Linje-1",
      "lineRef2": "Linje-2"
    }
  },
  "refereeView": {
    "heading": "Domare",
    "round": "O{round}",
    "abbr": { "head": "H", "assistant": "A", "lineRef1": "L1", "lineRef2": "L2", "sit": "·" },
    "resting": "Vilar",
    "unavailable": "Otillgänglig",
    "load": "{count} / {target}",
    "empty": "Inga domare tillgängliga denna dag.",
    "cumulativeHeading": "Totalt till och med dag {day}"
  },
  "library": {
    "title": "Domarbibliotek",
    "subtitle": "Sparade domarnamn, återanvända mellan turneringar. Lägg till domare i en turnerings Uppställning; byt namn eller ta bort dem här.",
    "empty": "Inga sparade domare än — lägg till domare i en turnerings Uppställning.",
    "rename": "Byt namn på domare",
    "duplicate": "En domare med namnet ”{name}” finns redan.",
    "confirmDelete": "Ta bort ”{name}” från biblioteket? Turneringar som redan använder domaren behåller sin kopia."
  },
  "cloud": {
    "title": "Molnkatalogsynk",
    "subtitle": "Logga in för att synka detta domarbibliotek med den delade federationskatalogen.",
    "unconfigured": "Molnsynk är av. Lägg till VITE_SUPABASE_URL och VITE_SUPABASE_ANON_KEY för att aktivera Supabase.",
    "email": "E-postadress",
    "signIn": "Skicka magisk länk",
    "sending": "Skickar…",
    "signOut": "Logga ut",
    "linkSent": "Kolla din e-post för en inloggningslänk.",
    "syncedAs": "Synkad som {email}.",
    "status": "Status: {status}",
    "sync": {
      "local": "endast lokalt",
      "syncing": "synkar",
      "synced": "synkad",
      "error": "synkfel"
    }
  },
  "tournamentCloud": {
    "loading": "Laddar…",
    "shared": "delad",
    "archive": "Arkivera",
    "unarchive": "Återställ",
    "conflict": "Denna turnering ändrades på annat håll — dina osparade ändringar kan skriva över deras.",
    "conflictReload": "Läs in senaste",
    "readOnlyArchived": "Denna turnering är arkiverad och öppnas skrivskyddad. Återställ den från väljaren för att redigera.",
    "filter": {
      "active": "Aktiva",
      "archived": "Arkiverade",
      "emptyArchived": "Inga arkiverade turneringar."
    },
    "share": {
      "title": "Dela turnering",
      "emailPlaceholder": "Bjud in via e-postadress",
      "invite": "Bjud in",
      "pending": "inbjudan väntar",
      "noEditors": "Inga medredigerare än."
    }
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/i18n/catalogues.test.ts`
Expected: PASS (1 test). If it fails, the diff names the mismatched key path — fix `sv.json` to mirror `en.json`.

- [ ] **Step 5: Commit**

```bash
git add src/i18n/sv.json src/i18n/catalogues.test.ts
git commit -m "feat: add Swedish catalogue sv.json with parity test"
```

---

### Task 3: Locale-aware `t()` with English fallback

**Files:**
- Modify: `src/i18n/t.ts` (whole file rewrite — currently 26 lines)
- Test: `src/i18n/t.test.ts` (add locale + fallback cases)

**Interfaces:**
- Consumes: `getLocale` from `./locale.ts`; catalogues `en`, `sv`.
- Produces: `t(key, params?)` unchanged signature — now resolves `catalogues[getLocale()]` then falls back to `en` per key, then raw key.

- [ ] **Step 1: Write the failing test**

Add to `src/i18n/t.test.ts` — new imports at top and a new `describe` block at the end:

```ts
import { setLocale } from "./locale.ts";
import sv from "./sv.json";
```

```ts
describe("t — locale selection and English fallback", () => {
  // Keep other suites (which assume English) unaffected.
  afterEach(() => setLocale("en"));

  test("resolves the active locale's catalogue", () => {
    setLocale("sv");
    expect(t("common.generate")).toBe("Generera");
  });

  test("substitutes placeholders in the active locale", () => {
    setLocale("sv");
    expect(t("common.day", { day: 3 })).toBe("Dag 3");
  });

  test("falls back to English when the active catalogue lacks a key", () => {
    setLocale("sv");
    const saved = (sv as Record<string, Record<string, string>>).common.generate;
    delete (sv as Record<string, Record<string, string>>).common.generate;
    try {
      expect(t("common.generate")).toBe("Generate"); // English fallback, not raw key
    } finally {
      (sv as Record<string, Record<string, string>>).common.generate = saved;
    }
  });

  test("returns the raw key when missing in both locales", () => {
    setLocale("sv");
    expect(t("nope.does.not.exist")).toBe("nope.does.not.exist");
  });
});
```

Add `afterEach` to the vitest import line: `import { describe, test, expect, afterEach } from "vitest";`

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/i18n/t.test.ts`
Expected: FAIL — `t("common.generate")` returns `"Generate"` under sv (t.ts still English-only), so the "resolves the active locale's catalogue" test fails expecting `"Generera"`.

- [ ] **Step 3: Write minimal implementation**

Replace the entire contents of `src/i18n/t.ts`:

```ts
// Hand-rolled i18n seam: resolve a dotted key against the active locale's catalogue, falling back to
// English per key (so a partial sv.json shows English, not raw keys), then substitute {named}
// placeholders. No i18n library. The active locale comes from locale.ts.

import en from "./en.json";
import sv from "./sv.json";
import { getLocale } from "./locale.ts";

type Params = Record<string, string | number>;

const catalogues = { en, sv };

// Walk the dotted key into a nested catalogue; undefined if any segment misses or is not a string.
function resolve(catalogue: unknown, key: string): string | undefined {
  let node = catalogue;
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null || !(part in node)) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" ? node : undefined;
}

export function t(key: string, params?: Params): string {
  const template = resolve(catalogues[getLocale()], key) ?? resolve(en, key);
  if (template === undefined) return key; // missing in both locales: stay visible, never crash
  if (params === undefined) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/i18n/t.test.ts`
Expected: PASS (all original cases + 4 new).

- [ ] **Step 5: Commit**

```bash
git add src/i18n/t.ts src/i18n/t.test.ts
git commit -m "feat: make t() locale-aware with per-key English fallback"
```

---

### Task 4: `LanguageToggle` component

**Files:**
- Create: `src/ui/language.tsx`

**Interfaces:**
- Consumes: `getLocale`, `setLocale`, `subscribeLocale` from `@/i18n/locale.ts`; `Button` from `@/ui/shadcn/ui/button`; `useSyncExternalStore` from React.
- Produces: `LanguageToggle({ className }: { className?: string })`.

- [ ] **Step 1: Create the component**

Create `src/ui/language.tsx` (parallels `theme.tsx`):

```tsx
// Language toggle. Sits beside ThemeToggle; flips the active locale (en ⇄ sv) via locale.ts, which
// persists to localStorage and notifies the subscription in AppInner to repaint. Shows the current
// locale as text (no clean flag glyph in lucide); the a11y label names the target language.

import { useSyncExternalStore } from "react";
import { Button } from "@/ui/shadcn/ui/button";
import { getLocale, setLocale, subscribeLocale } from "@/i18n/locale.ts";

export function LanguageToggle({ className }: { className?: string }) {
  const locale = useSyncExternalStore(subscribeLocale, getLocale);
  const next = locale === "sv" ? "en" : "sv";
  const label = next === "sv" ? "Byt till svenska" : "Switch to English";
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      className={className}
      onClick={() => setLocale(next)}
    >
      <span className="text-xs font-semibold uppercase">{locale}</span>
    </Button>
  );
}
```

- [ ] **Step 2: Verify it type-checks and lints**

Run: `npm run build && npm run lint`
Expected: build succeeds, lint clean. (No unit test — component, per house style.)

- [ ] **Step 3: Commit**

```bash
git add src/ui/language.tsx
git commit -m "feat: add LanguageToggle component"
```

---

### Task 5: Repaint seam in `AppInner`

**Files:**
- Modify: `src/App.tsx` (add import + one subscription line in `AppInner`)

**Interfaces:**
- Consumes: `getLocale`, `subscribeLocale` from `./i18n/locale.ts`; `useSyncExternalStore` from React.
- Produces: nothing new; a locale change now re-renders whichever branch (`Wizard` or `TournamentPicker`) is mounted.

- [ ] **Step 1: Add the import**

At the top of `src/App.tsx`, after the existing `import { useEffect, useState } from "react";` line, change it to also import `useSyncExternalStore`, and add the locale import:

```ts
import { useEffect, useState, useSyncExternalStore } from "react";
```

Add alongside the other imports:

```ts
import { getLocale, subscribeLocale } from "./i18n/locale.ts";
```

- [ ] **Step 2: Subscribe in `AppInner`**

In `function AppInner()`, add as the first line of the body (before `const { session, client } = useCloudDirectory();`):

```ts
  // Re-render the tree when the locale changes; t() reads the active locale at render time.
  useSyncExternalStore(subscribeLocale, getLocale);
```

- [ ] **Step 3: Verify build + lint + tests**

Run: `npm run build && npm run lint && npm test`
Expected: all pass, 150 tests (144 baseline + 6 locale). No regression.

- [ ] **Step 4: Commit**

```bash
git add src/App.tsx
git commit -m "feat: repaint app tree on locale change"
```

---

### Task 6: Mount `LanguageToggle` + locale-format picker dates

**Files:**
- Modify: `src/ui/wizard/Wizard.tsx` (add toggle beside `ThemeToggle`, line ~86)
- Modify: `src/ui/picker/TournamentPicker.tsx` (add toggle beside `ThemeToggle` line ~62; swap two date renders to `formatDateTime`)

**Interfaces:**
- Consumes: `LanguageToggle` from `../language.tsx` (Wizard) / `../language.tsx` (Picker); `formatDateTime` from `@/i18n/locale.ts` (Picker).
- Produces: nothing new.

- [ ] **Step 1: Wizard — import and mount**

In `src/ui/wizard/Wizard.tsx`, add near the `ThemeToggle` import:

```ts
import { LanguageToggle } from "../language.tsx";
```

Change the header block (line ~85-86) from:

```tsx
          <DaySwitcher />
          <ThemeToggle />
```

to:

```tsx
          <DaySwitcher />
          <LanguageToggle />
          <ThemeToggle />
```

- [ ] **Step 2: Picker — import and mount both in a flex wrapper**

In `src/ui/picker/TournamentPicker.tsx`, add near the `ThemeToggle` import (line 21):

```ts
import { LanguageToggle } from "../language.tsx";
```

The existing `ThemeToggle` is absolutely positioned alone (line 62). Replace:

```tsx
      <ThemeToggle className="absolute top-4 right-4 z-10 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground" />
```

with a flex wrapper holding both:

```tsx
      <div className="absolute top-4 right-4 z-10 flex items-center gap-1">
        <LanguageToggle className="text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground" />
        <ThemeToggle className="text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground" />
      </div>
```

- [ ] **Step 3: Picker — locale-format the "Updated" dates**

In `src/ui/picker/TournamentPicker.tsx`, add `formatDateTime` to the imports:

```ts
import { formatDateTime } from "@/i18n/locale.ts";
```

At both occurrences (lines ~255 and ~387), replace:

```tsx
{t("wizard.picker.updated", { date: new Date(m.updatedAt).toLocaleString() })}
```

with:

```tsx
{t("wizard.picker.updated", { date: formatDateTime(m.updatedAt) })}
```

- [ ] **Step 4: Verify build + lint + full test run**

Run: `npm run build && npm run lint && npm test`
Expected: build succeeds, lint clean, 150 tests pass.

- [ ] **Step 5: Manual verification (print + referee view)**

Run: `npm run dev`. In the browser:
1. Picker shows `EN`/`SV` toggle top-right beside theme; click `SV` → picker text + tagline turn Swedish, `Updated` date reformats; reload → stays Swedish (localStorage).
2. Open a tournament → wizard header shows the toggle; switch to `SV` → labels turn Swedish, typed tournament data intact (no reload).
3. Confirm the **print** view (`common.print` / `print.*`) and the **referee view** (`refereeView.*`) render Swedish under `sv` — confirming those code paths share the same JS module context and are covered by the seam. If print opens a separate React root that misses the locale, note it and translate at that boundary (not expected — print renders in the same document).
4. `<html lang>` reflects the active locale (DevTools → `<html>` element).

- [ ] **Step 6: Commit**

```bash
git add src/ui/wizard/Wizard.tsx src/ui/picker/TournamentPicker.tsx
git commit -m "feat: mount language toggle and locale-format picker dates"
```

---

## Self-Review

**Spec coverage (issue #14):**
- `sv.json` mirroring `en.json`, Swedish, placeholders intact → Task 2. ✅
- Locale seam in `t.ts` with English fallback per key → Task 3. ✅
- Language toggle beside `ThemeToggle`, localStorage-persisted → Tasks 4–6. ✅
- Print + referee view read from locale → covered by the shared seam; verified in Task 6 Step 5. ✅
- Date formatting reads the locale → Task 1 (`formatDateTime`) + Task 6 Step 3. ✅
- Open decision resolved: runtime toggle (en⇄sv), default English → Tasks 1, 3, grill decisions. ✅
- Gender H/D per locale → Task 2 (`common.gender` = `D`/`H`). ✅
- Out of scope honored: no i18n library, no pluralization, no number formatting. ✅

**Placeholder scan:** No TBD/TODO; every code step has concrete content.

**Type consistency:** `Locale`, `getLocale`, `setLocale`, `subscribeLocale`, `formatDateTime` used identically across Tasks 1, 3, 4, 5, 6. `catalogues = { en, sv }` keyed by `Locale`. `LanguageToggle({ className })` matches `ThemeToggle`'s prop shape.

**Note for implementer:** Run `npm test` from the worktree root. The `-- <path>` filter narrows to one file during red/green; the final step of Tasks 5–6 runs the full suite.
