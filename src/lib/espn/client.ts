/**
 * ESPN public NBA API adapter. The only module that knows ESPN URLs.
 * Every function is cached, validates the response and returns domain types. Those whose numbers a page shows
 * also come as `getXFetched`, with the time ESPN was read (src/lib/freshness.ts): it is taken inside the cached
 * function, so a cache hit keeps the time of the original read, and the page's "Updated" stamp tells the truth.
 *
 * Pages read these at request time (everything is behind sign-in), and serverless instances don't share
 * memory, so most are kept in the shared cache (`use cache: remote`): a new instance reads one entry instead
 * of asking ESPN again (30 requests for the league's rosters), and a stale entry is served while it is
 * refreshed in the background. Only the live scoreboard, which turns over every few seconds, and reads
 * that an outer shared entry already caches as a whole (finished games for the box-score status, per-player
 * totals for the records) stay in memory.
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import type { z } from "zod";
import { type Fetched, fetchedNow, oldest } from "@/lib/freshness";
import { type Limiter, limiter } from "@/lib/limit";
import { findPlace } from "@/lib/open-meteo/client";
import type {
  BoxScore,
  CareerHighs,
  CareerStats,
  Game,
  HeadCoach,
  PlayerDetail,
  PlayerGame,
  PlayerSummary,
  SeasonDate,
  StatLine,
  Standings,
  Team,
  TeamDetail,
  TeamRank,
  Transaction,
  NewsArticle,
  ArticleText,
  InjuryReport,
  LiveGame,
  GameClock,
} from "@/lib/nba/types";
import {
  mapBoxScore,
  combineHighs,
  mapCareer,
  mapCareerHighs,
  mapCareerStats,
  mapGameClock,
  mapGameFromSummary,
  mapHeadCoach,
  mapLiveGame,
  mapGameLog,
  mapSeasonTotals,
  mapPlayerDetail,
  mapRoster,
  mapSchedule,
  mapSeasonDates,
  mapStandings,
  mapTeamDetail,
  mapTeamRanks,
  mapTeams,
  mapTransactions,
} from "./mappers";
import {
  rawAthleteGameLog,
  rawAthleteOverview,
  rawAthleteResponse,
  rawAthleteSplits,
  rawAthleteStats,
  rawCoachProfile,
  rawDivisionStandingsResponse,
  rawGameClock,
  rawGameSummary,
  rawGameTeams,
  rawRosterResponse,
  rawScheduleResponse,
  rawScoreboardResponse,
  rawSeasonResponse,
  rawStandingsResponse,
  rawTeamResponse,
  rawTeamsResponse,
  rawTransactionsResponse,
  rawNewsResponse,
  rawArticleResponse,
  rawInjuriesResponse,
  rawLiveSummary,
} from "./schemas";
import { mapArticle, mapInjuries, mapNews } from "./news-mappers";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const STANDINGS = "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings";
const CORE = "https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba";
const SEASONS = `${CORE}/seasons`;
/** Players' bio, stats and game logs. `ESPN_ATHLETES_BASE_URL` lets the end-to-end tests stand in for made-up players. */
const ATHLETES =
  process.env.ESPN_ATHLETES_BASE_URL || "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes";
const STORIES = "https://content.core.api.espn.com/v1/sports/news";

class NotFound extends Error {}

/** Long enough for a year of transactions on a slow day; a stuck request fails instead of holding a page or a run. */
const TIMEOUT = 20_000;

/**
 * At most this many requests to one ESPN host at once from a server instance. A game's milestones read about 250
 * player numbers the first time and the records 50 more, all at once: unbounded, one page had 69 requests in
 * flight to one host, each holding its response in memory, beside everything else the instance was serving.
 * Each host has its own limit, so the players' numbers never hold up the scoreboard or a team's schedule.
 */
