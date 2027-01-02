/**
 * Pure functions mapping validated ESPN JSON into NBA domain types.
 * Kept free of I/O so they can be unit tested against saved fixtures.
 */
import type {
  CareerHigh,
  CareerHighs,
  CareerStats,
  HighStat,
  TeamCareer,
  BoxLine,
  BoxPlayer,
  BoxScore,
  BoxTeam,
  Contract,
  DraftInfo,
  SeasonDate,
  SeasonMilestone,
  Game,
  GameClock,
  GameSide,
  HeadCoach,
  LiveGame,
  LivePlayerLine,
  LiveSide,
  NewsItem,
  PlayerDetail,
  PlayerGame,
  PlayerSummary,
  SeasonRow,
  SplitRow,
  Standings,
  StatLine,
  Team,
  TeamDetail,
  TeamRank,
  WinLoss,
  Transaction,
} from "@/lib/nba/types";
import { seasonLabel } from "@/lib/format";
import type { z } from "zod";
import { withPlays } from "./plays";
import { rawEvent } from "./schemas";
import type {
  RawAthleteGameLog,
  RawGameSummary,
  RawLiveSummary,
  RawAthleteOverview,
  RawAthleteSplits,
  RawAthleteStats,
  RawEvent,
  RawRosterAthlete,
  RawTeamBase,
  rawAthleteResponse,
  rawDivisionStandingsResponse,
  rawGameClock,
  rawGameTeams,
  rawRosterResponse,
  rawScheduleResponse,
  rawSeasonResponse,
  rawStandingsResponse,
  rawTeamResponse,
  rawTeamsResponse,
  rawTransactionsResponse,
} from "./schemas";
import { dateTimeFormat } from "@/lib/intl";

function pickLogo(raw: RawTeamBase, dark = false): string | undefined {
  if (raw.logo) return raw.logo;
  const logos = raw.logos ?? [];
  const wanted = logos.find(
    (l) => l.rel.includes("default") === !dark && l.rel.includes("dark") === dark && !l.rel.includes("scoreboard"),
  );
  return (wanted ?? logos[0])?.href;
}

/** Small words that stay lowercase inside a name ("Palace of Auburn Hills"). */
const NAME_PARTICLES = new Set(["of", "the", "at", "and", "on", "in", "de", "del", "la", "le"]);

/**
 * A venue's name as it is written: ESPN sends some names that start with a brand in lowercase
 * ("crypto.com Arena"). Each word that starts with a lowercase letter is capitalized ("Crypto.com Arena"),
 * except small words inside the name and words with capitals of their own ("iPhone").
 */
export function venueName(name: string): string {
  return name
    .trim()
    .split(/(\s+)/)
    .map((word, i) => {
      if (!/^[a-z]/.test(word) || /[A-Z]/.test(word)) return word;
      if (i > 0 && NAME_PARTICLES.has(word)) return word;
      return word[0].toUpperCase() + word.slice(1);
    })
    .join("");
}

function mapVenue(
  raw: { fullName?: string; address?: { city?: string; state?: string } } | undefined,
): { name: string; city: string; region?: string } | undefined {
  if (!raw?.fullName) return undefined;
  return { name: venueName(raw.fullName), city: raw.address?.city ?? "", region: raw.address?.state };
}

function mapTeam(raw: RawTeamBase): Team {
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
    venue: mapVenue(venue),
    record: overall ? { overall, home: byType("home"), road: byType("road") } : undefined,
  };
}

