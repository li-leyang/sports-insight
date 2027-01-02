import { intlLocale, type Locale } from "@/i18n/config";
import { dateTimeFormat } from "@/lib/intl";

/**
 * When a page was saved for offline, as the banner and the card say it: the time alone today ("14:05",
 * "2:05 PM"), else with the day too ("1月2日 14:05", "Jan 2, 2:05 PM").
 */
export function savedAtLabel(at: Date, now: Date, locale: Locale, timeZone?: string): string {
  const day = (d: Date) => dateTimeFormat("en-CA", { timeZone, dateStyle: "short" }).format(d);
  const sameDay = day(at) === day(now);
  return dateTimeFormat(intlLocale[locale], {
    timeZone,
    ...(sameDay ? {} : { month: "short", day: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
    hourCycle: locale === "zh" ? "h23" : "h12",
  }).format(at);
}