export const ESPN_REQUESTS_PER_HOST = 8;
const hosts = new Map<string, Limiter>();
function hostLimit(url: string): Limiter {
  const host = new URL(url).host;
  let limit = hosts.get(host);
  if (!limit) hosts.set(host, (limit = limiter(ESPN_REQUESTS_PER_HOST)));
  return limit;
}

async function getJson<S extends z.ZodType>(url: string, schema: S, init: RequestInit = {}): Promise<z.infer<S>> {
  // The timeout starts once the request is sent, not while it waits its turn.
  const body: unknown = await hostLimit(url)(async () => {
    const res = await fetch(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT),
      ...init,
    });
    if (!res.ok) {
      // Let the connection go now, not when the unread response is garbage collected.
      await res.body?.cancel().catch(() => {});
      if (res.status === 404) throw new NotFound(url);
      throw new Error(`ESPN request failed (${res.status}): ${url}`);
    }
    return res.json();
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new Error(`ESPN response changed shape: ${url}\n${parsed.error.message}`);
  return parsed.data;
}

/** For extras the page can live without: a failure is logged and becomes `undefined`. */
async function optional<T>(promise: Promise<T>): Promise<T | undefined> {
  try {
    return await promise;
  } catch (error) {
    // Missing data is normal (no stats for players before about 1980); only real failures are worth a log.
    if (!(error instanceof NotFound)) console.error(error);
    return undefined;
  }
}

/**
 * Neutral-site games (international games, the NBA Cup final) aren't at the home team's arena,
 * so look up the venue city to get the right local time and weather.
 */
async function locateNeutralVenues(games: Game[]): Promise<Game[]> {
  return Promise.all(
    games.map(async (game) => {
      const venue = game.venue;
      if (!game.neutralSite || !venue?.city) return game;
      const place = await optional(findPlace(venue.city));
      if (!place?.timezone) return game;
      return { ...game, venue: { ...venue, location: { lat: place.lat, lon: place.lon, timeZone: place.timezone } } };
    }),
  );
}

export async function getTeams(): Promise<Team[]> {
  "use cache: remote";
  cacheLife("days");
  cacheTag("espn:teams");
  return mapTeams(await getJson(`${SITE}/teams`, rawTeamsResponse));
}

async function cachedTeam(teamId: string): Promise<Fetched<TeamDetail>> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(`espn:team:${teamId}`);
  return fetchedNow(mapTeamDetail(await getJson(`${SITE}/teams/${encodeURIComponent(teamId)}`, rawTeamResponse)));
}

export const getTeamFetched = cachedTeam;
export async function getTeam(teamId: string): Promise<TeamDetail> {
  return (await cachedTeam(teamId)).data;
}

async function cachedRoster(teamId: string): Promise<Fetched<PlayerSummary[]>> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(`espn:roster:${teamId}`);
  return fetchedNow(
    mapRoster(await getJson(`${SITE}/teams/${encodeURIComponent(teamId)}/roster`, rawRosterResponse), teamId),
  );
}

export const getRosterFetched = cachedRoster;
export async function getRoster(teamId: string): Promise<PlayerSummary[]> {
  return (await cachedRoster(teamId)).data;
}

/** The team's head coach, with a photo when ESPN has one (many coaches have none). */
async function cachedHeadCoach(teamId: string): Promise<Fetched<HeadCoach | undefined>> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(`espn:roster:${teamId}`);
  const coach = mapHeadCoach(await getJson(`${SITE}/teams/${encodeURIComponent(teamId)}/roster`, rawRosterResponse));
  if (!coach) return fetchedNow(undefined);
  const profile = await optional(getJson(`${CORE}/coaches/${encodeURIComponent(coach.id)}`, rawCoachProfile));
  return fetchedNow({ ...coach, headshot: profile?.headshot?.href });
}

export const getHeadCoachFetched = cachedHeadCoach;
export async function getHeadCoach(teamId: string): Promise<HeadCoach | undefined> {
  return (await cachedHeadCoach(teamId)).data;
}