function mapContract(raw: RawRosterAthlete): Contract | undefined {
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

function mapRosterAthlete(raw: RawRosterAthlete, teamId: string): PlayerSummary {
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
    birthDate: raw.dateOfBirth?.slice(0, 10),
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

export function mapHeadCoach(raw: z.infer<typeof rawRosterResponse>): HeadCoach | undefined {
  const c = raw.coach[0];
  return c && { id: c.id, name: `${c.firstName} ${c.lastName}`.trim(), experience: c.experience };
}

/** ESPN stat names (they differ between endpoints) to StatLine keys. */
const STAT_KEYS: Record<string, keyof StatLine> = {
  gamesPlayed: "gamesPlayed",
  gamesStarted: "gamesStarted",
  avgMinutes: "minutes",
  minutes: "minutes",
  avgPoints: "points",
  points: "points",
  avgRebounds: "rebounds",
  totalRebounds: "rebounds",
  avgOffensiveRebounds: "offensiveRebounds",
  offensiveRebounds: "offensiveRebounds",
  avgDefensiveRebounds: "defensiveRebounds",
  defensiveRebounds: "defensiveRebounds",
  avgAssists: "assists",
  assists: "assists",
  avgSteals: "steals",
  steals: "steals",
  avgBlocks: "blocks",
  blocks: "blocks",
  avgTurnovers: "turnovers",
  turnovers: "turnovers",
  avgFouls: "fouls",
  fouls: "fouls",
  fieldGoalPct: "fieldGoalPct",
  threePointPct: "threePointPct",
  threePointFieldGoalPct: "threePointPct",
  freeThrowPct: "freeThrowPct",
  "avgFieldGoalsMade-avgFieldGoalsAttempted": "fieldGoals",
  "fieldGoalsMade-fieldGoalsAttempted": "fieldGoals",
  "avgThreePointFieldGoalsMade-avgThreePointFieldGoalsAttempted": "threePointers",
  "threePointFieldGoalsMade-threePointFieldGoalsAttempted": "threePointers",
  "avgFreeThrowsMade-avgFreeThrowsAttempted": "freeThrows",
  "freeThrowsMade-freeThrowsAttempted": "freeThrows",
  "Free Throws Made-Attempted Per Game": "freeThrows",
  doubleDouble: "doubleDoubles",
  tripleDouble: "tripleDoubles",
  assistTurnoverRatio: "assistTurnoverRatio",
  technicalFouls: "technicalFouls",
  flagrantFouls: "flagrantFouls",
  ejections: "ejections",
};

/** Zips ESPN's parallel `names` / `stats` arrays into a StatLine. */
function toStatLine(names: string[], values: string[]): StatLine {
  const line: StatLine = {};
  names.forEach((name, i) => {
    const key = STAT_KEYS[name];
    const value = values[i];
    if (key && value !== undefined) line[key] = value;
  });
  return line;
}

/**
 * ESPN lists the All-Star games among a player's regular-season games ("NBA All-Star - Semifinals First team to
 * 40 points wins - Untimed"); they are exhibitions, never in his stats, so they are left out.
 */
const ALL_STAR = /all-star/i;

/**
 * A season's games, newest first (this season's unless the log was read for another). Regular season or playoffs
 * win over preseason. All-Star games are left out; the NBA Cup final stays, marked by its note.
 */
export function mapGameLog(raw: RawAthleteGameLog, only?: RegExp): PlayerGame[] {
  const withGames = raw.seasonTypes.filter((t) => t.categories.some((c) => c.events.length > 0));
  const seasonType = only
    ? withGames.find((t) => only.test(t.displayName))
    : (withGames.find((t) => !/preseason/i.test(t.displayName)) ?? withGames[0]);
  if (!seasonType) return [];
  return seasonType.categories
    .flatMap((c) => c.events)
    .flatMap((row) => {
      const ev = raw.events[row.eventId];
      if (!ev || (ev.eventNote && ALL_STAR.test(ev.eventNote))) return [];
      const result = ev.gameResult === "W" || ev.gameResult === "L" ? ev.gameResult : undefined;
      return [
        {
          gameId: ev.id,
          date: ev.gameDate,
          atVs: ev.atVs === "@" ? "@" : "vs",
          opponent: {
            id: ev.opponent.id,
            abbreviation: ev.opponent.abbreviation ?? ev.opponent.displayName,
            name: ev.opponent.displayName,
            logo: ev.opponent.logo,
          },
          result,
          score: ev.score,
          ...(ev.eventNote && { note: ev.eventNote }),
          stats: toStatLine(raw.names, row.stats),
        } satisfies PlayerGame,
      ];
    })
    .sort((x, y) => y.date.localeCompare(x.date));
}

type SeasonStatRow = RawAthleteStats["categories"][number]["statistics"][number];

/** The row covering a whole season: the combined row when split between teams, else the only one. */
function wholeSeason(rows: SeasonStatRow[], year: number): SeasonStatRow | undefined {
  const inYear = rows.filter((r) => r.season.year === year);
  return inYear.find((r) => !r.teamId) ?? (inYear.length === 1 ? inYear[0] : undefined);
}

export function mapSeasons(raw: RawAthleteStats): SeasonRow[] {
  const averages = raw.categories.find((c) => c.name === "averages");
  if (!averages) return [];
  return averages.statistics.map((r) => {
    const team = r.teamId ? raw.teams[r.teamSlug ?? ""] : undefined;
    return {
      // ESPN names some old seasons by end year only ("1993"); always say "1992-93".
      season: seasonLabel(r.season.year),
      seasonYear: r.season.year,
      team: r.teamId
        ? { id: r.teamId, abbreviation: team?.abbreviation ?? "", ...(team?.displayName && { name: team.displayName }) }
        : undefined,
      stats: toStatLine(averages.names, r.stats),
    };
  });
}

/** One season's regular-season totals (season end year), e.g. to see where a career stood before it. */
export function seasonTotals(raw: RawAthleteStats, year: number): StatLine | undefined {
  const line = (name: string) => {
    const category = raw.categories.find((c) => c.name === name);
    const row = category && wholeSeason(category.statistics, year);
    return category && row ? toStatLine(category.names, row.stats) : undefined;
  };
  const totals = line("totals");
  return totals && { ...totals, ...line("miscellaneous") };
}

/**
 * Each season's regular-season totals with its games played, oldest first: the whole season's row (the
 * combined one when he was traded). Seasons ESPN has no numbers for (before about 1980) aren't there.
 */
export function mapSeasonTotals(raw: RawAthleteStats): { seasonYear: number; stats: StatLine }[] {
  const years = [...new Set(raw.categories.flatMap((c) => c.statistics.map((r) => r.season.year)))].sort(
    (a, b) => a - b,
  );
  return years.flatMap((year) => {
    const totals = seasonTotals(raw, year);
    const averages = raw.categories.find((c) => c.name === "averages");
    const row = averages && wholeSeason(averages.statistics, year);
    const gamesPlayed = row && averages ? toStatLine(averages.names, row.stats).gamesPlayed : undefined;
    return totals ? [{ seasonYear: year, stats: { ...totals, gamesPlayed } }] : [];
  });
}

/** Career regular-season averages and totals (totals include double-doubles, technicals and the like). */
export function mapCareer(raw: RawAthleteStats): { averages?: StatLine; totals?: StatLine } {
  const line = (name: string) => {
    const category = raw.categories.find((c) => c.name === name);
    return category?.totals.length ? toStatLine(category.names, category.totals) : undefined;
  };
  const averages = line("averages");
  const totals = line("totals");
  const misc = line("miscellaneous");
  return {
    averages,
    totals: totals && { gamesPlayed: averages?.gamesPlayed, ...totals, ...misc, assistTurnoverRatio: undefined },
  };
}

/** Career regular-season and playoff lines, and the regular seasons franchise by franchise. */
export function mapCareerStats(regular?: RawAthleteStats, playoffs?: RawAthleteStats): CareerStats {
  const line = (raw?: RawAthleteStats) => {
    const { averages, totals } = raw ? mapCareer(raw) : {};
    return averages && totals && Number(averages.gamesPlayed) > 0 ? { averages, totals } : undefined;
  };
  // With no playoff games, ESPN answers the playoff request with his regular season.
  const inPlayoffs = playoffs?.categories.some((c) => /postseason/i.test(c.displayName ?? ""));
  return {
    regular: line(regular),
    playoffs: inPlayoffs ? line(playoffs) : undefined,
    byTeam: regular ? careerByTeam(regular) : [],
  };
}

const one = (n: number) => n.toFixed(1);
const pct = (made: number, attempted: number) => (attempted > 0 ? one((100 * made) / attempted) : undefined);

/**
 * Regular seasons summed by franchise from ESPN's season rows (a traded season has a row per team): totals, and
 * averages worked out from them, with shooting percentages from makes and attempts. ESPN's totals have no minutes,
 * so minutes are each season's average times its games.
 */
function careerByTeam(raw: RawAthleteStats): TeamCareer[] {
  const averages = raw.categories.find((c) => c.name === "averages");
  const totals = raw.categories.find((c) => c.name === "totals");
  if (!averages || !totals) return [];
  const at = (names: string[], stats: string[], name: string) => {
    const i = names.indexOf(name);
    return i < 0 ? 0 : Number((stats[i] ?? "").replaceAll(",", "")) || 0;
  };
  const pair = (names: string[], stats: string[], name: string): [number, number] => {
    const [made, attempted] = (stats[names.indexOf(name)] ?? "")
      .split("-")
      .map((x) => Number(x.replaceAll(",", "")) || 0);
    return [made ?? 0, attempted ?? 0];
  };
  const teams = new Map<string, { names: string[]; seasons: Set<number>; sum: Record<string, number> }>();
  for (const row of averages.statistics) {
    if (!row.teamId) continue;
    const total = totals.statistics.find((t) => t.teamId === row.teamId && t.season.year === row.season.year);
    if (!total) continue;
    const team = teams.get(row.teamId) ?? { names: [], seasons: new Set<number>(), sum: {} };
    teams.set(row.teamId, team);
    const name = raw.teams[row.teamSlug ?? ""]?.displayName;
    if (name && !team.names.includes(name)) team.names.push(name);
    team.seasons.add(row.season.year);
    const gp = at(averages.names, row.stats, "gamesPlayed");
    const add = (key: string, n: number) => (team.sum[key] = (team.sum[key] ?? 0) + n);
    add("gp", gp);
    add("gs", at(averages.names, row.stats, "gamesStarted"));
    add("min", at(averages.names, row.stats, "avgMinutes") * gp);
    const [fgm, fga] = pair(totals.names, total.stats, "fieldGoalsMade-fieldGoalsAttempted");
    const [tpm, tpa] = pair(totals.names, total.stats, "threePointFieldGoalsMade-threePointFieldGoalsAttempted");
    const [ftm, fta] = pair(totals.names, total.stats, "freeThrowsMade-freeThrowsAttempted");
    Object.entries({ fgm, fga, tpm, tpa, ftm, fta }).forEach(([k, n]) => add(k, n));
    for (const [key, name] of [
      ["pts", "points"],
      ["reb", "totalRebounds"],
      ["ast", "assists"],
      ["stl", "steals"],
      ["blk", "blocks"],
      ["tov", "turnovers"],
    ])
      add(key, at(totals.names, total.stats, name));
  }
  return [...teams.entries()]
    .filter(([, t]) => (t.sum.gp ?? 0) > 0)
    .map(([teamId, t]) => {
      const n = t.sum;
      const per = (key: string) => one(n[key] / n.gp);
      const years = [...t.seasons].sort((a, b) => a - b);
      return {
        teamId,
        names: t.names,
        firstSeason: years[0],
        lastSeason: years.at(-1)!,
        seasons: years.length,
        averages: {
          gamesPlayed: String(n.gp),
          gamesStarted: String(n.gs),
          minutes: per("min"),
          points: per("pts"),
          rebounds: per("reb"),
          assists: per("ast"),
          steals: per("stl"),
          blocks: per("blk"),
          turnovers: per("tov"),
          fieldGoalPct: pct(n.fgm, n.fga),
          threePointPct: pct(n.tpm, n.tpa),
          freeThrowPct: pct(n.ftm, n.fta),
        },
        totals: {
          gamesPlayed: String(n.gp),
          points: String(n.pts),
          rebounds: String(n.reb),
          assists: String(n.ast),
          steals: String(n.stl),
          blocks: String(n.blk),
          fieldGoals: `${n.fgm}-${n.fga}`,
          threePointers: `${n.tpm}-${n.tpa}`,
          freeThrows: `${n.ftm}-${n.fta}`,
        },
      } satisfies TeamCareer;
    })
    .sort((a, b) => a.firstSeason - b.firstSeason);
}

const HIGH_STATS: HighStat[] = ["points", "rebounds", "assists", "steals", "blocks", "threesMade"];

/** A game's number for a career high: "threesMade" from the made-attempted threes. */
function highValue(stats: StatLine, stat: HighStat): number | undefined {
  const text = stat === "threesMade" ? stats.threePointers?.split("-")[0] : stats[stat];
  const n = Number(text);
  return text !== undefined && text !== "" && Number.isFinite(n) ? n : undefined;
}

/**
 * Career highs from his game logs, season by season: regular season and playoffs apart (play-in and preseason
 * games don't count). Ties keep the most recent game, with how many games reached the value.
 */
export function mapCareerHighs(logs: { seasonYear: number; raw: RawAthleteGameLog }[]): CareerHighs {
  const games = (only: RegExp) =>
    logs.flatMap(({ seasonYear, raw }) => mapGameLog(raw, only).map((g) => ({ ...g, seasonYear })));
  const highs = (list: ReturnType<typeof games>): CareerHigh[] =>
    HIGH_STATS.flatMap((stat) => {
      let best: CareerHigh | undefined;
      for (const game of list) {
        const value = highValue(game.stats, stat);
        if (value === undefined) continue;
        if (!best || value > best.value) best = { stat, value, times: 1, game };
        else if (value === best.value) {
          best.times++;
          if (game.date > best.game.date) best.game = game;
        }
      }
      return best && best.value > 0 ? [best] : [];
    });
  return { regular: highs(games(/regular season/i)), playoffs: highs(games(/postseason/i)) };
}

/** Career highs of several stretches (one per season) as one: the best value, its games counted together. */
export function combineHighs(parts: CareerHighs[]): CareerHighs {
  const merge = (lists: CareerHigh[][]): CareerHigh[] =>
    HIGH_STATS.flatMap((stat) => {
      const all = lists.flatMap((l) => l.filter((h) => h.stat === stat));
      const value = Math.max(...all.map((h) => h.value));
      const best = all.filter((h) => h.value === value);
      if (!best.length) return [];
      const latest = best.reduce((a, b) => (b.game.date > a.game.date ? b : a));
      return [{ ...latest, times: best.reduce((n, h) => n + h.times, 0) }];
    });
  return { regular: merge(parts.map((p) => p.regular)), playoffs: merge(parts.map((p) => p.playoffs)) };
}

/** Extra numbers for one season (shooting made-attempted, starts, double-doubles) to merge into the summary. */
function seasonExtras(raw: RawAthleteStats, year: number): StatLine {
  const line: StatLine = {};
  for (const name of ["averages", "miscellaneous"]) {
    const category = raw.categories.find((c) => c.name === name);
    const row = category && wholeSeason(category.statistics, year);
    if (category && row) Object.assign(line, toStatLine(category.names, row.stats));
  }
  return line;
}

const MONTH_KEYS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

const ALL_STAR_KEYS: Record<string, string> = { "pre all-star": "preAllStar", "post all-star": "postAllStar" };

function splitKey(
  category: string,
  label: string,
  teamIdByName: Map<string, string>,
): Pick<SplitRow, "group" | "key"> | undefined {
  const lower = label.toLowerCase();
  switch (category) {
    case "split":
      return lower === "home" || lower === "road" ? { group: "venue", key: lower } : undefined;
    case "byResult":
      return lower === "wins" || lower === "losses" ? { group: "result", key: lower } : undefined;
    case "byMonth": {
      const key = MONTH_KEYS.includes(lower) ? lower : ALL_STAR_KEYS[lower];
      return key ? { group: "month", key } : undefined;
    }
    case "byOpponent": {
      const id = teamIdByName.get(label);
      return id ? { group: "opponent", key: id } : undefined;
    }
    default:
      return undefined;
  }
}

/** Home/road, wins/losses, month and opponent splits. `teams` resolves opponent names to ids. */
export function mapSplits(raw: RawAthleteSplits, teams: Pick<Team, "id" | "name">[]): SplitRow[] {
  const teamIdByName = new Map(teams.map((t) => [t.name, t.id]));
  return raw.splitCategories.flatMap((category) =>
    category.splits.flatMap((split) => {
      const row = splitKey(category.name, split.displayName, teamIdByName);
      return row ? [{ ...row, label: split.displayName, stats: toStatLine(raw.names, split.stats) }] : [];
    }),
  );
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
function parseDisplayDob(dob: string | undefined): string | undefined {
  const m = dob && /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dob);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : undefined;
}

/** ESPN's "2009: Rd 1, Pk 7 (GS)". ESPN leaves the line out for undrafted players. */
export function parseDraft(display: string | undefined): DraftInfo {
  if (!display) return { kind: "undrafted" };
  const m = /^(\d{4}): Rd (\d+), Pk (\d+) \(([A-Z]+)\)$/.exec(display.trim());
  return m
    ? { kind: "pick", year: Number(m[1]), round: Number(m[2]), pick: Number(m[3]), team: m[4] }
    : { kind: "other", text: display };
}

export interface PlayerSources {
  bio: z.infer<typeof rawAthleteResponse>;
  overview: RawAthleteOverview;
  /** The endpoints below are optional extras: the page still works if one of them fails. */
  gameLog?: RawAthleteGameLog;
  stats?: RawAthleteStats;
  splits?: RawAthleteSplits;
  teams?: Team[];
  /** Contract and bio extras (college, injuries) only appear on the team roster. */
  rosterEntry?: PlayerSummary;
}

export function mapPlayerDetail({
  bio,
  overview,
  gameLog,
  stats,
  splits,
  teams = [],
  rosterEntry,
}: PlayerSources): PlayerDetail {
  const a = bio.athlete;
  const summaries = overview.statistics?.splits ?? [];
  const names = overview.statistics?.names ?? [];
  const split = (label: string) => {
    const s = summaries.find((x) => x.displayName === label);
    return s ? toStatLine(names, s.stats) : undefined;
  };
  const team = a.team ? mapTeam(a.team) : undefined;
  const seasons = stats ? mapSeasons(stats) : [];
  const career = stats ? mapCareer(stats) : {};
  // Only enrich the summary when the stats endpoint's latest season is the one the summary covers.
  const latest = seasons.at(-1);
  const seasonLabel = a.statsSummary?.displayName;
  const summary = split("Regular Season") ?? split("Postseason");
  const extras =
    stats && latest && seasonLabel?.startsWith(latest.season) && /regular/i.test(seasonLabel)
      ? seasonExtras(stats, latest.seasonYear)
      : {};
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
    deathDate: parseDisplayDob(a.displayDOD),
    citizenship: a.citizenship,
    draft: parseDraft(a.displayDraft),
    debutYear: a.debutYear,
    experienceLabel: a.displayExperience,
    seasonLabel,
    season: summary && { ...extras, ...summary },
    career: split("Career"),
    active: a.active ?? Boolean(team),
    careerAverages: career.averages,
    careerTotals: career.totals,
    recentGames: gameLog ? mapGameLog(gameLog) : [],
    seasons,
    splits: splits ? mapSplits(splits, teams) : [],
    news: mapNews(overview),
    // Retired players get an empty note.
    latestNote: overview.rotowire?.headline
      ? { headline: overview.rotowire.headline, story: overview.rotowire.story }
      : undefined,
    awards: overview.awards.map((x) => ({
      name: x.name,
      seasons: x.seasons
        .map(Number)
        .filter(Number.isInteger)
        .sort((a, b) => a - b),
    })),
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

function mapEvent(raw: RawEvent): Game | undefined {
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
    period: c.status.period || undefined,
    clock: c.status.displayClock,
    home: mapSide(home),
    away: mapSide(away),
    venue: mapVenue(c.venue),
    neutralSite: c.neutralSite,
    note: c.notes.find((n) => n.headline)?.headline,
    broadcasts,
  };
}

/**
 * A game from its `/summary` header, the way a schedule lists it (without broadcasts), or null when the header
 * lacks something: for games no current schedule has, such as an earlier season's.
 */
export function mapGameFromSummary(gameId: string, raw: z.infer<typeof rawGameTeams>): Game | null {
  const competition = raw.header.competitions[0];
  const parsed = rawEvent.safeParse({
    id: gameId,
    date: competition.date,
    name: "",
    competitions: [{ ...competition, venue: raw.gameInfo?.venue, broadcasts: [] }],
  });
  if (!parsed.success) return null;
  const game = mapEvent(parsed.data);
  return game ? { ...game, name: `${game.away.team.name} at ${game.home.team.name}` } : null;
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

/**
 * Conference and division rank for every team. The conference rank is the playoff seed; within a division,
 * teams are ordered by seed, which already applies the NBA's tiebreakers.
 */
export function mapTeamRanks(raw: z.infer<typeof rawDivisionStandingsResponse>): Record<string, TeamRank> {
  const ranks: Record<string, TeamRank> = {};
  for (const conf of raw.children) {
    const conference = conf.abbreviation.toLowerCase().startsWith("w") ? "west" : "east";
    for (const division of conf.children) {
      const seeded = division.standings.entries
        .map((e) => ({
          id: e.team.id,
          seed: Number.parseInt(e.stats.find((s) => s.name === "playoffSeed")?.displayValue ?? "", 10) || 99,
        }))
        .sort((a, b) => a.seed - b.seed);
      seeded.forEach((team, i) => {
        ranks[team.id] = { conference, conferenceRank: team.seed, division: division.name, divisionRank: i + 1 };
      });
    }
  }
  return ranks;
}

const PHASE_START: Record<string, SeasonMilestone> = {
  preseason: "preseasonStart",
  "regular-season": "regularSeasonStart",
  "play-in-season": "playInStart",
  "post-season": "playoffsStart",
};

/** ESPN phase boundaries sit at midnight Pacific; take the Pacific calendar day. */
function pacificDay(iso: string): string {
  return dateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(iso));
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

const int = (v: string | undefined) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) ? n : 0;
};
/** A whole number, or undefined when ESPN leaves it out. */
const optionalInt = (v: string | undefined): number | undefined =>
  v && /^-?\d+$/.test(v.trim()) ? Number(v) : undefined;

/** "28-83" to [28, 83]. */
const madeAttempted = (v: string | undefined): [number, number] => {
  const [made, attempted] = (v ?? "").split("-");
  return [int(made), int(attempted)];
};

function boxLine(read: (key: string) => string | undefined, points: number): BoxLine {
  const [fgm, fga] = madeAttempted(read("fieldGoalsMade-fieldGoalsAttempted"));
  const [tpm, tpa] = madeAttempted(read("threePointFieldGoalsMade-threePointFieldGoalsAttempted"));
  const [ftm, fta] = madeAttempted(read("freeThrowsMade-freeThrowsAttempted"));
  const oreb = int(read("offensiveRebounds"));
  const dreb = int(read("defensiveRebounds"));
  return {
    pts: points,
    fgm,
    fga,
    tpm,
    tpa,
    ftm,
    fta,
    oreb,
    dreb,
    reb: int(read("totalRebounds") ?? read("rebounds")) || oreb + dreb,
    ast: int(read("assists")),
    stl: int(read("steals")),
    blk: int(read("blocks")),
    // Team turnovers (shot clock violations and the like) count toward possessions too.
    tov: int(read("totalTurnovers") ?? read("turnovers")),
    pf: int(read("fouls")),
  };
}

/**
 * A finished game's box score, or undefined if the game isn't over (or ESPN has no box score for it).
 * Players who didn't play are left out.
 */
export function mapBoxScore(gameId: string, raw: RawGameSummary): BoxScore | undefined {
  const competition = raw.header.competitions[0];
  const type = raw.header.season.type;
  if (!competition.status.type.completed || (type !== 2 && type !== 3) || !raw.boxscore) return undefined;
  const teams = raw.boxscore.teams.map((t): BoxTeam | undefined => {
    const side = competition.competitors.find((c) => c.id === t.team.id);
    const group = raw.boxscore?.players.find((p) => p.team.id === t.team.id)?.statistics[0];
    if (!side || !group) return undefined;
    const stats = new Map(t.statistics.map((s) => [s.name, s.displayValue]));
    const players = group.athletes
      .filter((a) => !a.didNotPlay && a.stats.length === group.keys.length)
      .map((a): BoxPlayer => {
        const read = (key: string) => a.stats[group.keys.indexOf(key)];
        return {
          id: a.athlete.id,
          name: a.athlete.displayName,
          starter: a.starter,
          min: int(read("minutes")),
          pm: int(read("plusMinus")),
          ...boxLine(read, int(read("points"))),
        };
      })
      .filter((p) => p.min > 0 || p.fga > 0 || p.fta > 0 || p.reb > 0);
    return {
      id: t.team.id,
      abbreviation: t.team.abbreviation,
      home: side.homeAway === "home",
      min: players.reduce((sum, p) => sum + p.min, 0),
      players,
      ...boxLine((key) => stats.get(key), int(side.score)),
      paintPts: optionalInt(stats.get("pointsInPaint")),
      fastBreakPts: optionalInt(stats.get("fastBreakPoints")),
    };
  });
  const [a, b] = teams;
  if (teams.length !== 2 || !a || !b) return undefined;
  // ESPN's "turnoverPoints" on a team is what it conceded off its own turnovers: the other side's points.
  const conceded = raw.boxscore.teams.map((t) =>
    optionalInt(t.statistics.find((s) => s.name === "turnoverPoints")?.displayValue),
  );
  a.ptsOffTov = conceded[1];
  b.ptsOffTov = conceded[0];
  return withPlays(
    { gameId, date: competition.date, season: raw.header.season.year, seasonType: type, teams: [a, b] },
    raw.plays,
  );
}

/** Transactions newest first, dated by the day (ESPN stamps them at midnight Pacific, in UTC). */
export function mapTransactions(raw: z.infer<typeof rawTransactionsResponse>): Transaction[] {
  return raw.transactions
    .map((t) => ({ date: t.date.slice(0, 10), teamId: t.team?.id, note: t.description.trim() }))
    .filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.date) && t.note)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * A game as it stands, from its summary: status, period and clock, each side's score by period, every player's
 * line so far and the plays. ESPN's header can be ahead of its play-by-play by a play or two; the header's score
 * and clock are the ones shown.
 */
