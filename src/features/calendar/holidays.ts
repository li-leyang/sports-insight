/**
 * US federal holidays and Chinese festivals for any year, worked out rather than listed: US holidays follow
 * fixed rules ("fourth Thursday of November"), Qingming the usual solar-term formula, and lunar festivals
 * the Chinese calendar. Intl's Chinese calendar numbers the months correctly (leap months included) but can
 * start a month a day late when the new moon falls near midnight in Beijing (Spring Festival 2027 and 2030),
 * so each month's first day is set from the astronomical new moon instead.
 * Unit tested in tests/unit/holidays.test.ts.
 */
import { dateTimeFormat } from "@/lib/intl";

export type HolidayRegion = "us" | "cn";

export interface Holiday {
  /** Stable per year, e.g. "us-thanksgiving-2026". */
  id: string;
  region: HolidayRegion;
  /** `YYYY-MM-DD`. */
  day: string;
  en: string;
  zh: string;
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** The nth (1-based) weekday of a month, or the last one when n is -1. Weekday 0 is Sunday. */
function nthWeekday(y: number, m: number, weekday: number, n: number): string {
  if (n === -1) {
    const last = new Date(Date.UTC(y, m, 0));
    const back = (last.getUTCDay() - weekday + 7) % 7;
    return iso(y, m, last.getUTCDate() - back);
  }
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return iso(y, m, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
}

function usHolidays(y: number): Holiday[] {
  const list: [string, string, string, string][] = [
    ["new-year", iso(y, 1, 1), "New Year's Day", "元旦（美国）"],
    ["mlk", nthWeekday(y, 1, 1, 3), "Martin Luther King Jr. Day", "马丁·路德·金纪念日"],
    ["presidents", nthWeekday(y, 2, 1, 3), "Presidents' Day", "总统日"],
    ["memorial", nthWeekday(y, 5, 1, -1), "Memorial Day", "阵亡将士纪念日"],
    ["juneteenth", iso(y, 6, 19), "Juneteenth", "六月节"],
    ["independence", iso(y, 7, 4), "Independence Day", "美国独立日"],
    ["labor", nthWeekday(y, 9, 1, 1), "Labor Day", "劳工节（美国）"],
    ["columbus", nthWeekday(y, 10, 1, 2), "Columbus Day", "哥伦布日"],
    ["veterans", iso(y, 11, 11), "Veterans Day", "退伍军人节"],
    ["thanksgiving", nthWeekday(y, 11, 4, 4), "Thanksgiving", "感恩节"],
    ["christmas", iso(y, 12, 25), "Christmas Day", "圣诞节"],
  ];
  return list.map(([id, day, en, zh]) => ({ id: `us-${id}-${y}`, region: "us", day, en, zh }));
}

const lunar = dateTimeFormat("en-u-ca-chinese", { month: "numeric", day: "numeric", timeZone: "UTC" });

/** Chinese calendar month and day of a Gregorian day, e.g. "1/1"; leap months read like "6bis/1". */
function lunarDate(day: string): string {
  const parts = lunar.formatToParts(new Date(`${day}T00:00:00Z`));
  return `${parts.find((p) => p.type === "month")?.value}/${parts.find((p) => p.type === "day")?.value}`;
}

const LUNAR_FESTIVALS: Record<string, [string, string, string]> = {
  "1/1": ["spring-festival", "Spring Festival (Chinese New Year)", "春节"],
  "1/15": ["lantern", "Lantern Festival", "元宵节"],
  "5/5": ["dragon-boat", "Dragon Boat Festival", "端午节"],
  "7/7": ["qixi", "Qixi Festival", "七夕"],
  "8/15": ["mid-autumn", "Mid-Autumn Festival", "中秋节"],
  "9/9": ["double-ninth", "Double Ninth Festival", "重阳节"],
};

/** Qingming falls on April 4 or 5: the 21st-century solar-term formula. */
function qingming(y: number): string {
  const yy = y % 100;
  return iso(y, 4, Math.floor(yy * 0.2422 + 4.81) - Math.floor(yy / 4));
}

const DAY_MS = 86_400_000;
const rad = Math.PI / 180;

/**
 * Julian Ephemeris Day of new moon number `k` (k = 0 is 6 January 2000), from Meeus, Astronomical Algorithms,
 * chapter 49. Accurate to well under a minute for these centuries.
 */
function newMoonJde(k: number): number {
  const T = k / 1236.85;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = (2.5534 + 29.1053567 * k - 0.0000014 * T * T) * rad;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3) * rad;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3) * rad;
  const O = (124.7746 - 1.56375588 * k + 0.0020672 * T * T) * rad;
  const sin = Math.sin;
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.00000015 * T ** 3;
  jde +=
    -0.4072 * sin(Mp) +
    0.17241 * E * sin(M) +
    0.01608 * sin(2 * Mp) +
    0.01039 * sin(2 * F) +
    0.00739 * E * sin(Mp - M) -
    0.00514 * E * sin(Mp + M) +
    0.00208 * E * E * sin(2 * M) -
    0.00111 * sin(Mp - 2 * F) -
    0.00057 * sin(Mp + 2 * F) +
    0.00056 * E * sin(2 * Mp + M) -
    0.00042 * sin(3 * Mp) +
    0.00042 * E * sin(M + 2 * F) +
    0.00038 * E * sin(M - 2 * F) -
    0.00024 * E * sin(2 * Mp - M) -
    0.00017 * sin(O) -
    0.00007 * sin(Mp + 2 * M) +
    0.00004 * sin(2 * Mp - 2 * F) +
    0.00004 * sin(3 * M) +
    0.00003 * sin(Mp + M - 2 * F) +
    0.00003 * sin(2 * Mp + 2 * F) -
    0.00003 * sin(Mp + M + 2 * F) +
    0.00003 * sin(Mp - M + 2 * F) -
    0.00002 * sin(Mp - M - 2 * F) -
    0.00002 * sin(3 * Mp + M) +
    0.00002 * sin(4 * Mp);
  const planetary: [number, number, number][] = [
    [0.000325, 299.77, 0.107408],
    [0.000165, 251.88, 0.016321],
    [0.000164, 251.83, 26.651886],
    [0.000126, 349.42, 36.412478],
    [0.00011, 84.66, 18.206239],
    [0.000062, 141.74, 53.303771],
    [0.00006, 207.14, 2.453732],
    [0.000056, 154.84, 7.30686],
    [0.000047, 34.52, 27.261239],
    [0.000042, 207.19, 0.121824],
    [0.00004, 291.34, 1.844379],
    [0.000037, 161.72, 24.198154],
    [0.000035, 239.56, 25.513099],
    [0.000023, 331.55, 3.592518],
  ];
  for (const [c, a0, a1] of planetary) jde += c * sin((a0 + a1 * k) * rad);
  return jde;
}