async function cachedTeamSchedule(teamId: string): Promise<Fetched<Game[]>> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(`espn:schedule:${teamId}`);
  const raw = await getJson(`${SITE}/teams/${encodeURIComponent(teamId)}/schedule`, rawScheduleResponse);
  return fetchedNow(await locateNeutralVenues(mapSchedule(raw)));
}

export const getTeamScheduleFetched = cachedTeamSchedule;
export async function getTeamSchedule(teamId: string): Promise<Game[]> {
  return (await cachedTeamSchedule(teamId)).data;
}

/**
 * The ids and tip-offs of a team's finished games in one season (end year) and season type
 * (2 regular season, 3 playoffs). Past seasons don't change, so they are kept for weeks.
 */
export async function getFinishedGames(
  teamId: string,
  season: number,
  seasonType: 2 | 3,
  current: boolean,
): Promise<{ id: string; date: string }[]> {
  "use cache";
  if (current) cacheLife("minutes");
  else cacheLife("weeks");
  cacheTag(`espn:finished:${teamId}:${season}:${seasonType}`);
  const params = new URLSearchParams({ season: String(season), seasontype: String(seasonType) });
  const raw = await getJson(`${SITE}/teams/${encodeURIComponent(teamId)}/schedule?${params}`, rawScheduleResponse);
  return mapSchedule(raw)
    .filter((g) => g.state === "post")
    .map((g) => ({ id: g.id, date: g.date }));
}

/** A finished game's box score; undefined while it is still being played. Finished games never change. */
async function cachedBoxScore(gameId: string): Promise<Fetched<BoxScore | undefined>> {
  "use cache: remote";
  cacheTag(`espn:box:${gameId}`);
  const raw = await getJson(`${SITE}/summary?event=${encodeURIComponent(gameId)}`, rawGameSummary);
  const box = mapBoxScore(gameId, raw);
  if (box) cacheLife("max");
  else cacheLife("minutes");
  return fetchedNow(box);
}

export async function getBoxScore(gameId: string): Promise<BoxScore | undefined> {
  return (await cachedBoxScore(gameId)).data;
}

/**
 * One game, or null for an unknown id: who plays it comes from ESPN's game summary, the rest (time, venue,
 * status, broadcasts) from the home team's schedule, so it reads exactly as the team pages show it.
 */
async function cachedGame(gameId: string): Promise<Fetched<Game | null>> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(`espn:game:${gameId}`);
  if (!/^\d{1,20}$/.test(gameId)) {
    cacheLife("max");
    return fetchedNow(null);
  }
  let raw: z.infer<typeof rawGameTeams>;
  try {
    raw = await getJson(`${SITE}/summary?event=${encodeURIComponent(gameId)}`, rawGameTeams);
  } catch (error) {
    // Errors lose their class when cached, so translate "not found" into a value here.
    if (error instanceof NotFound) return fetchedNow(null);
    throw error;
  }
  const competition = raw.header.competitions[0];
  const home = competition.competitors.find((c) => c.homeAway === "home");
  if (!home) return fetchedNow(null);
  // The game as the home team's schedule has it, as old as that schedule is.
  const summaryAt = new Date().toISOString();
  const schedule = await cachedTeamSchedule(home.id);
  const scheduled = schedule.data.find((g) => g.id === gameId);
  if (scheduled) return { data: scheduled, fetchedAt: oldest(summaryAt, schedule.fetchedAt)! };
  // Not in this season's schedule (an earlier season's game, such as one a saved pregame prep was written for):
  // the summary's own header has who, when and the score. A finished game no longer changes.
  const game = mapGameFromSummary(gameId, raw);
  if (game?.state === "post") cacheLife("days");
  return fetchedNow(game);
}

export const getGameFetched = cachedGame;
export async function getGame(gameId: string): Promise<Game | null> {
  return (await cachedGame(gameId)).data;
}

