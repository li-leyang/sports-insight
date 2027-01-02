import "server-only";

import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { after } from "next/server";
import { getBoxScore, getFinishedGames, getTeams } from "@/lib/espn/client";
import type { BoxScore, Stint } from "@/lib/nba/types";
import type { Database, Tables } from "@/lib/supabase/database.types";
import { getSupabaseEnv } from "@/lib/supabase/env";

/** Missing (and older-shape) games fetched from ESPN after a page is sent, per request. */
const FILL_LATER = 300;
const CONCURRENCY = 12;
/** Games per save: a few hundred at once outlast the database's statement timeout. */
const SAVE_CHUNK = 25;
/**
 * The shape of the saved box scores. Bump it when the mapper adds something (2: paint, fast break and
 * off-turnover points; 3: garbage time, time on the floor and stints, from the play-by-play); older rows
 * are still used, and refetched from ESPN in the background.
 */
const VERSION = 3;

/** Box scores are public NBA data: read with the publishable key, no user session needed. */
function database() {
  const env = getSupabaseEnv();
  return env ? createClient<Database>(env.url, env.key, { auth: { persistSession: false } }) : undefined;
}

/** The columns of a box score, with only the teams out of `data`: the stints are read on their own. */
const COLUMNS = "game_id, played_at, season, season_type, teams:data->teams";
type Row = Pick<Tables<"box_scores">, "game_id" | "played_at" | "season" | "season_type"> & {
  teams: Tables<"box_scores">["data"]["teams"];
};
const toBoxScore = (row: Row): BoxScore => ({
  gameId: row.game_id,
  date: row.played_at,
  season: row.season,
  seasonType: row.season_type as 2 | 3,
  teams: row.teams,
});

/** One page of a query's rows. */
type Page<T> = { data: T[] | null; error: unknown };

/**
 * A page of rows: up to `size` after the game id `after` (from the first when undefined). A failed request is
 * tried twice more, then throws: a partial season must never be taken for the whole one, since what is read here
 * goes into the shared cache (and missing games would be fetched and saved again). Thrown errors aren't cached,
 * so the next request tries again.
 */
async function readPage<T>(
  page: (after: string | undefined, size: number) => PromiseLike<Page<T>>,
  after: string | undefined,
  size: number,
): Promise<T[]> {
  for (let attempt = 1; ; attempt++) {
    const result = await page(after, size);
    if (!result.error && result.data) return result.data;
    console.error(`Reading box scores failed (attempt ${attempt})`, result.error);
    if (attempt === 3) throw new Error("Reading box scores failed", { cause: result.error });
    await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
  }
}

/**
 * Every row a query matches, in game id order, `size` rows per request (Supabase returns at most 1,000): each
 * page starts after the last one's final game id. Paging by offset instead made every page cost the whole
 * season: Postgres reads, decompresses and sorts every row before the offset to find where the page starts, so
 * a season read in pages of 200 decompressed it about three times over and spilled the sort to disk, and a few
 * such reads at once ran past the statement timeout (57014). With the index on (season, season_type, game_id)
 * (migration 0024; the primary key does it more slowly without), a page reads its own rows only. Exported for
 * tests.
 */
export async function readAll<T extends { game_id: string }>(
  page: (after: string | undefined, size: number) => PromiseLike<Page<T>>,
  size = 1000,
): Promise<T[]> {
  const rows: T[] = [];
  for (let after: string | undefined; ;) {
    const next = await readPage(page, after, size);
    rows.push(...next);
    if (next.length < size) return rows;
    after = next[next.length - 1].game_id;
  }
}

/** The query's rows after the game id `after` (all of them when undefined), for readAll. */
function seasonPage<Q extends { gt: (column: "game_id", value: string) => Q }>(query: Q, after: string | undefined) {
  return after === undefined ? query : query.gt("game_id", after);
}

/** Reads of a whole season under way on this server instance, by what they read. */
const reading = new Map<string, Promise<unknown>>();

/**
 * One read for everyone who asks for the same thing at the same time: a prep asks for the league's numbers over
 * three stretches of games and the records, each worked out from the same season of box scores, at once. Each
 * caller gets its own array. Nothing is kept once the read is done.
 */
async function shared<T>(key: string, read: () => Promise<T[]>): Promise<T[]> {
  let current = reading.get(key) as Promise<T[]> | undefined;
  if (!current) {
    current = read().finally(() => reading.delete(key));
    reading.set(key, current);
  }
  return [...(await current)];
}

/**
 * Full box scores per request: each row is a whole game's JSON (about 14 KB of it read here), so a page of a
 * thousand is too much for one statement on a busy database.
 */
const FULL_ROWS = 200;

/** A season's saved box scores (end year; 2 regular season, 3 playoffs), newest first. */
export async function seasonGames(season: number, seasonType: 2 | 3): Promise<BoxScore[]> {
  const db = database();
  if (!db) return [];
  return shared(`games:${season}:${seasonType}`, async () => {
    const rows = await readAll(
      (after, size) =>
        seasonPage(db.from("box_scores").select(COLUMNS).eq("season", season).eq("season_type", seasonType), after)
          .order("game_id")
          .limit(size),
      FULL_ROWS,
    );
    // Many games tip off at the same time: the game id keeps the order the same on every read.
    return rows.map(toBoxScore).sort((a, b) => b.date.localeCompare(a.date) || a.gameId.localeCompare(b.gameId));
  });
}

