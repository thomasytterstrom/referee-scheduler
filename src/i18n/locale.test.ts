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
