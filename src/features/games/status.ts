/**
 * How a game stands, in words: the quarter and clock while it's on, and which games fall on the reader's own
 * day. Pure, unit tested in tests/unit/game-status.test.ts.
 */
import type { Locale } from "@/i18n/config";
import type { Game } from "@/lib/nba/types";
import { dateTimeFormat } from "@/lib/intl";

/**
 * A live game's quarter and clock: "第3节 5:21" or "Q3 5:21", "中场休息" or "Halftime" and "第1节结束" or
 * "End of Q1" between quarters, "加时 2:10" or "OT 2:10" (then "第2个加时" / "2OT"). Falls back to ESPN's
 * own words when it gives no period.
 */
export function liveStatus(game: Pick<Game, "period" | "clock" | "statusDetail">, locale: Locale): string {
  const { period, clock } = liveParts(game, locale);
  return clock ? `${period} ${clock}` : period;
}

/**
 * `liveStatus` in its two parts, for a scoreboard that sets the clock under the quarter: `period` is the
 * quarter ("第3节", "Q3") or, between quarters, the whole status; `clock` is set only while the clock runs.
 */
export function liveParts(
  game: Pick<Game, "period" | "clock" | "statusDetail">,
  locale: Locale,
): { period: string; clock?: string } {
  const { period, clock, statusDetail } = game;
  if (/halftime/i.test(statusDetail)) return { period: locale === "zh" ? "中场休息" : "Halftime" };
  if (!period) return { period: statusDetail };
  const overtime = period - 4;
  const name =
    overtime <= 0
      ? locale === "zh"
        ? `第${period}节`
        : `Q${period}`
      : locale === "zh"
        ? overtime === 1
          ? "加时"
          : `第${overtime}个加时`
        : overtime === 1
          ? "OT"
          : `${overtime}OT`;
  const between = !clock || /^0(:00|\.0)?$/.test(clock) || /^end of/i.test(statusDetail);
  if (between) return { period: locale === "zh" ? `${name}结束` : `End of ${name}` };
  return { period: name, clock };
}

/** The `YYYY-MM-DD` a moment falls on in a time zone. */
const dayIn = (iso: string, timeZone: string) =>
  dateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(new Date(iso));

/**
 * The US Eastern days (ESPN's scoreboard days, `YYYYMMDD`) that games on the reader's day can fall on: a
 * day in Beijing is the end of one US day and the start of the next.
 */
export function scoreboardDays(day: string, timeZone: string): string[] {
  // Midnight to midnight in the reader's zone: noon UTC of the day, give or take 14 hours, covers every zone.
  const noon = Date.parse(`${day}T12:00:00Z`);
  const days = new Set<string>();
  for (let h = -14; h <= 38; h++) {
    const at = new Date(noon + h * 3_600_000).toISOString();
    if (dayIn(at, timeZone) === day) days.add(dayIn(at, "America/New_York").replaceAll("-", ""));
  }
  return [...days].sort();
}

/** The games that tip off on the reader's day, in order, each once. */
export function gamesOnDay(games: Game[], day: string, timeZone: string): Game[] {
  const unique = new Map(games.map((g) => [g.id, g]));
  return [...unique.values()]
    .filter((g) => dayIn(g.date, timeZone) === day)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
