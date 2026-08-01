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
