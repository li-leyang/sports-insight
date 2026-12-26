/**
 * Pure functions mapping validated ESPN JSON into NBA domain types.
 * Kept free of I/O so they can be unit tested against saved fixtures.
 */
import type {
  Contract,
  SeasonDate,
  SeasonMilestone,
  Game,
  GameSide,
  NewsItem,
  PlayerDetail,
  PlayerGame,
  PlayerSummary,
  Standings,
  StatLine,
  Team,
  TeamDetail,
  WinLoss,
} from "@/lib/nba/types";
import type { z } from "zod";
import type {
  RawAthleteOverview,
  RawEvent,
  RawRosterAthlete,
  RawTeamBase,
  rawAthleteResponse,
  rawRosterResponse,
  rawScheduleResponse,
  rawSeasonResponse,
  rawStandingsResponse,
  rawTeamResponse,
  rawTeamsResponse,
} from "./schemas";

function pickLogo(raw: RawTeamBase, dark = false): string | undefined {
  if (raw.logo) return raw.logo;
  const logos = raw.logos ?? [];
  const wanted = logos.find(
    (l) => l.rel.includes("default") === !dark && l.rel.includes("dark") === dark && !l.rel.includes("scoreboard"),
  );
  return (wanted ?? logos[0])?.href;
}

export function mapTeam(raw: RawTeamBase): Team {
  return {
    id: raw.id,
    abbreviation: raw.abbreviation,
    name: raw.displayName,
    shortName: raw.shortDisplayName ?? raw.name ?? raw.displayName,
    location: raw.location ?? "",
    color: raw.color ?? "1d428a",
    alternateColor: raw.alternateColor ?? "ffffff",
    logo: pickLogo(raw) ?? "",
    logoDark: pickLogo(raw, true),
  };
}

export function mapTeams(raw: z.infer<typeof rawTeamsResponse>): Team[] {
  return (
    raw.sports[0]?.leagues[0]?.teams.map((t) => mapTeam(t.team)).sort((a, b) => a.name.localeCompare(b.name)) ?? []
  );
}

function parseWinLoss(summary: string): WinLoss {
  const [wins, losses] = summary.split("-").map((n) => Number.parseInt(n, 10));
  return { wins: wins || 0, losses: losses || 0, summary };
}

export function mapTeamDetail(raw: z.infer<typeof rawTeamResponse>): TeamDetail {
  const t = raw.team;
  const items = t.record?.items ?? [];
  const byType = (type: string) => {
    const item = items.find((i) => i.type === type);
    return item ? parseWinLoss(item.summary) : undefined;
  };
  const overall = byType("total");
  const venue = t.franchise?.venue;
  return {
    ...mapTeam(t),
    venue: venue?.fullName
      ? { name: venue.fullName, city: venue.address?.city ?? "", region: venue.address?.state }
      : undefined,
    record: overall ? { overall, home: byType("home"), road: byType("road") } : undefined,
    standingSummary: t.standingSummary,
  };
}

export function mapContract(raw: RawRosterAthlete): Contract | undefined {
  const history = [...raw.contracts]
    .map((c) => ({ seasonYear: c.season.year, salary: c.salary }))
    .sort((a, b) => b.seasonYear - a.seasonYear);
  const current = raw.contract;
  if (current && current.active !== false && current.salary > 0) {
    return { salary: current.salary, seasonYear: current.season.year, yearsRemaining: current.yearsRemaining, history };
  }
  return undefined;
}

function formatBirthPlace(bp: RawRosterAthlete["birthPlace"]): string | undefined {
  if (!bp) return undefined;
  const parts = [bp.city, bp.state ?? (bp.country !== "USA" ? bp.country : undefined)].filter(Boolean);
  return parts.length ? parts.join(", ") : undefined;
}

