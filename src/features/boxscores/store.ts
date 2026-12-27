import "server-only";

import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { after } from "next/server";
import { getBoxScore, getFinishedGames, getTeams } from "@/lib/espn/client";
import type { BoxScore } from "@/lib/nba/types";
import type { Database } from "@/lib/supabase/database.types";
import { getSupabaseEnv } from "@/lib/supabase/env";

/** Missing games fetched from ESPN while a page waits, and after it is sent. */
const FILL_NOW = 24;
const FILL_LATER = 300;
const CONCURRENCY = 12;
/** Games per save: a few hundred at once outlast the database's statement timeout. */
const SAVE_CHUNK = 25;
/**
 * The shape of the saved box scores. Bump it when the mapper adds something (2: paint, fast break and
 * off-turnover points); older rows are still used, and refetched from ESPN in the background.
 */
const VERSION = 2;

export interface SeasonBoxScores {
  /** Newest first. */
  games: BoxScore[];
  /** Finished games in the season so far; more than `games.length` while the store is still filling. */
  finished: number;
  /** When ESPN was last checked for newly finished games (ISO). */
  checkedAt: string;
}

/** Box scores are public NBA data: read with the publishable key, no user session needed. */
function database() {
  const env = getSupabaseEnv();
  return env ? createClient<Database>(env.url, env.key, { auth: { persistSession: false } }) : undefined;
}

/** A saved box score, and whether it was saved in an older shape. */
interface Stored {
  game: BoxScore;
  stale: boolean;
}

async function stored(season: number, seasonType: 2 | 3): Promise<Stored[]> {
  const db = database();
  if (!db) return [];
  const games: Stored[] = [];
  // Supabase returns at most 1,000 rows per request.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("box_scores")
      .select("game_id, played_at, season, season_type, data")
      .eq("season", season)
      .eq("season_type", seasonType)
      .order("played_at", { ascending: false })
      .range(from, from + 999);
    if (error) {
      console.error("Reading box scores failed", error);
      return games;
    }
    for (const row of data) {
      games.push({
        game: {
          gameId: row.game_id,
          date: row.played_at,
          season: row.season,
          seasonType: row.season_type as 2 | 3,
          teams: row.data.teams,
        },
        stale: (row.data.version ?? 1) < VERSION,
      });
    }
    if (data.length < 1000) return games;
  }
}

/** Saves box scores through add_box_scores, when this server has a box-score token. */
async function save(games: BoxScore[]): Promise<void> {
  const db = database();
  const token = process.env.BOX_SCORE_TOKEN;
  if (!db || !token || !games.length) return;
  for (let i = 0; i < games.length; i += SAVE_CHUNK) {
    const { error } = await db.rpc("add_box_scores", {
      token,
      games: games.slice(i, i + SAVE_CHUNK).map((g) => ({
        game_id: g.gameId,
        played_at: g.date,
        season: g.season,
        season_type: g.seasonType,
        data: { version: VERSION, teams: g.teams },
      })),
    });
    if (error) console.error("Saving box scores failed", error);
  }
}

async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

/**
 * What the database has for a season, the finished games it doesn't have yet (newest first), and the
 * games it has in an older shape.
 */
async function storedSeason(season: number, seasonType: 2 | 3, current: boolean) {
  "use cache";
  if (current) cacheLife("minutes");
  else cacheLife("weeks");
  cacheTag(`box-scores:${season}:${seasonType}`);
  const teams = await getTeams();
  const schedules = await Promise.all(teams.map((t) => getFinishedGames(t.id, season, seasonType, current)));
  const finished = new Map(schedules.flat().map((g) => [g.id, g.date]));
  const saved = await stored(season, seasonType);
  const known = new Set(saved.map((g) => g.game.gameId));
  const missing = [...finished]
    .filter(([id]) => !known.has(id))
    .sort((a, b) => b[1].localeCompare(a[1]))
    .map(([id]) => id);
  const stale = saved.filter((g) => g.stale).map((g) => g.game.gameId);
  return {
    have: saved.map((g) => g.game),
    missing,
    stale,
    finished: finished.size,
    checkedAt: new Date().toISOString(),
  };
}

/** Fetches box scores from ESPN (each is cached once finished) and saves them. */
async function fill(ids: string[], season: number, seasonType: 2 | 3): Promise<BoxScore[]> {
  const fetched = (
    await inBatches(ids, CONCURRENCY, (id) =>
      getBoxScore(id).catch((error: unknown) => {
        console.error(error);
        return undefined;
      }),
    )
  ).filter((g): g is BoxScore => g !== undefined && g.season === season && g.seasonType === seasonType);
  await save(fetched);
  return fetched;
}

/**
 * Every finished game's box score in a season (end year) and season type (2 regular season, 3 playoffs),
 * newest first. Read from the database; the newest missing games are fetched from ESPN right away and
 * the rest after the response is sent, so a page never waits long. Both are saved for next time.
 */
export async function seasonBoxScores(season: number, seasonType: 2 | 3, current: boolean): Promise<SeasonBoxScores> {
  const { have, missing, stale, finished, checkedAt } = await storedSeason(season, seasonType, current);
  const now = await fill(missing.slice(0, FILL_NOW), season, seasonType);
  // Older copies are good enough to show, so refreshing them never holds up a page.
  const later = [...missing.slice(FILL_NOW), ...stale].slice(0, FILL_LATER);
  if (later.length) after(() => fill(later, season, seasonType));
  // Fresh box scores replace older copies of the same games.
  const byId = new Map(have.map((g) => [g.gameId, g]));
  for (const g of now) byId.set(g.gameId, g);
  const games = [...byId.values()].sort((a, b) => b.date.localeCompare(a.date));
  return { games, finished, checkedAt };
}