/** Games on one day. `day` is `YYYYMMDD` in US Eastern time, ESPN's convention. */
async function cachedScoreboard(day: string): Promise<Fetched<Game[]>> {
  "use cache: remote";
  cacheLife("minutes");
  cacheTag(`espn:scoreboard:${day}`);
  const raw = await getJson(`${SITE}/scoreboard?dates=${encodeURIComponent(day)}`, rawScoreboardResponse);
  return fetchedNow(await locateNeutralVenues(mapSchedule(raw)));
}

export async function getScoreboard(day: string): Promise<Game[]> {
  return (await cachedScoreboard(day)).data;
}

/**
 * Games on one day while some may be on: kept for seconds, not minutes, so live scores move. `day` is
 * `YYYYMMDD` in US Eastern time.
 */
async function cachedLiveScoreboard(day: string): Promise<Fetched<Game[]>> {
  "use cache";
  cacheLife({ stale: 15, revalidate: 15, expire: 120 });
  cacheTag(`espn:scoreboard:${day}`);
  const raw = await getJson(`${SITE}/scoreboard?dates=${encodeURIComponent(day)}`, rawScoreboardResponse);
  return fetchedNow(await locateNeutralVenues(mapSchedule(raw)));
}

export const getLiveScoreboardFetched = cachedLiveScoreboard;

/** How long one server instance reuses a game's live summary: the post-game page checks every 20-30 seconds. */
const LIVE_SUMMARY_TTL_MS = 8_000;
type LiveSummaries = Map<string, { at: number; read: Promise<Fetched<LiveGame | undefined>> }>;
/**
 * On the process, not the module: the server bundles each route and page on its own, with its own copy of this
 * module, and the post-game page, its checks and its actions would otherwise each keep their own read, seconds
 * apart.
 */
const liveSummaries: LiveSummaries = ((globalThis as { liveSummaries?: LiveSummaries }).liveSummaries ??= new Map());

/**
 * A game as it stands right now (score, clock, every player's line, the plays so far), for the post-game
 * interview tools, with when ESPN was read. Never from the shared cache, whose stale-while-revalidate entries
 * would always be one check behind: each instance reads ESPN at most every few seconds per game, and everyone
 * polling the game in that time shares the read. Undefined for an unknown game. `ESPN_LIVE_BASE_URL` lets the
 * end-to-end tests stand in for ESPN's live game.
 */
export async function getLiveGameFetched(gameId: string): Promise<Fetched<LiveGame | undefined>> {
  if (!/^\d{1,20}$/.test(gameId)) return fetchedNow(undefined);
  const now = Date.now();
  const hit = liveSummaries.get(gameId);
  if (hit && now - hit.at < LIVE_SUMMARY_TTL_MS) return hit.read;
  const base = process.env.ESPN_LIVE_BASE_URL || SITE;
  const read = getJson(`${base}/summary?event=${encodeURIComponent(gameId)}`, rawLiveSummary, { cache: "no-store" })
    .then((raw) => fetchedNow(mapLiveGame(gameId, raw)))
    .catch((error: unknown) => {
      liveSummaries.delete(gameId);
      if (error instanceof NotFound) return fetchedNow(undefined);
      throw error;
    });
  liveSummaries.set(gameId, { at: now, read });
  // Old games fall out, so the map stays small on a long-lived instance.
  for (const [id, entry] of liveSummaries) if (now - entry.at > 10 * LIVE_SUMMARY_TTL_MS) liveSummaries.delete(id);
  return read;
}

/**
 * When a game starts and ends, read fresh (the schedule's entry is cached for hours), for the live windows
 * (src/features/schedule/live.ts); undefined for an unknown game. A tick reads it for the few games near now.
 */
export async function getGameClock(gameId: string): Promise<GameClock | undefined> {
  if (!/^\d{1,20}$/.test(gameId)) return undefined;
  const base = process.env.ESPN_LIVE_BASE_URL || SITE;
  try {
    const raw = await getJson(`${base}/summary?event=${encodeURIComponent(gameId)}`, rawGameClock, {
      cache: "no-store",
    });
    return mapGameClock(gameId, raw);
  } catch (error) {
    if (error instanceof NotFound) return undefined;
    throw error;
  }
}

