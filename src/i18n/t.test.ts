// t() resolves a dotted key against en.json and substitutes {named} placeholders. Missing keys must
// stay visible (return the key itself) so a gap never crashes the UI.

import { describe, test, expect, afterEach } from "vitest";
import { t } from "./t.ts";
import { setLocale } from "./locale.ts";
import sv from "./sv.json";

describe("t — placeholder substitution", () => {
  test("substitutes a single named placeholder from params", () => {
    expect(t("common.day", { day: "1" })).toBe("Day 1");
  });

  test("substitutes several named placeholders in one string", () => {
    expect(
      t("warnings.blocker.tooManyDuties", { time: "14:00", demand: "3", available: "2" }),
    ).toBe(
      "Too many duties for the referees available at 14:00 — needs 3, have 2. Add a referee or availability there.",
    );
  });

  test("returns the key string on a miss", () => {
    expect(t("nope.does.not.exist")).toBe("nope.does.not.exist");
    expect(t("warnings.blocker.nope", { time: "14:00" })).toBe("warnings.blocker.nope");
  });

  test("a param not referenced by the string is ignored", () => {
    expect(t("common.generate", { unused: "x" })).toBe("Generate");
    expect(t("common.day", { day: "2", extra: "ignored" })).toBe("Day 2");
  });

  test("numeric params are stringified", () => {
    expect(t("common.day", { day: 1 })).toBe("Day 1");
    expect(t("warnings.minor.collapsed", { n: 3 })).toBe("Minor fairness notes (3)");
  });

  test("a placeholder with no matching param is left untouched", () => {
    expect(t("common.day")).toBe("Day {day}");
  });
});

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