export function mapRosterAthlete(raw: RawRosterAthlete, teamId: string): PlayerSummary {
  return {
    id: raw.id,
    name: raw.fullName,
    firstName: raw.firstName,
    lastName: raw.lastName,
    jersey: raw.jersey,
    position: raw.position?.displayName,
    headshot: raw.headshot?.href,
    teamId,
    age: raw.age,
    height: raw.displayHeight,
    weight: raw.displayWeight,
    birthPlace: formatBirthPlace(raw.birthPlace),
    college: raw.college?.name,
    experienceYears: raw.experience?.years,
    injuryStatus: raw.injuries[0]?.status,
    contract: mapContract(raw),
  };
}

export function mapRoster(raw: z.infer<typeof rawRosterResponse>, teamId: string): PlayerSummary[] {
  return raw.athletes.map((a) => mapRosterAthlete(a, teamId));
}

const STAT_KEYS: Record<string, keyof StatLine> = {
  gamesPlayed: "gamesPlayed",
  avgMinutes: "minutes",
  minutes: "minutes",
  avgPoints: "points",
  points: "points",
  avgRebounds: "rebounds",
  totalRebounds: "rebounds",
  avgAssists: "assists",
  assists: "assists",
  avgSteals: "steals",
  steals: "steals",
  avgBlocks: "blocks",
  blocks: "blocks",
  avgTurnovers: "turnovers",
  turnovers: "turnovers",
  fieldGoalPct: "fieldGoalPct",
  threePointPct: "threePointPct",
  freeThrowPct: "freeThrowPct",
};

/** Zips ESPN's parallel `names` / `stats` arrays into a StatLine. */
export function toStatLine(names: string[], values: string[]): StatLine {
  const line: StatLine = {};
  names.forEach((name, i) => {
    const key = STAT_KEYS[name];
    const value = values[i];
    if (key && value !== undefined) line[key] = value;
  });
  return line;
}

function mapGameLog(overview: RawAthleteOverview): PlayerGame[] {
  const log = overview.gameLog;
  const totals = log?.statistics[0];
  if (!log || !totals) return [];
  return totals.events.flatMap((row) => {
    const ev = log.events[row.eventId];
    if (!ev) return [];
    const result = ev.gameResult === "W" || ev.gameResult === "L" ? ev.gameResult : undefined;
    return [
      {
        gameId: ev.id,
        date: ev.gameDate,
        atVs: ev.atVs === "@" ? "@" : "vs",
        opponent: {
          id: ev.opponent.id,
          abbreviation: ev.opponent.abbreviation,
          name: ev.opponent.displayName,
          logo: ev.opponent.logo,
        },
        result,
        score: ev.score,
        stats: toStatLine(totals.names, row.stats),
      } satisfies PlayerGame,
    ];
  });
}

function mapNews(overview: RawAthleteOverview): NewsItem[] {
  return overview.news.map((n) => ({
    id: n.id,
    headline: n.headline,
    description: n.description,
    published: n.published,
    url: n.links?.web?.href,
    image: n.images[0]?.url,
  }));
}

/** ESPN's "28/2/1999" (day/month/year) to ISO "1999-02-28". */
export function parseDisplayDob(dob: string | undefined): string | undefined {
  const m = dob && /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dob);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : undefined;
}

export function mapPlayerDetail(
  bio: z.infer<typeof rawAthleteResponse>,
  overview: RawAthleteOverview,
  rosterEntry?: PlayerSummary,
): PlayerDetail {
  const a = bio.athlete;
  const splits = overview.statistics?.splits ?? [];
  const names = overview.statistics?.names ?? [];
  const split = (label: string) => {
    const s = splits.find((x) => x.displayName === label);
    return s ? toStatLine(names, s.stats) : undefined;
  };
  const team = a.team ? mapTeam(a.team) : undefined;
  return {
    ...rosterEntry,
    id: a.id,
    name: a.displayName,
    firstName: a.firstName,
    lastName: a.lastName,
    jersey: a.jersey ?? rosterEntry?.jersey,
    position: a.position?.displayName ?? rosterEntry?.position,
    headshot: a.headshot?.href ?? rosterEntry?.headshot,
    teamId: team?.id ?? rosterEntry?.teamId,
    team,
    age: a.age ?? rosterEntry?.age,
    height: a.displayHeight ?? rosterEntry?.height,
    weight: a.displayWeight ?? rosterEntry?.weight,
    birthPlace: a.displayBirthPlace ?? rosterEntry?.birthPlace,
    birthDate: parseDisplayDob(a.displayDOB),
    draft: a.displayDraft,
    debutYear: a.debutYear,
    experienceLabel: a.displayExperience,
    seasonLabel: a.statsSummary?.displayName,
    season: split("Regular Season") ?? split("Postseason"),
    career: split("Career"),
    recentGames: mapGameLog(overview),
    news: mapNews(overview),
    latestNote: overview.rotowire,
    awards: overview.awards.map((x) => ({ name: x.name, count: x.displayCount ?? "1x" })),
  };
}

