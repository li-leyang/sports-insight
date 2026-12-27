/**
 * ESPN public NBA API adapter. The only module that knows ESPN URLs.
 * Every function is cached with `use cache`, validates the response and returns domain types.
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import type { z } from "zod";
import { findPlace } from "@/lib/open-meteo/client";
import type {
  Game,
  HeadCoach,
  PlayerDetail,
  PlayerSummary,
  SeasonDate,
  StatLine,
  Standings,
  Team,
  TeamDetail,
  LeaderRow,
  TeamRank,
  TeamStatRow,
} from "@/lib/nba/types";
import {
  mapCareer,
  mapHeadCoach,
  seasonTotals,
  mapPlayerDetail,
  mapRoster,
  mapSchedule,
  mapSeasonDates,
  mapStandings,
  mapTeamDetail,
  mapLeaders,
  mapTeamRanks,
  mapTeamStatTable,
  mapTeams,
} from "./mappers";
import {
  rawAthleteGameLog,
  rawAthleteOverview,
  rawAthleteResponse,
  rawAthleteSplits,
  rawAthleteStats,
  rawCoachProfile,
  rawDivisionStandingsResponse,
  rawRosterResponse,
  rawScheduleResponse,
  rawScoreboardResponse,
  rawSeasonResponse,
  rawStandingsResponse,
  rawStatsByAthlete,
  rawStatsByTeam,
  rawTeamResponse,
  rawTeamsResponse,
} from "./schemas";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const STANDINGS = "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings";
const CORE = "https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba";
const SEASONS = `${CORE}/seasons`;
const ATHLETES = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes";
const STATISTICS = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/statistics";

class NotFound extends Error {}

async function getJson<S extends z.ZodType>(url: string, schema: S): Promise<z.infer<S>> {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (res.status === 404) throw new NotFound(url);
  if (!res.ok) throw new Error(`ESPN request failed (${res.status}): ${url}`);
  const parsed = schema.safeParse(await res.json());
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
  "use cache";
  cacheLife("days");
  cacheTag("espn:teams");
  return mapTeams(await getJson(`${SITE}/teams`, rawTeamsResponse));
}

export async function getTeam(teamId: string): Promise<TeamDetail> {
  "use cache";
  cacheLife("hours");
  cacheTag(`espn:team:${teamId}`);
  return mapTeamDetail(await getJson(`${SITE}/teams/${encodeURIComponent(teamId)}`, rawTeamResponse));
}

export async function getRoster(teamId: string): Promise<PlayerSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(`espn:roster:${teamId}`);
  return mapRoster(await getJson(`${SITE}/teams/${encodeURIComponent(teamId)}/roster`, rawRosterResponse), teamId);
}

/** The team's head coach, with a photo when ESPN has one (many coaches have none). */
export async function getHeadCoach(teamId: string): Promise<HeadCoach | undefined> {
  "use cache";
  cacheLife("hours");
  cacheTag(`espn:roster:${teamId}`);
  const coach = mapHeadCoach(await getJson(`${SITE}/teams/${encodeURIComponent(teamId)}/roster`, rawRosterResponse));
  if (!coach) return undefined;
  const profile = await optional(getJson(`${CORE}/coaches/${encodeURIComponent(coach.id)}`, rawCoachProfile));
  return { ...coach, headshot: profile?.headshot?.href };
}

export async function getTeamSchedule(teamId: string): Promise<Game[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(`espn:schedule:${teamId}`);
  const raw = await getJson(`${SITE}/teams/${encodeURIComponent(teamId)}/schedule`, rawScheduleResponse);
  return locateNeutralVenues(mapSchedule(raw));
}

/** Games on one day. `day` is `YYYYMMDD` in US Eastern time, ESPN's convention. */
export async function getScoreboard(day: string): Promise<Game[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`espn:scoreboard:${day}`);
  const raw = await getJson(`${SITE}/scoreboard?dates=${encodeURIComponent(day)}`, rawScoreboardResponse);
  return locateNeutralVenues(mapSchedule(raw));
}

export async function getStandings(): Promise<Standings> {
  "use cache";
  cacheLife("hours");
  cacheTag("espn:standings");
  return mapStandings(await getJson(STANDINGS, rawStandingsResponse));
}

/** Conference and division rank by team id. */
export async function getTeamRanks(): Promise<Record<string, TeamRank>> {
  "use cache";
  cacheLife("hours");
  cacheTag("espn:standings");
  return mapTeamRanks(await getJson(`${STANDINGS}?level=3`, rawDivisionStandingsResponse));
}

/** Player bio, stats, splits, game log, news and contract. Returns null for an unknown id. */
export async function getPlayer(playerId: string): Promise<PlayerDetail | null> {
  "use cache";
  cacheTag(`espn:player:${playerId}`);
  if (!/^\d+$/.test(playerId)) {
    cacheLife("max");
    return null;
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
      return null;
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
  return mapPlayerDetail({ bio, overview, gameLog, stats, splits, teams, rosterEntry });
}

/**
 * A player's career regular-season totals from ESPN, and the given season's (by end year), for live record
 * boards: the difference is where the career stood when the season began.
 */
export async function getCareerTotals(
  playerId: string,
  seasonYear: number,
): Promise<{ career?: StatLine; season?: StatLine } | undefined> {
  "use cache";
  cacheLife("hours");
  cacheTag(`espn:player:${playerId}`);
  if (!/^\d+$/.test(playerId)) return undefined;
  const stats = await optional(getJson(`${ATHLETES}/${playerId}/stats`, rawAthleteStats));
  return stats && { career: mapCareer(stats).totals, season: seasonTotals(stats, seasonYear) };
}

/** Every rostered player in the league, for search. Built from the 30 team rosters. */
export async function getAllPlayers(): Promise<PlayerSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("espn:all-players");
  const teams = await getTeams();
  const rosters = await Promise.all(teams.map((t) => getRoster(t.id)));
  return rosters.flat();
}

/** League milestones (preseason, regular season, play-in, playoffs) for the season ending in `endYear`. */
export async function getSeasonDates(endYear: number): Promise<SeasonDate[]> {
  "use cache";
  cacheLife("days");
  cacheTag(`espn:season:${endYear}`);
  return mapSeasonDates(await getJson(`${SEASONS}/${endYear}`, rawSeasonResponse));
}

/** This regular season's numbers for all 30 teams. */
export async function getTeamStatTable(): Promise<TeamStatRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("nba:team-stats");
  const params = new URLSearchParams({ region: "us", lang: "en", contentorigin: "espn", limit: "30" });
  return mapTeamStatTable(await getJson(`${STATISTICS}/byteam?${params}`, rawStatsByTeam));
}

/**
 * The top `limit` players on one stat ("offensive.avgPoints"), among players who qualify for it
 * (ESPN applies the NBA's minimums, e.g. games played or shots made).
 */
export async function getLeaders(stat: string, limit = 10): Promise<LeaderRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("nba:leaders");
  const params = new URLSearchParams({
    region: "us",
    lang: "en",
    contentorigin: "espn",
    isqualified: "true",
    page: "1",
    limit: String(limit),
    sort: `${stat}:desc`,
  });
  return mapLeaders(await getJson(`${STATISTICS}/byathlete?${params}`, rawStatsByAthlete), stat);
}