async function cachedStandings(): Promise<Fetched<Standings>> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag("espn:standings");
  return fetchedNow(mapStandings(await getJson(STANDINGS, rawStandingsResponse)));
}

export const getStandingsFetched = cachedStandings;
export async function getStandings(): Promise<Standings> {
  return (await cachedStandings()).data;
}

/** Conference and division rank by team id. */
async function cachedTeamRanks(): Promise<Fetched<Record<string, TeamRank>>> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag("espn:standings");
  return fetchedNow(mapTeamRanks(await getJson(`${STANDINGS}?level=3`, rawDivisionStandingsResponse)));
}

export const getTeamRanksFetched = cachedTeamRanks;
export async function getTeamRanks(): Promise<Record<string, TeamRank>> {
  return (await cachedTeamRanks()).data;
}

/** Player bio, stats, splits, game log, news and contract. Returns null for an unknown id. */
async function cachedPlayer(playerId: string): Promise<Fetched<PlayerDetail | null>> {
  "use cache: remote";
  cacheTag(`espn:player:${playerId}`);
  if (!/^\d+$/.test(playerId)) {
    cacheLife("max");
    return fetchedNow(null);
  }
  const url = `${ATHLETES}/${encodeURIComponent(playerId)}`;
  const extras = Promise.all([
    optional(getJson(`${url}/gamelog`, rawAthleteGameLog)),
    optional(getJson(`${url}/stats`, rawAthleteStats)),
    optional(getJson(`${url}/splits`, rawAthleteSplits)),
    optional(getTeams()),
  ]);
  let bio: z.infer<typeof rawAthleteResponse>;
  let overview: z.infer<typeof rawAthleteOverview>;
  try {
    [bio, overview] = await Promise.all([
      getJson(url, rawAthleteResponse),
      getJson(`${url}/overview`, rawAthleteOverview),
    ]);
  } catch (error) {
    // Errors lose their class when cached, so translate "not found" into a value here.
    if (error instanceof NotFound) {
      cacheLife("hours");
      return fetchedNow(null);
    }
    throw error;
  }
  const teamId = bio.athlete.team?.id;
  // A former player's numbers don't change, so keep them for weeks; current players refresh hourly.
  if (bio.athlete.active === false && !teamId) cacheLife("weeks");
  else cacheLife("hours");
  const [[gameLog, stats, splits, teams], roster] = await Promise.all([
    extras,
    teamId ? optional(getRoster(teamId)) : undefined,
  ]);
  const rosterEntry = roster?.find((p) => p.id === playerId);
  return fetchedNow(mapPlayerDetail({ bio, overview, gameLog, stats, splits, teams, rosterEntry }));
}

export const getPlayerFetched = cachedPlayer;
export async function getPlayer(playerId: string): Promise<PlayerDetail | null> {
  return (await cachedPlayer(playerId)).data;
}

/**
 * A player's career: regular season and playoffs (per game and totals), and his regular seasons franchise by
 * franchise. Undefined when ESPN has no stats for him.
 */
async function cachedPlayerCareer(playerId: string): Promise<Fetched<CareerStats | undefined>> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(`espn:player:${playerId}`);
  if (!/^\d+$/.test(playerId)) return fetchedNow(undefined);
  const url = `${ATHLETES}/${playerId}/stats`;
  const [regular, playoffs] = await Promise.all([
    optional(getJson(url, rawAthleteStats)),
    optional(getJson(`${url}?seasontype=3`, rawAthleteStats)),
  ]);
  const career = mapCareerStats(regular, playoffs);
  return fetchedNow(career.regular || career.playoffs ? career : undefined);
}

export const getPlayerCareerFetched = cachedPlayerCareer;

