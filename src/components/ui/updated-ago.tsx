"use client";

import { RefreshCw } from "lucide-react";
import { useSyncExternalStore } from "react";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";

/** "5 minutes ago", "2 hours ago" in the page language; undefined for the last 45 seconds ("just now"). */
export function relativeTime(at: string, now: number, locale: keyof typeof intlLocale): string | undefined {
  const seconds = Math.round((new Date(at).getTime() - now) / 1000);
  const format = new Intl.RelativeTimeFormat(intlLocale[locale], { numeric: "auto" });
  if (seconds > -45) return undefined;
  const minutes = Math.round(seconds / 60);
  if (minutes > -60) return format.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours > -24) return format.format(hours, "hour");
  return format.format(Math.round(hours / 24), "day");
}

const TICK = 30_000;
const subscribe = (onTick: () => void) => {
  const timer = setInterval(onTick, TICK);
  return () => clearInterval(timer);
};
/** The time, rounded to the tick, so React sees the same value until the next one. */
const clock = () => Math.floor(Date.now() / TICK) * TICK;

/**
 * When the numbers on a card were fetched, e.g. "Updated 5 minutes ago", counting on while the page is open.
 * The exact time is in the tooltip.
 */
export function UpdatedAgo({ at, className }: { at: string; className?: string }) {
  const { locale, t } = useI18n();
  // The server renders the exact time; the client switches to "5 minutes ago" and ticks every 30 seconds.
  const now = useSyncExternalStore(subscribe, clock, () => undefined);
  const exact = new Intl.DateTimeFormat(intlLocale[locale], { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(at),
  );
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-white/45", className)}>
      <RefreshCw className="size-3" aria-hidden />
      <time dateTime={at} title={exact} suppressHydrationWarning>
        {t("common.updated", {
          time: now === undefined ? exact : (relativeTime(at, now, locale) ?? t("common.justNow")),
        })}
      </time>
    </span>
  );
}
