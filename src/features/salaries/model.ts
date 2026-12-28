/**
 * Salary rankings: every player's salary in a season, ranked, and each team's payroll (the sum of its
 * players' salaries), ranked. Pure, unit tested in tests/unit/salaries.test.ts.
 */
/** Seasons covered, the current one included; keep in step with SEASONS in scripts/sync-salaries.mjs. */
export const SEASONS = 5;

/** One player's salary in a season, as ESPN lists it. */
export interface SalaryEntry {
  id: string;
  name: string;
  /** "G", "F", "C" (finished seasons) or ESPN's full position (the current season). */
  position?: string;
  /** ESPN team id; absent for a player paid while playing abroad. */
  team?: string;
  /** The club abroad, when there is no NBA team ("London Lions"). */
  club?: string;
  salary: number;
}

export interface RankedPlayer extends SalaryEntry {
  /** 1 is the highest paid; equal salaries share a rank. */
  rank: number;
}

export interface TeamPayroll {
  team: string;
  payroll: number;
  players: number;
  /** The team's highest-paid player. */
  top: SalaryEntry;
  rank: number;
}

export interface SeasonSalaries {
  /** The year the season ends: 2027 for 2026-27. */
  end: number;
  players: RankedPlayer[];
  teams: TeamPayroll[];
}

/** The season under way, or about to start, from July on: 2027 (2026-27) from July 2026. `today` is `YYYY-MM-DD`. */
export function currentSeasonEnd(today: string): number {
  const year = Number(today.slice(0, 4));
  return Number(today.slice(5, 7)) >= 7 ? year + 1 : year;
}

/** The seasons covered, newest first, by the year they end. */
export function salarySeasons(today: string): number[] {
  const end = currentSeasonEnd(today);
  return Array.from({ length: SEASONS }, (_, i) => end - i);
}

/** Ranks by `value`, highest first; ties share a rank and the next rank skips (1, 2, 2, 4). */
function ranked<T>(list: T[], value: (x: T) => number): (T & { rank: number })[] {
  const sorted = [...list].sort((a, b) => value(b) - value(a));
  let rank = 0;
  return sorted.map((x, i) => {
    if (i === 0 || value(x) !== value(sorted[i - 1])) rank = i + 1;
    return { ...x, rank };
  });
}

/** A season's players and teams, ranked. Players abroad count among players but in no team's payroll. */
export function rankSeason(end: number, entries: SalaryEntry[]): SeasonSalaries {
  const players = ranked(
    entries.filter((e) => e.salary > 0),
    (e) => e.salary,
  );
  const byTeam = new Map<string, RankedPlayer[]>();
  for (const p of players) if (p.team) byTeam.set(p.team, [...(byTeam.get(p.team) ?? []), p]);
  const teams = ranked(
    [...byTeam].map(([team, list]) => ({
      team,
      payroll: list.reduce((sum, p) => sum + p.salary, 0),
      players: list.length,
      top: list[0],
    })),
    (t) => t.payroll,
  );
  return { end, players, teams };
}

/** A rostered player, as the current season needs him: today's team, and his contract if ESPN has one. */
export interface RosteredPlayer {
  id: string;
  name: string;
  position?: string;
  teamId?: string;
  contract?: { salary: number; seasonYear: number };
}

/**
 * The current season: ESPN's salary list, with each player on the team he is rostered on now (trades show
 * within hours) and a roster's contract over the list's amount. A rostered player missing from the list joins
 * with his contract; a listed player on no roster (waived, still paid) counts among players but in no
 * team's payroll.
 */
export function currentSalaries(end: number, listed: SalaryEntry[], rostered: RosteredPlayer[]): SalaryEntry[] {
  const roster = new Map(rostered.map((p) => [p.id, p]));
  const contract = (p?: RosteredPlayer) =>
    p?.contract && p.contract.seasonYear === end && p.contract.salary > 0 ? p.contract.salary : undefined;
  const fromList = listed.map((e) => {
    const p = roster.get(e.id);
    return {
      ...e,
      position: p?.position ?? e.position,
      team: p?.teamId,
      club: undefined,
      salary: contract(p) ?? e.salary,
    };
  });
  const seen = new Set(listed.map((e) => e.id));
  const fromRosters = rostered.flatMap((p) => {
    const salary = contract(p);
    return !seen.has(p.id) && salary ? [{ id: p.id, name: p.name, position: p.position, team: p.teamId, salary }] : [];
  });
  return [...fromList, ...fromRosters];
}

/** One season of a player's salary, as his page shows it. */
export interface SeasonSalary {
  seasonYear: number;
  salary: number;
  /** League rank, for the seasons the salary rankings cover. */
  rank?: number;
}

/**
 * A player's salary by season, newest first, the same as the Salaries page: the seasons it covers come from
 * the salary rankings (a season he isn't ranked in is left out), older ones from his ESPN contract history,
 * leaving out seasons it has as $0 (two-way and unsigned years).
 */
export function salaryHistory(
  covered: number[],
  ranked: { end: number; salary: number; rank: number }[],
  contractHistory: { seasonYear: number; salary: number }[] = [],
): SeasonSalary[] {
  const oldest = Math.min(...covered);
  return [
    ...ranked.map((r) => ({ seasonYear: r.end, salary: r.salary, rank: r.rank })),
    ...contractHistory.filter((h) => h.seasonYear < oldest && h.salary > 0),
  ].sort((a, b) => b.seasonYear - a.seasonYear);
}