/**
 * The saved box scores of a season that a player played in, newest first: a few dozen rows instead of the
 * whole season, through the GIN index on `player_ids` (migration 0010). If that read fails, reads the season
 * and picks them out.
 */
export async function playerGames(playerId: string, season: number, seasonType: 2 | 3): Promise<BoxScore[]> {
  const db = database();
  if (!db) return [];
  const { data, error } = await db
    .from("box_scores")
    .select(COLUMNS)
    .eq("season", season)
    .eq("season_type", seasonType)
    // A JSON array, as `player_ids` is jsonb (an array here would be sent as a Postgres array).
    .contains("player_ids", JSON.stringify([playerId]))
    .order("played_at", { ascending: false })
    .limit(1000);
  if (!error) return data.map(toBoxScore);
  console.error("Reading a player's box scores failed; reading the season instead", error);
  const games = await seasonGames(season, seasonType);
  return games.filter((g) => g.teams.some((t) => t.players.some((p) => p.id === playerId)));
}

/** A season's stints, every game's (those whose play-by-play was read). */
export async function seasonStints(season: number, seasonType: 2 | 3): Promise<Stint[]> {
  const db = database();
  if (!db) return [];
  return shared(`stints:${season}:${seasonType}`, async () => {
    const rows = await readAll(
      (after, size) =>
        seasonPage(
          db
            .from("box_scores")
            .select("game_id, stints:data->stints")
            .eq("season", season)
            .eq("season_type", seasonType),
          after,
        )
          .order("game_id")
          .limit(size),
      FULL_ROWS,
    );
    return rows.flatMap((r) => (r.stints as Stint[] | null) ?? []);
  });
}

/**
 * Games this server instance has saved (in the current shape), oldest first, so a season's status read before
 * they were saved doesn't list them as missing again. The status is cached for minutes, and the redo after a
 * fill (`syncSeason`) reads it again in the same request: without this, that read still listed the games it had
 * just saved, so it fetched and saved them again, and again, for as long as the function lived (January 2027:
 * about 35 saves a second; locally 31,856 requests over 45 minutes after one page). A season is about 1,300
 * games, so this holds a few seasons' worth.
 */
const savedHere = new Set<string>();
const SAVED_HERE_MAX = 5000;

/** Saves box scores through add_box_scores, when this server has a box-score token; how many were saved. */
async function save(games: BoxScore[]): Promise<number> {
  const db = database();
  const token = process.env.BOX_SCORE_TOKEN;
  if (!db || !token || !games.length) return 0;
  let saved = 0;
  for (let i = 0; i < games.length; i += SAVE_CHUNK) {
    const { error } = await db.rpc("add_box_scores", {
      token,
      games: games.slice(i, i + SAVE_CHUNK).map((g) => ({
        game_id: g.gameId,
        played_at: g.date,
        season: g.season,
        season_type: g.seasonType,
        data: { version: VERSION, teams: g.teams, ...(g.stints && { stints: g.stints }) },
      })),
    });
    if (error) console.error("Saving box scores failed", error);
    else {
      saved += Math.min(SAVE_CHUNK, games.length - i);
      for (const g of games.slice(i, i + SAVE_CHUNK)) {
        // Newest last, so the oldest goes first when there are too many.
        savedHere.delete(g.gameId);
        savedHere.add(g.gameId);
      }
    }
  }
  while (savedHere.size > SAVED_HERE_MAX) savedHere.delete(savedHere.values().next().value!);
  return saved;
}

async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

interface SeasonStatus {
  /** Finished games in the season so far, and how many of them are saved. */
  finished: number;
  saved: number;
  /** Finished games not saved yet, newest first; and saved ones in an older shape. */
  missing: string[];
  stale: string[];
  /** When ESPN was last checked for newly finished games (ISO). */
  checkedAt: string;
}

/**
 * Which of a season's finished games are saved, read from the ids and shape versions alone (not the box
 * scores). Kept in the shared cache, so serverless instances don't each ask ESPN for 30 schedules.
 */
async function seasonStatus(season: number, seasonType: 2 | 3, current: boolean): Promise<SeasonStatus> {
  "use cache: remote";
  if (current) cacheLife("minutes");
  else cacheLife("weeks");
  cacheTag(`box-scores:${season}:${seasonType}`);
  const teams = await getTeams();
  const schedules = await Promise.all(teams.map((t) => getFinishedGames(t.id, season, seasonType, current)));
  const finished = new Map(schedules.flat().map((g) => [g.id, g.date]));
  const db = database();
  const saved = db
    ? await readAll((after, size) =>
        seasonPage(
          db
            .from("box_scores")
            .select("game_id, version:data->version")
            .eq("season", season)
            .eq("season_type", seasonType),
          after,
        )
          .order("game_id")
          .limit(size),
      )
    : [];
  const known = new Set(saved.map((g) => g.game_id));
  return {
    finished: finished.size,
    saved: saved.length,
    missing: [...finished]
      .filter(([id]) => !known.has(id))
      .sort((a, b) => b[1].localeCompare(a[1]))
      .map(([id]) => id),
    stale: saved.filter((g) => Number(g.version ?? 1) < VERSION).map((g) => g.game_id),
    checkedAt: new Date().toISOString(),
  };
}

