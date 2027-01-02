import type { Locale } from "@/i18n/config";
import { dateTimeFormat } from "@/lib/intl";

/** The names Chinese readers know US and Chinese zones by ("美东时间", "北京时间"), where Intl's are a city's. */
const ZH_NAMES: Record<string, string> = {
  "Asia/Shanghai": "北京时间",
  "Asia/Chongqing": "北京时间",
  "Asia/Harbin": "北京时间",
  "Asia/Urumqi": "北京时间",
  "Asia/Hong_Kong": "香港时间",
  "Asia/Macau": "澳门时间",
  "Asia/Taipei": "台北时间",
  "America/New_York": "美东时间",
  "America/Detroit": "美东时间",
  "America/Indiana/Indianapolis": "美东时间",
  "America/Toronto": "美东时间",
  "America/Chicago": "美中时间",
  "America/Denver": "美山地时间",
  "America/Phoenix": "美山地时间",
  "America/Boise": "美山地时间",
  "America/Los_Angeles": "美西时间",
  "America/Vancouver": "美西时间",
  "Pacific/Honolulu": "夏威夷时间",
  "America/Anchorage": "阿拉斯加时间",
};

const part = (at: Date, timeZone: string, locale: string, timeZoneName: Intl.DateTimeFormatOptions["timeZoneName"]) =>
  dateTimeFormat(locale, { timeZone, timeZoneName })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value ?? "";

/** The offset from UTC at a moment: "UTC+8", "UTC-7", "UTC+5:30", "UTC". */
export function utcOffset(at: Date, timeZone: string): string {
  const gmt = part(at, timeZone, "en-US", "shortOffset"); // "GMT+8", "GMT-7", "GMT+5:30", "GMT"
  return gmt === "GMT" || gmt === "GMT+0" ? "UTC" : gmt.replace(/^GMT/, "UTC");
}

/**
 * A short name for the time zone a reader sees a time in, at that moment (so daylight saving time counts):
 * "PST" or "PDT", "EST", "GMT" in English, else its offset ("UTC+8"); in Chinese the names the press uses
 * ("北京时间", "美东时间"), else Intl's ("日本时间"), else the offset.
 */
export function timeZoneName(at: Date, timeZone: string, locale: Locale): string {
  if (locale === "zh") {
    if (ZH_NAMES[timeZone]) return ZH_NAMES[timeZone];
    const generic = part(at, timeZone, "zh-CN", "shortGeneric");
    // Intl falls back to the offset ("GMT+8"), or names long regions in full; both read better as an offset.
    return /^GMT/.test(generic) || generic.length > 6 ? utcOffset(at, timeZone) : generic;
  }
  const short = part(at, timeZone, "en-US", "short");
  return /^[A-Z]{2,5}$/.test(short) ? short : utcOffset(at, timeZone);
}
