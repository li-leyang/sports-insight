/**
 * Salaries for the seasons covered, from ESPN's salary lists saved in data/salaries (by `npm run
 * sync:salaries`). The current season counts contracts as the cap does, from Basketball-Reference's team
 * payrolls in data/contracts.json (by `npm run sync:contracts`), and follows ESPN's team rosters, so trades and
 * signings show at once. Rankings are worked out once per season and cached, so pages read them at once.
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { dataset } from "@/lib/datasets";
import { getAllPlayersFetched } from "@/lib/espn/client";
import { dayInNote } from "@/lib/freshness";
import capData from "../../../data/cap-levels.json";
import contractsData from "../../../data/contracts.json";
import {
  type CapLevels,
  capPosition,
  type CapPosition,
  type Contract,
  contractsIn,
  currentSalaries,
  deadMoneyByTeam,
  currentSeasonEnd,
  rankSeason,
  type RankedPlayer,
  type SalaryEntry,
  type SalarySources,
  salarySeasons,
  type SeasonSalaries,
  type TeamPayroll,
} from "./model";

/** ESPN's salary list writes positions as letters; the rest of the app uses ESPN's names. */
const POSITIONS: Record<string, string> = {
  G: "Guard",
  F: "Forward",
  C: "Center",
  PG: "Point Guard",
  SG: "Shooting Guard",
  SF: "Small Forward",
  PF: "Power Forward",
};

const money = z.number().int().nonnegative();
const contractsSchema = z.object({
  season: z.string().regex(/^\d{4}-\d{2}$/),
  players: z.array(
    z.object({
      id: z.string().regex(/^\d+$/).optional(),
      name: z.string().min(1),
      team: z.string().regex(/^\d+$/),
      salary: money,
      future: z
        .array(
          z.object({
            end: z.number().int(),
            salary: money,
            option: z.enum(["player", "team", "mutual"]).optional(),
            guarantee: z.enum(["none", "partial"]).optional(),
          }),
        )
        .optional(),
      rookieScale: z.boolean().optional(),
      extended: z.boolean().optional(),
      twoWay: z.boolean().optional(),
      former: z.boolean().optional(),
    }),
  ),
});
const contracts = contractsSchema.parse(contractsData);
/** When the contracts were synced (by hand): the file's stamp, or the day its note names. */
const contractsAt =
  (contractsData as { fetchedAt?: string }).fetchedAt ?? dayInNote((contractsData as { $comment?: string }).$comment);
/** The season data/contracts.json covers, by the year it ends. */
const contractsEnd = Number(contracts.season.slice(0, 4)) + 1;

/** Seasons after the current one that the contracts reach (Basketball-Reference lists five). */
const LATER = 5;

/**
 * The contracts for a season, when data/contracts.json covers it: its season as saved, or a later one as the
 * contracts stand then (`contractsIn`).
 */
export function seasonContracts(end: number): Contract[] | undefined {
  if (end === contractsEnd) return contracts.players;
  return end > contractsEnd && end <= contractsEnd + LATER ? contractsIn(contracts.players, end) : undefined;
}

/**
 * The seasons the Salaries page offers, newest first: the five after the current one (from the contracts, once
 * they're synced for the current season), the current one and the four before it.
 */
export function salaryPageSeasons(today: string): number[] {
  const end = currentSeasonEnd(today);
  const later = contractsEnd === end ? Array.from({ length: LATER }, (_, i) => end + LATER - i) : [];
  return [...later, ...salarySeasons(today)];
}

const capSchema = z.object({
  seasons: z.record(
    z.string().regex(/^\d{4}$/),
    z.object({
      minimum: money,
      cap: money,
      tax: money,
      firstApron: money,
      secondApron: money,
      /** A projection (Spotrac's), not yet announced by the NBA. */
      projected: z.boolean().optional(),
    }),
  ),
});
const capLevels = capSchema.parse(capData).seasons;
/** The day the cap lines were last entered by hand (data/cap-levels.json `updated`). */
export const capLevelsUpdated: string | undefined = (capData as { updated?: string }).updated;

/** A season's cap lines, when announced and saved in data/cap-levels.json. */
export const seasonCapLevels = (end: number): CapLevels | undefined => capLevels[String(end)];

/** The teams the rosters cover: all 30. */
const teamIds = (rostered: { teamId?: string }[]) => [
  ...new Set(rostered.flatMap((p) => (p.teamId ? [p.teamId] : []))),
];

/**
 * A season's salary list: the freshest copy of `npm run sync:salaries` (src/lib/datasets.ts), with when ESPN was
 * read; undefined if there is none (a new season before the sync runs).
 */
async function savedSeason(end: number): Promise<{ entries: SalaryEntry[]; at?: string; failed: boolean } | undefined> {
  const bundled = await import(`../../../data/salaries/${end}.json`).then(
    (file: { default: unknown }) => file.default,
    () => undefined,
  );
  const list = await dataset(`salaries-${end}`, bundled, (file) => {
    const players = (file as { players?: SalaryEntry[] } | undefined)?.players;
    return Array.isArray(players) ? players : undefined;
  }).catch(() => undefined);
  if (!list) return undefined;
  return {
    entries: list.data.map((p) => ({ ...p, position: POSITIONS[p.position ?? ""] ?? p.position })),
    at: list.fetchedAt,
    failed: list.failed,
  };
}

