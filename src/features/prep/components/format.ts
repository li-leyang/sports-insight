import { intlLocale, type Locale } from "@/i18n/config";
import { timeZoneName } from "@/lib/time-zone-name";
import { dateTimeFormat } from "@/lib/intl";

/** "Dec 28, 9:02 PM PST" / "12月28日 21:02 美西时间": the zone named as elsewhere on the site. */
export function clockTime(iso: string, timeZone: string, locale: Locale): string {
  const at = new Date(iso);
  const when = dateTimeFormat(intlLocale[locale], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(at);
  return `${when} ${timeZoneName(at, timeZone, locale)}`;
}

/** "espn.com" for "https://www.espn.com/nba/...". */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
