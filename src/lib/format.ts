import { intlLocale, type Locale } from "@/i18n/config";

/** "$49.5M" in English, "4950万美元" in Chinese. */
export function formatMoney(usd: number, locale: Locale): string {
  if (locale === "zh") {
    const wan = usd / 10_000;
    return `${new Intl.NumberFormat("zh-CN", { maximumFractionDigits: wan >= 100 ? 0 : 1 }).format(wan)}万美元`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(usd);
}

/** Full amount, e.g. "$49,500,000". */
export function formatMoneyFull(usd: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(usd);
}

export function formatCompact(n: number, locale: Locale): string {
  return new Intl.NumberFormat(intlLocale[locale], { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** Season label from its end year: 2027 -> "2026-27". */
export function seasonLabel(endYear: number): string {
  return `${endYear - 1}-${String(endYear).slice(-2)}`;
}

/** Date and time of a game in the arena's local time, e.g. { date: "Sat, Dec 27", time: "7:30 PM PT" }. */
export function formatGameTime(iso: string, locale: Locale, timeZone?: string): { date: string; time: string } {
  const d = new Date(iso);
  const tag = intlLocale[locale];
  return {
    date: new Intl.DateTimeFormat(tag, { weekday: "short", month: "short", day: "numeric", timeZone }).format(d),
    // English: "6:00 PM PT". Chinese: "当地 18:00", since arena time zone names are long in Chinese.
    time:
      locale === "zh"
        ? `当地 ${new Intl.DateTimeFormat(tag, { hour: "numeric", minute: "2-digit", timeZone }).format(d)}`
        : new Intl.DateTimeFormat(tag, {
            hour: "numeric",
            minute: "2-digit",
            timeZoneName: "shortGeneric",
            timeZone,
          }).format(d),
  };
}

/** Formats a `YYYY-MM-DD` calendar date without shifting it across time zones. */
export function formatDay(day: string, locale: Locale, opts: Intl.DateTimeFormatOptions = {}): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(intlLocale[locale], {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...opts,
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Formats a local wall-clock `YYYY-MM-DDTHH:mm[:ss]` without time zone conversion. */
export function formatLocalDateTime(value: string, locale: Locale): { date: string; time: string } {
  const [day, time = "00:00"] = value.split("T");
  const [hh, mm] = time.split(":").map(Number);
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, hh, mm));
  const tag = intlLocale[locale];
  return {
    date: new Intl.DateTimeFormat(tag, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(
      date,
    ),
    time: new Intl.DateTimeFormat(tag, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(date),
  };
}

/** `YYYY-MM-DD` for an instant in a given time zone. */
export function dayInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

const ordinalSuffix: Record<Intl.LDMLPluralRule, string> = {
  one: "st",
  two: "nd",
  few: "rd",
  other: "th",
  zero: "th",
  many: "th",
};

/** "1st", "2nd", "3rd", "11th" in English; the plain number otherwise (Chinese uses 第N). */
export function ordinal(n: number, locale: Locale): string {
  if (locale !== "en") return String(n);
  return `${n}${ordinalSuffix[new Intl.PluralRules("en-US", { type: "ordinal" }).select(n)]}`;
}
