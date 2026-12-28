"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { applyTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/cn";

/** Follows the theme on <html>, so every toggle on the page (phone and desktop bars) agrees. */
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
const current = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

/**
 * One button between the dark and light themes, showing the one it switches to: an icon in a top bar, or a
 * labeled row in a menu.
 */
export function ThemeToggle({ className, row }: { className?: string; row?: boolean }) {
  const { t } = useI18n();
  const theme = useSyncExternalStore(subscribe, current, () => "dark" as const);
  const next: Theme = theme === "dark" ? "light" : "dark";
  const label = t(next === "light" ? "nav.toLightTheme" : "nav.toDarkTheme");
  const Icon = next === "light" ? Sun : Moon;
  if (row)
    return (
      <button
        type="button"
        onClick={() => applyTheme(next)}
        className={cn(
          "flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left font-medium hover:bg-white/10",
          className,
        )}
      >
        <Icon className="size-4" /> {t(next === "light" ? "nav.lightTheme" : "nav.darkTheme")}
      </button>
    );
  return (
    <button
      type="button"
      onClick={() => applyTheme(next)}
      aria-label={label}
      title={label}
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full text-white/65 transition hover:bg-white/10 hover:text-white",
        className,
      )}
    >
      <Icon className="size-5" />
    </button>
  );
}
