/**
 * ESPN public NBA API adapter. The only module that knows ESPN URLs.
 * Every function is cached with `use cache`, validates the response and returns domain types.
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import type { z } from "zod";
import type { Game, PlayerDetail, PlayerSummary, SeasonDate, Standings, Team, TeamDetail } from "@/lib/nba/types";
import {
  mapPlayerDetail,
  mapRoster,
  mapSchedule,
  mapSeasonDates,
  mapStandings,
  mapTeamDetail,
  mapTeams,
} from "./mappers";
import {
  rawAthleteOverview,
  rawAthleteResponse,
  rawRosterResponse,
  rawScheduleResponse,
  rawScoreboardResponse,
  rawSeasonResponse,
  rawStandingsResponse,
  rawTeamResponse,
  rawTeamsResponse,
} from "./schemas";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const STANDINGS = "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings";
const SEASONS = "https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons";
const ATHLETES = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes";

class NotFound extends Error {}

async function getJson<S extends z.ZodType>(url: string, schema: S): Promise<z.infer<S>> {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (res.status === 404) throw new NotFound(url);
  if (!res.ok) throw new Error(`ESPN request failed (${res.status}): ${url}`);
  const parsed = schema.safeParse(await res.json());
  if (!parsed.success) throw new Error(`ESPN response changed shape: ${url}\n${parsed.error.message}`);
  return parsed.data;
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

export async function getTeamSchedule(teamId: string): Promise<Game[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(`espn:schedule:${teamId}`);
  return mapSchedule(await getJson(`${SITE}/teams/${encodeURIComponent(teamId)}/schedule`, rawScheduleResponse));
}

/** Games on one day. `day` is `YYYYMMDD` in US Eastern time, ESPN's convention. */
export async function getScoreboard(day: string): Promise<Game[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`espn:scoreboard:${day}`);
  return mapSchedule(await getJson(`${SITE}/scoreboard?dates=${encodeURIComponent(day)}`, rawScoreboardResponse));
}

export async function getStandings(): Promise<Standings> {
  "use cache";
  cacheLife("hours");
  cacheTag("espn:standings");
  return mapStandings(await getJson(STANDINGS, rawStandingsResponse));
}

/** Player bio, stats, game log, news and contract. Returns null for an unknown id. */
export async function getPlayer(playerId: string): Promise<PlayerDetail | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(`espn:player:${playerId}`);
  if (!/^\d+$/.test(playerId)) return null;
  const id = encodeURIComponent(playerId);
  let bio: z.infer<typeof rawAthleteResponse>;
  let overview: z.infer<typeof rawAthleteOverview>;
  try {
    [bio, overview] = await Promise.all([
      getJson(`${ATHLETES}/${id}`, rawAthleteResponse),
      getJson(`${ATHLETES}/${id}/overview`, rawAthleteOverview),
    ]);
  } catch (error) {
    // Errors lose their class when cached, so translate "not found" into a value here.
    if (error instanceof NotFound) return null;
    throw error;
  }
  const teamId = bio.athlete.team?.id;
  // Contract and bio extras (college, injuries) only appear on the team roster.
  const rosterEntry = teamId ? (await getRoster(teamId)).find((p) => p.id === playerId) : undefined;
  return mapPlayerDetail(bio, overview, rosterEntry);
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