/**
 * A season's ranked players and teams. Finished seasons never change; the current one and the later ones follow
 * the rosters (refreshed every few hours). A later season counts the contracts signed for it, options included.
 * `today` is `YYYY-MM-DD`.
 *
 * In the shared cache: team and player pages read all ten seasons, and a new serverless instance would
 * otherwise rank each one again (and read the league's rosters for the current and later ones).
 * The entry's key covers the code and data files behind it, so a sync of the salaries or contracts shows once deployed.
 */
export async function seasonSalaries(end: number, today: string): Promise<SeasonSalaries> {
  "use cache: remote";
  const current = end >= currentSeasonEnd(today);
  if (current) cacheLife("hours");
  else cacheLife("weeks");
  cacheTag(`salaries:${end}`);
  const now = currentSeasonEnd(today);
  if (end > now) {
    const signed = seasonContracts(end) ?? [];
    const rostered = await getAllPlayersFetched();
    const entries = currentSalaries(end, [], rostered.data, signed, end - now);
    const sources: SalarySources = { contracts: contractsAt, rosters: rostered.fetchedAt };
    return { ...rankSeason(end, entries, deadMoneyByTeam(signed), teamIds(rostered.data)), sources };
  }
  const saved = await savedSeason(end);
  const list = saved?.at ? { at: saved.at, failed: saved.failed } : undefined;
  if (!current) return { ...rankSeason(end, saved?.entries ?? []), sources: { list } };
  const signed = seasonContracts(end) ?? [];
  const rostered = await getAllPlayersFetched();
  const sources: SalarySources = {
    list,
    contracts: seasonContracts(end) ? contractsAt : undefined,
    rosters: rostered.fetchedAt,
  };
  return {
    ...rankSeason(
      end,
      currentSalaries(end, saved?.entries ?? [], rostered.data, signed),
      deadMoneyByTeam(signed),
      teamIds(rostered.data),
    ),
    sources,
  };
}

/** Every season the Salaries page offers, newest first. */
async function allSeasons(today: string): Promise<SeasonSalaries[]> {
  return Promise.all(salaryPageSeasons(today).map((end) => seasonSalaries(end, today)));
}

export interface PlayerSeasonSalary {
  end: number;
  entry: RankedPlayer;
  /** Players ranked that season. */
  of: number;
}

/**
 * The seasons covered (the current one and before), and a player's salary and league rank in each season the
 * Salaries page offers that he is ranked in (later ones too), newest first, and when the current season's sources
 * were read.
 */
export async function playerSalaries(
  id: string,
  today: string,
): Promise<{ covered: number[]; seasons: PlayerSeasonSalary[]; sources: SalarySources }> {
  const all = await allSeasons(today);
  const seasons = all.flatMap((s) => {
    const entry = s.players.find((p) => p.id === id);
    return entry ? [{ end: s.end, entry, of: s.players.length }] : [];
  });
  // The current season's sources: the ones that change.
  const sources = all.find((s) => s.end === currentSeasonEnd(today))?.sources ?? {};
  return { covered: salarySeasons(today), seasons, sources };
}

/** A team's payroll and league rank in each season the Salaries page offers, newest first. */
export async function teamPayrolls(
  teamId: string,
  today: string,
): Promise<{ seasons: { end: number; payroll: TeamPayroll }[]; sources: SalarySources }> {
  const all = await allSeasons(today);
  const seasons = all.flatMap((s) => {
    const payroll = s.teams.find((t) => t.team === teamId);
    return payroll ? [{ end: s.end, payroll }] : [];
  });
  return { seasons, sources: all.find((s) => s.end === currentSeasonEnd(today))?.sources ?? {} };
}

/** A player's contract this season, as data/contracts.json has it: his salary and the seasons after. */
export function currentContract(playerId: string, today: string): Contract | undefined {
  return seasonContracts(currentSeasonEnd(today))?.find((c) => c.id === playerId && !c.former);
}

/**
 * Where teams' payrolls sit this season against the cap lines (the payrolls follow ESPN's rosters), and the lines.
 * For a prep weighing a trade.
 */
export async function capStanding(
  teamIds: string[],
  today: string,
): Promise<{ end: number; levels?: CapLevels; teams: { team: string; payroll: number; position?: CapPosition }[] }> {
  const end = currentSeasonEnd(today);
  const levels = seasonCapLevels(end);
  const season = await seasonSalaries(end, today);
  return {
    end,
    levels,
    teams: teamIds.flatMap((id) => {
      const t = season.teams.find((p) => p.team === id);
      return t ? [{ team: id, payroll: t.payroll, position: levels && capPosition(t.payroll, levels) }] : [];
    }),
  };
}