/** One season's career highs from his game log; a finished season's are kept for weeks. */
async function cachedSeasonHighs(playerId: string, seasonYear: number, finished: boolean): Promise<CareerHighs> {
  "use cache: remote";
  if (finished) cacheLife("weeks");
  else cacheLife("hours");
  cacheTag(`espn:player:${playerId}`);
  const raw = await getJson(`${ATHLETES}/${playerId}/gamelog?season=${seasonYear}`, rawAthleteGameLog);
  return mapCareerHighs([{ seasonYear, raw }]);
}

/**
 * His career highs (regular season and playoffs) from every season's game log, `seasons` by end year;
 * `current` is the season under way, whose highs can still change. A season that can't be read is left out and
 * marks the result `failed`.
 */
async function cachedCareerHighs(
  playerId: string,
  seasons: number[],
  current: number,
): Promise<Fetched<CareerHighs & { failed: boolean }>> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(`espn:player:${playerId}`);
  if (!/^\d+$/.test(playerId)) return fetchedNow({ regular: [], playoffs: [], failed: false });
  const parts: CareerHighs[] = [];
  let failed = false;
  // A few at a time: a long career is twenty-odd game logs.
  for (let i = 0; i < seasons.length; i += 4) {
    const batch = await Promise.all(
      seasons.slice(i, i + 4).map((year) =>
        cachedSeasonHighs(playerId, year, year < current).catch((error: unknown) => {
          console.error(error);
          failed = true;
          return undefined;
        }),
      ),
    );
    parts.push(...batch.filter((p): p is CareerHighs => Boolean(p)));
  }
  return fetchedNow({ ...combineHighs(parts), failed });
}

export const getCareerHighsFetched = cachedCareerHighs;

/**
 * A player's career regular-season totals from ESPN, and the given season's (by end year), for live record
 * boards: the difference is where the career stood when the season began. Read through the milestones' read of
 * the same numbers (`cachedCareerSeasons`), so a player on a board and in tonight's game is read from ESPN once.
 */
async function cachedCareerTotals(
  playerId: string,
  seasonYear: number,
): Promise<Fetched<{ career?: StatLine; season?: StatLine } | undefined>> {
  const read = await cachedCareerSeasons(playerId);
  const stats = read.data;
  return {
    data: stats && { career: stats.career, season: stats.seasons.find((s) => s.seasonYear === seasonYear)?.stats },
    fetchedAt: read.fetchedAt,
  };
}

export const getCareerTotalsFetched = cachedCareerTotals;

/** The regular season's games in a game log; not the play-in, which ESPN calls "2024-25 Play In Regular Season". */
const REGULAR_SEASON = /^(?!.*play.?in).*regular season/i;

/**
 * A player's regular-season games this season, newest first, for dating record passes (career totals are
 * regular season only). Empty when ESPN has none.
 */
async function cachedSeasonGameLog(playerId: string): Promise<Fetched<PlayerGame[]>> {
  "use cache";
  cacheLife("hours");
  cacheTag(`espn:player:${playerId}`);
  if (!/^\d+$/.test(playerId)) return fetchedNow([]);
  const raw = await optional(getJson(`${ATHLETES}/${playerId}/gamelog`, rawAthleteGameLog));
  return fetchedNow(raw ? mapGameLog(raw, REGULAR_SEASON) : []);
}

export async function getSeasonGameLog(playerId: string): Promise<PlayerGame[]> {
  return (await cachedSeasonGameLog(playerId)).data;
}

export const getSeasonGameLogFetched = cachedSeasonGameLog;

/**
 * A player's regular-season games in an earlier season (by end year), newest first, for career highs and streaks
 * (src/features/milestones). A finished season doesn't change, so it is kept for weeks in the shared cache: a
 * veteran's twenty seasons are read from ESPN once, not on every new server instance.
 */
