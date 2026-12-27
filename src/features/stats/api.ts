import "server-only";

import { seasonEndYear } from "@/features/calendar/model";
import { seasonBoxScores } from "@/features/boxscores/store";
import type { BoxScore } from "@/lib/nba/types";
import {
  gamesByPlayer,
  gamesByTeam,
  inWindow,
  playerStats,
  type PlayerStats,
  type StatWindow,
  teamStats,
  type TeamStats,
} from "./model";

export type SeasonPart = "regular" | "playoffs";
export const isSeasonPart = (value: unknown): value is SeasonPart => value === "regular" || value === "playoffs";

/** How the numbers were chosen: which season they come from and how complete the store is. */
export interface StatsSource {
  /** Season end year. */
  season: number;
  part: SeasonPart;
  /** Box scores in hand and finished games in all; fewer in hand while the store is still filling. */
  games: number;
  finished: number;
  /** When the box scores were last checked for new games (ISO). */
  checkedAt: string;
}

/**
 * The box scores behind a part of the season: this season's, or for playoffs before they start, last
 * season's playoffs. `today` is `YYYY-MM-DD`.
 */
async function source(part: SeasonPart, today: string): Promise<{ games: BoxScore[]; source: StatsSource }> {
  const season = seasonEndYear(today);
  const load = async (year: number) => {
    const box = await seasonBoxScores(year, part === "regular" ? 2 : 3, year === season);
    return {
      games: box.games,
      source: { season: year, part, games: box.games.length, finished: box.finished, checkedAt: box.checkedAt },
    };
  };
  const current = await load(season);
  return part === "playoffs" && current.source.finished === 0 ? load(season - 1) : current;
}

export interface PlayerRow {
  id: string;
  name: string;
  /** The team of the player's latest game in the window. */
  teamId: string;
  stats: PlayerStats;
}

export interface TeamRow {
  id: string;
  stats: TeamStats;
}

/** Games played up to a day (inclusive), newest first: the league as it stood then. */
const asOf = (games: BoxScore[], day: string) => games.filter((g) => g.date.slice(0, 10) <= day);

function playerRows(games: BoxScore[], window: StatWindow): PlayerRow[] {
  return [...gamesByPlayer(games)].flatMap(([id, rows]) => {
    const shown = inWindow(rows, window);
    const stats = playerStats(shown);
    return stats ? [{ id, name: shown[0].player.name, teamId: shown[0].team.id, stats }] : [];
  });
}

function teamRows(games: BoxScore[], window: StatWindow): TeamRow[] {
  return [...gamesByTeam(games)].flatMap(([id, rows]) => {
    const stats = teamStats(inWindow(rows, window));
    return stats ? [{ id, stats }] : [];
  });
}

const weekBefore = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 7);
  return d.toISOString().slice(0, 10);
};

/** Every player's and team's numbers in a window, plus the same a week earlier for rank changes. */
export async function leagueStats(part: SeasonPart, window: StatWindow, today: string) {
  const { games, source: from } = await source(part, today);
  const before = asOf(games, weekBefore(today));
  return {
    source: from,
    players: playerRows(games, window),
    teams: teamRows(games, window),
    // Only meaningful while the season is on: a week ago there were games to compare with.
    playersWeekAgo: before.length ? playerRows(before, window) : undefined,
    teamsWeekAgo: before.length ? teamRows(before, window) : undefined,
  };
}

/** One player's numbers in a window and part of the season (no `stats` if they haven't played in it). */
export async function playerWindowStats(playerId: string, part: SeasonPart, window: StatWindow, today: string) {
  const { games, source: from } = await source(part, today);
  const rows = gamesByPlayer(games).get(playerId) ?? [];
  return { stats: playerStats(inWindow(rows, window)), source: from };
}
