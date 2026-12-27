import { intlLocale, type Locale } from "@/i18n/config";

/** "$49.5M" in English; "4950万美元", or "1.78亿美元" from 100 million up, in Chinese. */
export function formatMoney(usd: number, locale: Locale): string {
  if (locale === "zh") {
    if (Math.abs(usd) >= 100_000_000) {
      const yi = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 }).format(usd / 100_000_000);
      return `${yi}亿美元`;
    }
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

/** ESPN's height, e.g. "6' 2\"", as is in English and in meters in Chinese ("1.88 m"). */
export function formatHeight(display: string, locale: Locale): string {
  const m = /^(\d+)'\s*(\d+)?"?$/.exec(display.trim());
  if (locale === "en" || !m) return display;
  const inches = Number(m[1]) * 12 + Number(m[2] ?? 0);
  return `${(inches * 0.0254).toFixed(2)} m`;
}

/** ESPN's weight, e.g. "185 lbs", as is in English and in kilograms in Chinese ("84 kg"). */
export function formatWeight(display: string, locale: Locale): string {
  const m = /^(\d+(?:\.\d+)?)\s*lbs?$/.exec(display.trim());
  if (locale === "en" || !m) return display;
  return `${Math.round(Number(m[1]) * 0.45359237)} kg`;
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

/**
 * Tip-off in Beijing time, for readers in China: "北京时间 12月28日周一 10:30" or "Beijing Mon, Dec 28, 10:30 AM".
 * `short` is for tight spaces: "北京 12/28 10:30" or "BJ 12/28 10:30 AM".
 */
export function formatBeijingTime(iso: string, locale: Locale, short = false): string {
  const d = new Date(iso);
  const timeZone = "Asia/Shanghai";
  if (locale === "zh") {
    const date = new Intl.DateTimeFormat("zh-CN", {
      month: short ? "numeric" : "long",
      day: "numeric",
      weekday: short ? undefined : "short",
      timeZone,
    }).format(d);
    const time = new Intl.DateTimeFormat("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone,
    }).format(d);
    return `${short ? "北京" : "北京时间"} ${date} ${time}`;
  }
  const date = new Intl.DateTimeFormat("en-US", {
    weekday: short ? undefined : "short",
    month: short ? "numeric" : "short",
    day: "numeric",
    timeZone,
  }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone }).format(d);
  return short ? `BJ ${date} ${time}` : `Beijing ${date}, ${time}`;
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
