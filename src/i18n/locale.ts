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
