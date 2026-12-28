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
  /** The current season only: what the contract says about next season and beyond. */
  terms?: ContractTerms;
}

/** One later season of a contract. */
export interface ContractYear {
  end: number;
  salary: number;
  option?: "player" | "team" | "mutual";
  /** Not fully guaranteed ("none" or "partial"); absent when fully guaranteed. */
  guarantee?: "none" | "partial";
}

/** A contract row from data/contracts.json (by `npm run sync:contracts`), for the current season. */
export interface Contract {
  /** ESPN player id; absent when the name couldn't be matched. */
  id?: string;
  name: string;
  /** The ESPN id of the team paying it. */
  team: string;
  salary: number;
  future?: ContractYear[];
  rookieScale?: boolean;
  twoWay?: boolean;
  /**
   * Pay for a player gone from the team (waived, so dead money, or a 10-day or two-way contract that ended),
   * which still counts on its payroll, and only there.
   */
  former?: boolean;
}

/** What the page tags a player's contract with. */
export interface ContractTerms {
  /** Next season, when the contract runs on: an option or a salary not fully guaranteed. */
  next?: ContractYear;
  /**
   * The contract ends with this season: a restricted free agent (the team can match offers, once it makes a
   * qualifying offer) for a player finishing a rookie scale contract or with three years in the league or
   * fewer, else unrestricted.
   */
  expiring?: "rfa" | "ufa";
  rookieScale?: boolean;
  twoWay?: boolean;
}

export interface RankedPlayer extends SalaryEntry {
  /** 1 is the highest paid; equal salaries share a rank. */
  rank: number;
}

