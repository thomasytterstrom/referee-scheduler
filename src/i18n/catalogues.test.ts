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