/** Beijing calendar day of the new moon nearest to a day. */
function newMoonDayNear(day: string): string {
  const jd = Date.parse(`${day}T00:00:00Z`) / DAY_MS + 2440587.5;
  const k0 = Math.round((jd - 2451550.09766) / 29.530588861);
  const k = [k0 - 1, k0, k0 + 1].reduce((best, c) =>
    Math.abs(newMoonJde(c) - jd) < Math.abs(newMoonJde(best) - jd) ? c : best,
  );
  // Terrestrial Time runs about 70 s ahead of UT this century; China keeps UTC+8.
  const beijingMs = (newMoonJde(k) - 2440587.5) * DAY_MS - 70_000 + 8 * 3_600_000;
  return new Date(beijingMs).toISOString().slice(0, 10);
}

const addDay = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

function cnHolidays(y: number): Holiday[] {
  const out: Holiday[] = [
    { id: `cn-new-year-${y}`, region: "cn", day: iso(y, 1, 1), en: "New Year's Day (China)", zh: "元旦" },
    { id: `cn-qingming-${y}`, region: "cn", day: qingming(y), en: "Qingming Festival", zh: "清明节" },
    { id: `cn-labor-${y}`, region: "cn", day: iso(y, 5, 1), en: "Labour Day (China)", zh: "劳动节" },
    { id: `cn-national-${y}`, region: "cn", day: iso(y, 10, 1), en: "National Day (China)", zh: "国庆节" },
  ];
  // Find where Intl starts each lunar month this year, correct it to the true new moon, then count days.
  for (let day = iso(y - 1, 12, 15); day <= iso(y, 12, 31); day = addDay(day, 1)) {
    const [month, date] = lunarDate(day).split("/");
    if (date !== "1") continue;
    const start = newMoonDayNear(day);
    for (const [key, [id, en, zh]] of Object.entries(LUNAR_FESTIVALS)) {
      const [m, d] = key.split("/");
      if (m !== month) continue;
      const festival = addDay(start, Number(d) - 1);
      if (festival.startsWith(`${y}-`)) out.push({ id: `cn-${id}-${y}`, region: "cn", day: festival, en, zh });
      // New Year's Eve is the last day of the old year, the day before the Spring Festival.
      if (id === "spring-festival" && festival.startsWith(`${y}-`))
        out.push({
          id: `cn-new-year-eve-${y}`,
          region: "cn",
          day: addDay(festival, -1),
          en: "Chinese New Year's Eve",
          zh: "除夕",
        });
    }
  }
  return out;
}

/** Holidays of the chosen regions between two days, inclusive, in date order. */
export function holidaysBetween(from: string, to: string, regions: HolidayRegion[]): Holiday[] {
  const years: number[] = [];
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) years.push(y);
  return years
    .flatMap((y) => [
      ...(regions.includes("us") ? usHolidays(y) : []),
      ...(regions.includes("cn") ? cnHolidays(y) : []),
    ])
    .filter((h) => h.day >= from && h.day <= to)
    .sort((a, b) => a.day.localeCompare(b.day));
}