export interface TeamPayroll {
  team: string;
  payroll: number;
  /** Of `payroll`, what counts for players gone from the team (dead money for those it waived). */
  deadMoney: number;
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
  /** Players on two-way contracts (the current season), which don't count toward the cap, so aren't ranked. */
  twoWay: string[];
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

/**
 * A season's players and teams, ranked. Players abroad count among players but in no team's payroll;
 * `deadMoney` (team id to what counts for players gone from it) adds to the payrolls.
 */
export function rankSeason(
  end: number,
  entries: SalaryEntry[],
  deadMoney: ReadonlyMap<string, number> = new Map(),
): SeasonSalaries {
  const players = ranked(
    entries.filter((e) => e.salary > 0),
    (e) => e.salary,
  );
  const byTeam = new Map<string, RankedPlayer[]>();
  for (const p of players) if (p.team) byTeam.set(p.team, [...(byTeam.get(p.team) ?? []), p]);
  const teams = ranked(
    [...byTeam].map(([team, list]) => ({
      team,
      payroll: list.reduce((sum, p) => sum + p.salary, 0) + (deadMoney.get(team) ?? 0),
      deadMoney: deadMoney.get(team) ?? 0,
      players: list.length,
      top: list[0],
    })),
    (t) => t.payroll,
  );
  return { end, players, teams, twoWay: entries.filter((e) => e.terms?.twoWay).map((e) => e.id) };
}

/** A rostered player, as the current season needs him: today's team, and his contract if ESPN has one. */
export interface RosteredPlayer {
  id: string;
  name: string;
  position?: string;
  teamId?: string;
  /** Completed NBA seasons. */
  experienceYears?: number;
  contract?: { salary: number; seasonYear: number };
}

/** A contract's terms for the tags, given the player's completed NBA seasons. */
export function contractTerms(c: Contract, experienceYears?: number): ContractTerms {
  const next = c.future?.[0];
  return {
    ...(next && (next.option || next.guarantee) && { next }),
    ...(!next && {
      expiring: c.rookieScale || (experienceYears !== undefined && experienceYears <= 2) ? "rfa" : "ufa",
    }),
    ...(c.rookieScale && { rookieScale: true }),
    ...(c.twoWay && { twoWay: true }),
  };
}

/** The tags a contract shows, most telling first. */
export const CONTRACT_TAGS = [
  "ufa",
  "rfa",
  "playerOption",
  "teamOption",
  "mutualOption",
  "nonGuaranteed",
  "partiallyGuaranteed",
  "rookieScale",
] as const;
export type ContractTag = (typeof CONTRACT_TAGS)[number];

/** A contract's tags: free agency next summer, or next season's option and guarantee; and a rookie scale deal. */
export function contractTags(terms?: ContractTerms): ContractTag[] {
  if (!terms) return [];
  const option = terms.next?.option;
  const tags: (ContractTag | undefined)[] = [
    terms.expiring,
    option && (`${option}Option` as const),
    terms.next?.guarantee === "none"
      ? "nonGuaranteed"
      : terms.next?.guarantee === "partial"
        ? "partiallyGuaranteed"
        : undefined,
    terms.rookieScale ? "rookieScale" : undefined,
  ];
  return tags.filter((tag): tag is ContractTag => Boolean(tag));
}

/**
 * The current season: each player on the team he is rostered on now (trades show within hours), paid what his
 * contract says. Contracts (Basketball-Reference's, see `Contract`) come first: two-way contracts don't count
 * toward the cap, so those players are left out. A player without one takes his ESPN roster contract, else
 * ESPN's salary list; a listed player on no roster (waived, still paid) counts among players but in no team's
 * payroll. Use `deadMoneyByTeam` for the pay that counts for players gone from a team.
 */
export function currentSalaries(
  end: number,
  listed: SalaryEntry[],
  rostered: RosteredPlayer[],
  contracts: Contract[] = [],
): SalaryEntry[] {
  const roster = new Map(rostered.map((p) => [p.id, p]));
  const signed = new Map<string, Contract>();
  for (const c of contracts)
    if (c.id && !c.former && (!signed.has(c.id) || roster.get(c.id)?.teamId === c.team)) signed.set(c.id, c);
  const espnContract = (p?: RosteredPlayer) =>
    p?.contract && p.contract.seasonYear === end && p.contract.salary > 0 ? p.contract.salary : undefined;

  const entry = (id: string, fallback: Omit<SalaryEntry, "id">): SalaryEntry => {
    const p = roster.get(id);
    const c = signed.get(id);
    const base = { ...fallback, id, position: p?.position ?? fallback.position, club: undefined };
    if (!c) return { ...base, team: p?.teamId, salary: espnContract(p) ?? fallback.salary };
    return {
      ...base,
      team: p?.teamId ?? c.team,
      salary: c.twoWay ? 0 : c.salary,
      terms: contractTerms(c, p?.experienceYears),
    };
  };

  const ids = new Set<string>();
  const out: SalaryEntry[] = [];
  const add = (id: string, fallback: Omit<SalaryEntry, "id">) => {
    if (ids.has(id)) return;
    ids.add(id);
    out.push(entry(id, fallback));
  };
  for (const e of listed) add(e.id, e);
  for (const p of rostered)
    if (signed.has(p.id) || espnContract(p))
      add(p.id, { name: p.name, position: p.position, team: p.teamId, salary: 0 });
  // Signed before ESPN's rosters show it.
  for (const [id, c] of signed) add(id, { name: c.name, team: c.team, salary: c.salary });
  return out;
}

/** The pay each team (by ESPN id) still counts for players gone from it. */
export function deadMoneyByTeam(contracts: Contract[]): Map<string, number> {
  const dead = new Map<string, number>();
  for (const c of contracts) if (c.former) dead.set(c.team, (dead.get(c.team) ?? 0) + c.salary);
  return dead;
}

/** A season's salary cap lines, as the NBA announces them. */
export interface CapLevels {
  minimum: number;
  cap: number;
  tax: number;
  firstApron: number;
  secondApron: number;
}

/** The lines, lowest first. */
export const CAP_LINES = ["minimum", "cap", "tax", "firstApron", "secondApron"] as const;
export type CapLine = (typeof CAP_LINES)[number];

/**
 * Where a payroll sits against the lines: the highest line it's over ("minimum" means between the minimum
 * team salary and the cap, so with cap space; undefined means under the minimum), and the next line up with
 * how far off it is.
 */
export interface CapPosition {
  over?: CapLine;
  next?: { line: CapLine; by: number };
}

export function capPosition(payroll: number, levels: CapLevels): CapPosition {
  const over = CAP_LINES.findLast((line) => payroll >= levels[line]);
  const nextLine = CAP_LINES.find((line) => payroll < levels[line]);
  return {
    ...(over && { over }),
    ...(nextLine && { next: { line: nextLine, by: levels[nextLine] - payroll } }),
  };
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
