"use client";

import { useSyncExternalStore } from "react";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { relativeTime } from "@/lib/relative-time";
import { dateTimeFormat } from "@/lib/intl";

const TICK = 30_000;
const subscribe = (onTick: () => void) => {
  const timer = setInterval(onTick, TICK);
  return () => clearInterval(timer);
};
const clock = () => Math.floor(Date.now() / TICK) * TICK;

/** "2 hours ago", counting on while the page is open; the server renders the time of day, the exact time is the tooltip. */
export function TimeAgo({ at, className }: { at: string; className?: string }) {
  const { locale, t } = useI18n();
  const now = useSyncExternalStore(subscribe, clock, () => undefined);
  const date = new Date(at);
  const exact = dateTimeFormat(intlLocale[locale], { dateStyle: "medium", timeStyle: "short" }).format(date);
  const short = dateTimeFormat(intlLocale[locale], { hour: "numeric", minute: "2-digit" }).format(date);
  return (
    <time dateTime={at} title={exact} className={className} suppressHydrationWarning>
      {now === undefined ? short : (relativeTime(at, now, locale) ?? t("common.justNow"))}
    </time>
  );
}