/** Fetches box scores from ESPN (each is cached once finished) and saves them; how many were saved. */
async function fill(ids: string[], season: number, seasonType: 2 | 3): Promise<number> {
  const fetched = (
    await inBatches(ids, CONCURRENCY, (id) =>
      getBoxScore(id).catch((error: unknown) => {
        console.error(error);
        return undefined;
      }),
    )
  ).filter((g): g is BoxScore => g !== undefined && g.season === season && g.seasonType === seasonType);
  const saved = await save(fetched);
  // The season's status is cached for minutes: mark it stale, so the next page counts these games instead of
  // showing the numbers without them until it expires (on a fresh store, an empty table).
  if (fetched.length) revalidateTag(`box-scores:${season}:${seasonType}`, { expire: 0 });
  return saved;
}

export interface SeasonSync {
  finished: number;
  /** Saved box scores, as of the latest status check. */
  saved: number;
  checkedAt: string;
  /**
   * Changes whenever the saved box scores do, for keying caches of numbers computed from them: the count
   * saved, and how many are still in an older shape.
   */
  stamp: string;
}

/** Games this server instance is fetching now, so overlapping requests don't fetch and save them twice. */
const filling = new Set<string>();

/**
 * Work to redo once the games being fetched now are saved, by season and type, each under a name so a page
 * loaded twice adds it once: the numbers worked out from the box scores, which the new games make stale.
 */
const redoWhenSaved = new Map<string, Map<string, () => Promise<unknown>>>();

/**
 * Brings a season's saved box scores up to date: missing games (newest first) and older-shape ones are
 * fetched from ESPN and saved after the response is sent, so a page never waits on ESPN for them. The
 * numbers shown are the saved ones; games saved here count from the next request after they are saved,
 * when the stamp changes. Call it outside any cache.
 *
 * `redo` (with a name for it) works out again what the caller computes from the box scores, once newly
 * fetched games are saved, still after the response: the next reader then finds the numbers with the new
 * games already in the cache, instead of waiting for them to be worked out from a season of box scores.
 */
export async function syncSeason(
  season: number,
  seasonType: 2 | 3,
  current: boolean,
  redo?: { name: string; run: () => Promise<unknown> },
): Promise<SeasonSync> {
  const status = await seasonStatus(season, seasonType, current);
  const key = `${season}:${seasonType}`;
  // What the status lists that this instance has saved since: counted as saved, and never fetched again.
  const missing = status.missing.filter((id) => !savedHere.has(id));
  const stale = status.stale.filter((id) => !savedHere.has(id));
  const saved = status.saved + status.missing.length - missing.length;
  if (redo && missing.length + stale.length > 0) {
    const queue = redoWhenSaved.get(key) ?? new Map();
    redoWhenSaved.set(key, queue.set(redo.name, redo.run));
  }
  const later = [...missing, ...stale].filter((id) => !filling.has(id)).slice(0, FILL_LATER);
  if (later.length) {
    for (const id of later) filling.add(id);
    after(async () => {
      try {
        const added = await fill(later, season, seasonType);
        const queue = redoWhenSaved.get(key);
        redoWhenSaved.delete(key);
        // Only when the store changed: games ESPN or the database failed on would be tried again on every page.
        if (added > 0 && queue) {
          const results = await Promise.allSettled([...queue.values()].map((run) => run()));
          for (const r of results) if (r.status === "rejected") console.error("Redoing after new box scores", r.reason);
        }
      } finally {
        later.forEach((id) => filling.delete(id));
      }
    });
  }
  return {
    finished: status.finished,
    saved,
    checkedAt: status.checkedAt,
    // With the games saved here, so what is worked out again after a fill gets a cache entry of its own.
    stamp: `${saved}:${stale.length}`,
  };
}

/**
 * Finished games' box scores by id: the saved ones, and the rest fetched from ESPN and saved now (for the
 * Today brief's standouts, which run on a schedule, not on a page). Games still on are left out.
 */
export async function boxScoresFor(gameIds: string[]): Promise<BoxScore[]> {
  if (!gameIds.length) return [];
  const db = database();
  const saved = db
    ? await db.from("box_scores").select(COLUMNS).in("game_id", gameIds).limit(gameIds.length)
    : { data: [], error: null };
  if (saved.error) throw new Error("Reading box scores failed", { cause: saved.error });
  const have = (saved.data ?? []).map(toBoxScore);
  const known = new Set(have.map((b) => b.gameId));
  const missing = gameIds.filter((id) => !known.has(id));
  const fetched = (await inBatches(missing, CONCURRENCY, (id) => getBoxScore(id))).filter(
    (g): g is BoxScore => g !== undefined,
  );
  await save(fetched);
  return [...have, ...fetched];
}
