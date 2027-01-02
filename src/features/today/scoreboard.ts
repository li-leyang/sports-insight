import "server-only";

import { gamesOnDay, liveParts, scoreboardDays } from "@/features/games/status";
import { dayIn } from "@/features/calendar/model";
import { intlLocale, type Locale } from "@/i18n/config";
import { cityName, teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { timeZoneName, utcOffset } from "@/lib/time-zone-name";
import { getLiveScoreboardFetched } from "@/lib/espn/client";
import { type Fetched, oldest } from "@/lib/freshness";
import type { Game, GameState } from "@/lib/nba/types";
import { dateTimeFormat } from "@/lib/intl";

/** One game on the Today page's scoreboard, ready to show: names, times and status in the reader's words. */
export interface ScoreRow {
  id: string;
  state: GameState;
  /** ISO tip-off, so the page knows when to start checking for a score. */
  start: string;
  /** Tip-off in the reader's time zone before, the quarter during (or "中场休息"), "已结束" after. */
  status: string;
  /** While the game clock runs: its time left in the quarter ("10:49", "24.3"). */
  clock?: string;
  /** Before tip-off, the reader's time zone the time is in, short ("PST", "北京时间") and as an offset ("UTC+8"). */
  zone?: { name: string; offset: string };
  /** Away first, then home. */
  sides: {
    role: "away" | "home";
    id: string;
    name: string;
    logo?: string;
    href: string;
    score?: number;
    winner?: boolean;
  }[];
  /** For a game away from both arenas: where. */
  neutralCity?: string;
}

/** The games that tip off on the reader's day, in their time zone. */
export async function leagueToday(timeZone: string, now = new Date()): Promise<Game[]> {
  return (await leagueTodayFetched(timeZone, now)).data;
}

/** The same, with when ESPN's scoreboards were read: the older of the two days' reads. */
export async function leagueTodayFetched(timeZone: string, now = new Date()): Promise<Fetched<Game[]>> {
  const day = dayIn(now.toISOString(), timeZone);
  const boards = await Promise.all(scoreboardDays(day, timeZone).map((d) => getLiveScoreboardFetched(d)));
  return {
    data: gamesOnDay(
      boards.flatMap((b) => b.data),
      day,
      timeZone,
    ),
    fetchedAt: oldest(...boards.map((b) => b.fetchedAt)) ?? now.toISOString(),
  };
}

/** Tip-off times are in the reader's own time zone (the device's, see TimeZoneSync), named under each time. */
export function scoreRows(games: Game[], timeZone: string, locale: Locale, t: Translate): ScoreRow[] {
  const time = dateTimeFormat(intlLocale[locale], { hour: "numeric", minute: "2-digit", timeZone });
  const live = (g: Game): Pick<ScoreRow, "status" | "clock" | "zone"> => {
    if (g.state === "pre") {
      const at = new Date(g.date);
      return {
        status: time.format(at),
        zone: { name: timeZoneName(at, timeZone, locale), offset: utcOffset(at, timeZone) },
      };
    }
    if (g.state === "post") return { status: t("today.final") };
    const { period, clock } = liveParts(g, locale);
    return clock ? { status: period, clock } : { status: period };
  };
  return games.map((g) => ({
    id: g.id,
    state: g.state,
    start: g.date,
    ...live(g),
    sides: (["away", "home"] as const).map((role) => {
      const s = g[role];
      return {
        role,
        id: s.team.id,
        name: teamName(s.team, locale, true),
        logo: s.team.logo,
        href: localePath(locale, `/teams/${s.team.id}`),
        score: g.state === "pre" ? undefined : s.score,
        winner: g.state === "post" ? s.winner : undefined,
      };
    }),
    neutralCity: g.neutralSite && g.venue?.city ? cityName(g.venue.city, locale) : undefined,
  }));
}