function mapSide(c: RawEvent["competitions"][number]["competitors"][number]): GameSide {
  const t = mapTeam(c.team);
  const score = typeof c.score === "string" ? Number.parseFloat(c.score) : c.score?.value;
  return {
    team: { id: t.id, abbreviation: t.abbreviation, name: t.name, shortName: t.shortName, logo: t.logo },
    score: Number.isFinite(score) ? score : undefined,
    winner: c.winner,
  };
}

export function mapEvent(raw: RawEvent): Game | undefined {
  const c = raw.competitions[0];
  const home = c.competitors.find((x) => x.homeAway === "home");
  const away = c.competitors.find((x) => x.homeAway === "away");
  if (!home || !away) return undefined;
  const broadcasts = [...new Set(c.broadcasts.flatMap((b) => ("names" in b ? b.names : [b.media.shortName])))];
  const state = c.status.type.state;
  return {
    id: raw.id,
    date: raw.date,
    name: raw.name,
    state,
    statusDetail: c.status.type.shortDetail ?? c.status.type.detail ?? "",
    home: mapSide(home),
    away: mapSide(away),
    venue: c.venue?.fullName
      ? { name: c.venue.fullName, city: c.venue.address?.city ?? "", region: c.venue.address?.state }
      : undefined,
    broadcasts,
  };
}

export function mapSchedule(raw: z.infer<typeof rawScheduleResponse>): Game[] {
  return raw.events.flatMap((e) => mapEvent(e) ?? []).sort((a, b) => a.date.localeCompare(b.date));
}

export function mapStandings(raw: z.infer<typeof rawStandingsResponse>): Standings {
  return {
    conferences: raw.children.map((conf) => ({
      name: conf.name,
      rows: conf.standings.entries
        .map((e) => {
          const stat = (name: string) => e.stats.find((s) => s.name === name || s.type === name)?.displayValue ?? "";
          return {
            team: mapTeam(e.team),
            seed: Number.parseInt(stat("playoffSeed"), 10) || 0,
            wins: Number.parseInt(stat("wins"), 10) || 0,
            losses: Number.parseInt(stat("losses"), 10) || 0,
            winPercent: stat("winPercent"),
            gamesBehind: stat("gamesBehind"),
            streak: stat("streak"),
            lastTen: e.stats.find((s) => s.name === "Last Ten Games" || s.type === "lasttengames")?.displayValue ?? "",
          };
        })
        .sort((a, b) => a.seed - b.seed),
    })),
  };
}

const PHASE_START: Record<string, SeasonMilestone> = {
  preseason: "preseasonStart",
  "regular-season": "regularSeasonStart",
  "play-in-season": "playInStart",
  "post-season": "playoffsStart",
};

/** ESPN phase boundaries sit at midnight Pacific; take the Pacific calendar day. */
function pacificDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(iso));
}

export function mapSeasonDates(raw: z.infer<typeof rawSeasonResponse>): SeasonDate[] {
  const dates: SeasonDate[] = raw.types.items.flatMap((item) => {
    const milestone = PHASE_START[item.slug];
    return milestone ? [{ milestone, day: pacificDay(item.startDate) }] : [];
  });
  const post = raw.types.items.find((i) => i.slug === "post-season");
  if (post)
    dates.push({
      milestone: "seasonEnd",
      day: pacificDay(new Date(new Date(post.endDate).getTime() - 1).toISOString()),
    });
  return dates.sort((a, b) => a.day.localeCompare(b.day));
}
