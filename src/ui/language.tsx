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