export async function getPastSeasonGameLog(playerId: string, seasonYear: number): Promise<PlayerGame[]> {
  "use cache: remote";
  cacheLife("weeks");
  cacheTag(`espn:player:${playerId}:log:${seasonYear}`);
  if (!/^\d+$/.test(playerId)) return [];
  const raw = await getJson(`${ATHLETES}/${playerId}/gamelog?season=${seasonYear}`, rawAthleteGameLog);
  return mapGameLog(raw, REGULAR_SEASON);
}

/**
 * A player's career regular-season totals from ESPN and each season's (oldest first, with games played), for
 * milestones: where the career stood before this season, and which seasons to read game logs for.
 */
async function cachedCareerSeasons(
  playerId: string,
): Promise<Fetched<{ career?: StatLine; seasons: { seasonYear: number; stats: StatLine }[] } | undefined>> {
  "use cache";
  cacheLife("hours");
  cacheTag(`espn:player:${playerId}`);
  if (!/^\d+$/.test(playerId)) return fetchedNow(undefined);
  const stats = await optional(getJson(`${ATHLETES}/${playerId}/stats`, rawAthleteStats));
  return fetchedNow(stats && { career: mapCareer(stats).totals, seasons: mapSeasonTotals(stats) });
}

export const getCareerSeasonsFetched = cachedCareerSeasons;

/** Every rostered player in the league, for search. Built from the 30 team rosters. */
async function cachedAllPlayers(): Promise<Fetched<PlayerSummary[]>> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag("espn:all-players");
  const teams = await getTeams();
  const rosters = await Promise.all(teams.map((t) => cachedRoster(t.id)));
  // As old as the oldest roster in it.
  return { data: rosters.flatMap((r) => r.data), fetchedAt: oldest(...rosters.map((r) => r.fetchedAt))! };
}

export const getAllPlayersFetched = cachedAllPlayers;
export async function getAllPlayers(): Promise<PlayerSummary[]> {
  return (await cachedAllPlayers()).data;
}

/**
 * A calendar year of league transactions, newest first. The current year is checked every few minutes; past
 * years don't change. Shared across server instances, since a year is one large request.
 */
async function cachedTransactions(year: number, current: boolean): Promise<Fetched<Transaction[]>> {
  "use cache: remote";
  if (current) cacheLife("minutes");
  else cacheLife("weeks");
  cacheTag(`espn:transactions:${year}`);
  const params = new URLSearchParams({ season: String(year), limit: "1000" });
  return fetchedNow(mapTransactions(await getJson(`${SITE}/transactions?${params}`, rawTransactionsResponse)));
}

export const getTransactionsFetched = cachedTransactions;

/** League milestones (preseason, regular season, play-in, playoffs) for the season ending in `endYear`. */
export async function getSeasonDates(endYear: number): Promise<SeasonDate[]> {
  "use cache: remote";
  cacheLife("days");
  cacheTag(`espn:season:${endYear}`);
  return mapSeasonDates(await getJson(`${SEASONS}/${endYear}`, rawSeasonResponse));
}

/*
 * The Today brief's sources (src/features/brief/ingest.ts), read on its schedule, never by a page: not cached, so each
 * run sees ESPN as it is now.
 */

/** ESPN's newest NBA news: stories, recaps, previews and videos. */
export async function getNews(limit = 50): Promise<NewsArticle[]> {
  return mapNews(await getJson(`${SITE}/news?limit=${limit}`, rawNewsResponse, { cache: "no-store" }));
}

/** The text of one story. Only call it for free (non-premium) stories. */
export async function getArticle(id: string): Promise<ArticleText> {
  if (!/^\d+$/.test(id)) throw new Error(`Not an ESPN story id: ${id}`);
  return mapArticle(await getJson(`${STORIES}/${id}`, rawArticleResponse, { cache: "no-store" }));
}

/** ESPN's league-wide injury list, every listed player. */
export async function getInjuries(): Promise<InjuryReport[]> {
  return mapInjuries(await getJson(`${SITE}/injuries`, rawInjuriesResponse, { cache: "no-store" }));
}
