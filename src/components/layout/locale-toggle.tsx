"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { switchLocalePath } from "@/i18n/paths";
import { rememberLocale } from "@/i18n/remember";
import { cn } from "@/lib/cn";

const options: { value: Locale; label: string }[] = [
  { value: "en", label: "EN" },
  { value: "zh", label: "中文" },
];

/** EN | 中文 switch. Remembers the choice for a year. */
export function LocaleToggle({ className }: { className?: string }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function choose(next: Locale) {
    if (next === locale) return;
    rememberLocale(next);
    // Read the URL at tap time; reading it during render would block prerendering.
    const { pathname, search } = window.location;
    startTransition(() => router.replace(switchLocalePath(pathname, next) + search));
  }

  return (
    <div
      role="radiogroup"
      aria-label={t("nav.language")}
      className={cn(
        "relative grid shrink-0 grid-cols-2 rounded-full bg-white/8 p-1 text-sm font-semibold whitespace-nowrap",
        pending && "opacity-70",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-white shadow transition-transform duration-300",
          locale === "zh" && "translate-x-full",
        )}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={locale === o.value}
          onClick={() => choose(o.value)}
          className={cn(
            "relative z-10 h-8 min-w-12 rounded-full px-3 transition-colors",
            locale === o.value ? "text-ink-950" : "text-white/70 hover:text-white",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
