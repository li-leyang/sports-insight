import "server-only";

import { seasonEndYear } from "@/features/calendar/model";
import { cacheLife, cacheTag } from "next/cache";
import { playerGames, seasonGames, seasonStints, syncSeason } from "@/features/boxscores/store";
import type { BoxScore } from "@/lib/nba/types";
import {
  gamesByPlayer,
  gamesByTeam,
  inWindow,
  playerStats,
  type SeasonPart,
  type PlayerStats,
  type StatWindow,
  teamStats,
  type TeamStats,
  withoutGarbage,
} from "./model";
import { defensePrior, rapm } from "./rapm";

export { isSeasonPart, type SeasonPart } from "./model";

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

/** What a part of the season reads: one season, and its regular season, playoffs or both. */
interface Part {
  season: number;
  types: (2 | 3)[];
  current: boolean;
  source: StatsSource;
  /** Changes whenever the box scores behind the part do; part of the cache key of numbers computed from them. */
  stamp: string;
}

/**
 * Brings the box scores behind a part of the season up to date, and says which they are: this season's,
 * or for playoffs before they start, last season's playoffs. "all" is this season's regular season and
 * playoffs together. `today` is `YYYY-MM-DD`. `redo` runs again once newly fetched games are saved (see
 * `syncSeason`).
 */
async function syncPart(
  part: SeasonPart,
  today: string,
  redo?: { name: string; run: () => Promise<unknown> },
): Promise<Part> {
  const season = seasonEndYear(today);
  const sync = async (year: number, types: (2 | 3)[]): Promise<Part> => {
    const current = year === season;
    const states = await Promise.all(types.map((type) => syncSeason(year, type, current, redo)));
    return {
      season: year,
      types,
      current,
      source: {
        season: year,
        part,
        games: states.reduce((n, s) => n + s.saved, 0),
        finished: states.reduce((n, s) => n + s.finished, 0),
        // The older check, so "updated" never overstates how fresh the numbers are.
        checkedAt: states.map((s) => s.checkedAt).sort()[0],
      },
      stamp: states.map((s) => s.stamp).join("|"),
    };
  };
  if (part === "all") return sync(season, [2, 3]);
  const current = await sync(season, [part === "regular" ? 2 : 3]);
  return part === "playoffs" && current.source.finished === 0 ? sync(season - 1, [3]) : current;
}

/** A part's box scores, newest first. */
async function partGames(season: number, types: (2 | 3)[]): Promise<BoxScore[]> {
  const games = await Promise.all(types.map((type) => seasonGames(season, type)));
  return games.flat().sort((a, b) => b.date.localeCompare(a.date));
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

/**
 * Every player's and team's numbers in a window, and the same a week earlier for rank changes, kept in
 * the shared cache: computing them reads a season of box scores, and serverless instances don't share
 * memory. `stamp` is in the key, so newly saved games show on the next request.
 */
async function computeLeague(season: number, types: (2 | 3)[], window: StatWindow, today: string, stamp: string) {
  "use cache: remote";
  if (season === seasonEndYear(today)) cacheLife("minutes");
  else cacheLife("weeks");
  cacheTag(...types.map((type) => `box-scores:${season}:${type}`), `league:${stamp}`);
  const games = await partGames(season, types);
  const before = asOf(games, weekBefore(today));
  return {
    players: playerRows(games, window),
    teams: teamRows(games, window),
    // Only meaningful while the season is on: a week ago there were games to compare with.
    playersWeekAgo: before.length ? playerRows(before, window) : undefined,
    teamsWeekAgo: before.length ? teamRows(before, window) : undefined,
  };
}

type LeagueStats = Awaited<ReturnType<typeof computeLeague>> & { source: StatsSource };
type ProfileStats = { source: StatsSource; players: Awaited<ReturnType<typeof computeProfiles>> };

/** Every player's and team's numbers in a window, plus the same a week earlier for rank changes. */
export async function leagueStats(part: SeasonPart, window: StatWindow, today: string): Promise<LeagueStats> {
  const { season, types, source, stamp } = await syncPart(part, today, {
    name: `league:${part}:${window}:${today}`,
    run: () => leagueStats(part, window, today),
  });
  return { source, ...(await computeLeague(season, types, window, today, stamp)) };
}

/**
 * Every player's regular-season numbers for the player profile: outside garbage time, with their RAPM. In
 * the shared cache like the league's numbers, keyed by the box scores' stamp.
 */
async function computeProfiles(season: number, stamp: string) {
  "use cache: remote";
  cacheLife("minutes");
  cacheTag(`box-scores:${season}:2`, `profiles:${stamp}`);
  const [games, stints] = await Promise.all([partGames(season, [2]), seasonStints(season, 2)]);
  const rows = playerRows(games.map(withoutGarbage), "season");
  const byId = new Map(rows.map((r) => [r.id, r.stats]));
  const ratings = rapm(stints, undefined, (id) => {
    const stats = byId.get(id);
    return stats ? defensePrior(stats) : 0;
  });
  return rows.map((row) => ({
    ...row,
    stats: { ...row.stats, defenseRapm: ratings.get(row.id)?.defense },
  }));
}

/** Every player's numbers this regular season for the player profile (see computeProfiles). */
export async function profileStats(today: string): Promise<ProfileStats> {
  const { season, source, stamp } = await syncPart("regular", today, {
    name: `profiles:${today}`,
    run: () => profileStats(today),
  });
  return { source, players: await computeProfiles(season, stamp) };
}

/** One player's numbers in a window and part of the season (no `stats` if they haven't played in it). */
export async function playerWindowStats(playerId: string, part: SeasonPart, window: StatWindow, today: string) {
  const { season, types, source } = await syncPart(part, today);
  // Only the games they played in, through the box scores' GIN index.
  const games = (await Promise.all(types.map((type) => playerGames(playerId, season, type))))
    .flat()
    .sort((a, b) => b.date.localeCompare(a.date));
  const rows = gamesByPlayer(games).get(playerId) ?? [];
  return { stats: playerStats(inWindow(rows, window)), source };
}