export function mapLiveGame(gameId: string, raw: RawLiveSummary): LiveGame | undefined {
  const competition = raw.header.competitions[0];
  const { status } = competition;
  const sides = competition.competitors.map((c): LiveSide => {
    const group = raw.boxscore?.players.find((p) => p.team.id === c.id)?.statistics[0];
    const players = (group?.athletes ?? [])
      .filter((a) => !a.didNotPlay && a.stats.length === group!.keys.length)
      .map((a): LivePlayerLine => {
        const read = (key: string) => a.stats[group!.keys.indexOf(key)];
        return {
          id: a.athlete.id,
          name: a.athlete.displayName,
          jersey: a.athlete.jersey,
          position: a.athlete.position?.abbreviation,
          headshot: a.athlete.headshot?.href,
          starter: a.starter,
          min: int(read("minutes")),
          pm: int(read("plusMinus")),
          ...boxLine(read, int(read("points"))),
        };
      });
    return {
      teamId: c.id,
      abbreviation: c.team.abbreviation ?? "",
      name: c.team.displayName ?? "",
      home: c.homeAway === "home",
      score: int(c.score),
      ...(status.type.state === "post" && c.winner !== undefined && { winner: c.winner }),
      periods: c.linescores.map((l) => int(l.displayValue)),
      players,
    };
  });
  const home = sides.find((s) => s.home);
  const away = sides.find((s) => !s.home);
  if (!home || !away) return undefined;
  const state = status.type.state;
  // A finished game's header has no period: the periods played are the line score's (or the last play's).
  const period =
    state === "pre"
      ? undefined
      : status.period || Math.max(home.periods.length, away.periods.length) || raw.plays.at(-1)?.period.number;
  const clock = state === "pre" ? undefined : status.displayClock;
  const betweenPeriods =
    state === "in" &&
    (/END_PERIOD|HALFTIME/.test(status.type.name) || /^end of|halftime/i.test(status.type.detail) || clock === "0.0");
  // When it ended: ESPN's "End Game" play, else the last play of a game called final.
  const end =
    state === "post"
      ? (raw.plays.findLast((p) => /^end game$/i.test(p.type.text.trim())) ?? raw.plays.at(-1))
      : undefined;
  const endedAt =
    end?.wallclock && !Number.isNaN(Date.parse(end.wallclock)) ? new Date(end.wallclock).toISOString() : undefined;
  return {
    id: gameId,
    state,
    statusDetail: status.type.detail,
    period,
    clock,
    betweenPeriods,
    ...(endedAt && { endedAt }),
    home,
    away,
    plays: raw.plays.map((p) => ({
      period: p.period.number,
      clock: p.clock.displayValue,
      homeScore: p.homeScore,
      awayScore: p.awayScore,
      teamId: p.team?.id,
      type: p.type.text.replace(/\s+/g, " ").trim(),
      text: p.text,
      scoring: p.scoringPlay,
      points: p.scoreValue,
      playerIds: p.participants.map((x) => x.athlete.id),
    })),
  };
}

/** ESPN's words for a game that won't be played at its time, in a status's name or detail. */
const CALLED_OFF = /postpone|cancel/i;

/** When a game starts and ends, from its schedule entry (which has no end time). */
export function scheduledClock(game: Game): GameClock {
  return {
    id: game.id,
    date: game.date,
    state: game.state,
    period: game.period,
    calledOff: CALLED_OFF.test(game.statusDetail),
  };
}

/** When a game starts and ends, from its `/summary`: once final, its last play's wall clock time is the end. */
export function mapGameClock(gameId: string, raw: z.infer<typeof rawGameClock>): GameClock {
  const c = raw.header.competitions[0];
  const { type } = c.status;
  const calledOff = CALLED_OFF.test(type.name) || CALLED_OFF.test(type.detail);
  const endedAt =
    type.state === "post" && type.completed && !calledOff
      ? raw.plays.findLast((p) => p.wallclock)?.wallclock
      : undefined;
  return {
    id: gameId,
    date: c.date,
    state: type.state,
    period: c.status.period || undefined,
    calledOff,
    ...(endedAt && { endedAt }),
  };
}
