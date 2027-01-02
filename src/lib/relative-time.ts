import { intlLocale } from "@/i18n/config";
import { relativeTimeFormat } from "@/lib/intl";

/** "5 minutes ago", "2 hours ago" in the page language; undefined for the last 45 seconds ("just now"). */
export function relativeTime(at: string, now: number, locale: keyof typeof intlLocale): string | undefined {
  const seconds = Math.round((new Date(at).getTime() - now) / 1000);
  const format = relativeTimeFormat(intlLocale[locale], { numeric: "auto" });
  if (seconds > -45) return undefined;
  const minutes = Math.round(seconds / 60);
  if (minutes > -60) return format.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours > -24) return format.format(hours, "hour");
  return format.format(Math.round(hours / 24), "day");
}
