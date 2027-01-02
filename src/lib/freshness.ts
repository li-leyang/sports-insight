import { intlLocale, type Locale } from "@/i18n/config";
import { dateTimeFormat } from "@/lib/intl";

/**
 * How fresh the numbers on a card are: when they were fetched from their source of truth, how often they are
 * meant to be refreshed, and whether they are older than that. Pure (no server or React), shared by the server
 * code that stamps data and the stamp that shows it (src/components/ui/freshness-stamp.tsx); unit tested in
 * tests/unit/freshness.test.ts.
 */

/** Data with the time it was fetched from its source (ISO). Cached functions return it, so a hit keeps the time. */
export interface Fetched<T> {
  data: T;
  fetchedAt: string;
}

/** Wraps data fetched just now. Call it inside the cached function, where the fetch happens. */
export function fetchedNow<T>(data: T): Fetched<T> {
  return { data, fetchedAt: new Date().toISOString() };
}

/**
 * How often a kind of data is refreshed, which says when it is late:
 * - `live`: scores of games on now, checked every few seconds;
 * - `minutes`: scoreboards, transactions and box scores, cached for minutes;
 * - `hours`: rosters, standings, player pages, cached for an hour;
 * - `daily` and `weekly`: snapshots a scheduled job refreshes (.github/workflows/datasets.yml);
 * - `manual`: snapshots someone refreshes by hand (no source the app may read on its own);
 * - `final`: what can no longer change (a finished game's box score, a past season).
 */
export type Cadence = "live" | "minutes" | "hours" | "daily" | "weekly" | "manual" | "final";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Older than this, the stamp turns amber: one missed refresh plus some slack (caches serve a stale entry while
 * they refresh, and scheduled jobs can start late). `final` data is never late.
 */
export const LATE_AFTER: Record<Cadence, number | undefined> = {
  live: 5 * MINUTE,
  minutes: 30 * MINUTE,
  hours: 4 * HOUR,
  daily: 30 * HOUR,
  weekly: 9 * DAY,
  manual: 14 * DAY,
  final: undefined,
};

/** Whether data fetched at `at` is older than its cadence allows at `now`. An unreadable time counts as late. */
export function isLate(at: string, now: number, cadence: Cadence): boolean {
  const time = Date.parse(at);
  if (Number.isNaN(time)) return true;
  const limit = LATE_AFTER[cadence];
  return limit !== undefined && now - time > limit;
}

/** The oldest of some fetch times, so a card built from several sources never overstates its freshness. */
export function oldest(...times: (string | undefined)[]): string | undefined {
  let found: { at: string; time: number } | undefined;
  for (const at of times) {
    const time = at ? Date.parse(at) : NaN;
    if (!Number.isNaN(time) && (!found || time < found.time)) found = { at: at!, time };
  }
  return found?.at;
}

/**
 * How long ago, short: "3 min ago", "2 hr ago", "yesterday", "3 days ago" / "3分钟前", "2小时前", "昨天";
 * undefined in the first 45 seconds ("just now"). From a week on, the date instead: "Dec 20" (with the year
 * when it is not this year's), as "3 weeks ago" says less.
 */
export function agoText(at: string, now: number, locale: Locale, timeZone?: string): string | undefined {
  return agoIn(at, now, intlLocale[locale], timeZone);
}

/**
 * `agoText` for an Intl locale tag ("en-US", "zh-CN"). Self-contained: it names nothing from outside its own
 * body but built-ins, so the stamp can write its source into the page as an inline script that runs before
 * the first paint (src/components/ui/freshness-stamp.tsx); tests/unit/freshness.test.ts runs it that way.
 */
export function agoIn(at: string, now: number, tag: string, timeZone?: string): string | undefined {
  /* eslint-disable no-restricted-syntax -- self-contained: its own formatters (src/lib/intl.ts is outside it) */
  const DAY_MS = 86_400_000;
  const time = Date.parse(at);
  const seconds = Math.round((now - time) / 1000);
  if (seconds < 45) return undefined;
  const format = new Intl.RelativeTimeFormat(tag, { numeric: "auto", style: "short" });
  // English short units end in a period ("3 min. ago"); the stamp reads better without.
  const tidy = (s: string) => (tag.startsWith("en") ? s.replace(/\b(sec|min|hr|wk|mo|yr)\./g, "$1") : s);
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return tidy(format.format(-minutes, "minute"));
  const hours = Math.round(minutes / 60);
  if (hours < 24) return tidy(format.format(-hours, "hour"));
  // Days by the calendar in `timeZone` (yesterday at 11 PM is 1 day ago at 1 AM).
  const calendarDay = (ms: number) => {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
      .format(ms)
      .split("-")
      .map(Number);
    return Date.UTC(parts[0], parts[1] - 1, parts[2]) / DAY_MS;
  };
  const days = Math.round(calendarDay(now) - calendarDay(time));
  if (days < 7) return tidy(format.format(-Math.max(1, days), "day"));
  const year = (ms: number) => new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric" }).format(ms);
  const withYear = year(time) !== year(now);
  return new Intl.DateTimeFormat(tag, {
    month: "short",
    day: "numeric",
    year: withYear ? "numeric" : undefined,
    timeZone,
  }).format(new Date(at));
  /* eslint-enable no-restricted-syntax */
}

/** "Dec 20" / "12月20日", or with the year: "Dec 20, 2025" / "2025年12月20日". */
export function dayText(at: string, locale: Locale, { timeZone, withYear = false }: DayOptions = {}): string {
  return dateTimeFormat(intlLocale[locale], {
    month: "short",
    day: "numeric",
    ...(withYear && { year: "numeric" }),
    timeZone,
  }).format(new Date(at));
}

interface DayOptions {
  timeZone?: string;
  withYear?: boolean;
}

/** The exact time with its zone, for the tooltip: "Dec 29, 2026, 3:04 PM PST" / "2026年12月29日 GMT-8 15:04". */
export function exactText(at: string, locale: Locale, timeZone?: string): string {
  return dateTimeFormat(intlLocale[locale], {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
    timeZone,
  }).format(new Date(at));
}

/** Reads the day out of a generated file's note, "... on 2026-12-29. Do not edit by hand.": `YYYY-MM-DD`. */
export function dayInNote(note: string | undefined): string | undefined {
  return (note && /\bon (\d{4}-\d{2}-\d{2})\b/.exec(note)?.[1]) || undefined;
}
