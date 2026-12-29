/**
 * Salaries for the seasons covered, from ESPN's salary lists saved in data/salaries (by `npm run
 * sync:salaries`). The current season counts contracts as the cap does, from Basketball-Reference's team
 * payrolls in data/contracts.json (by `npm run sync:contracts`), and follows ESPN's team rosters, so trades and
 * signings show at once. Rankings are worked out once per season and cached, so pages read them at once.
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { getAllPlayers } from "@/lib/espn/client";
import capData from "../../../data/cap-levels.json";
import contractsData from "../../../data/contracts.json";
import {
  type CapLevels,
  type Contract,
  contractsIn,
  currentSalaries,
  deadMoneyByTeam,
  currentSeasonEnd,
  rankSeason,
  type RankedPlayer,
  type SalaryEntry,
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

/** A season's cap lines, when announced and saved in data/cap-levels.json. */
export const seasonCapLevels = (end: number): CapLevels | undefined => capLevels[String(end)];

/** The teams the rosters cover: all 30. */
const teamIds = (rostered: { teamId?: string }[]) => [
  ...new Set(rostered.flatMap((p) => (p.teamId ? [p.teamId] : []))),
];

/** A season saved in the repo; undefined if not saved (a new season before the sync runs). */
async function savedSeason(end: number): Promise<SalaryEntry[] | undefined> {
  try {
    const file = (await import(`../../../data/salaries/${end}.json`)) as { default: { players: SalaryEntry[] } };
    return file.default.players.map((p) => ({ ...p, position: POSITIONS[p.position ?? ""] ?? p.position }));
  } catch {
    return undefined;
  }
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
    const rostered = await getAllPlayers();
    const entries = currentSalaries(end, [], rostered, signed, end - now);
    return rankSeason(end, entries, deadMoneyByTeam(signed), teamIds(rostered));
  }
  const saved = (await savedSeason(end)) ?? [];
  if (!current) return rankSeason(end, saved);
  const signed = seasonContracts(end) ?? [];
  const rostered = await getAllPlayers();
  return rankSeason(end, currentSalaries(end, saved, rostered, signed), deadMoneyByTeam(signed), teamIds(rostered));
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
 * Salaries page offers that he is ranked in (later ones too), newest first.
 */
export async function playerSalaries(
  id: string,
  today: string,
): Promise<{ covered: number[]; seasons: PlayerSeasonSalary[] }> {
  const seasons = (await allSeasons(today)).flatMap((s) => {
    const entry = s.players.find((p) => p.id === id);
    return entry ? [{ end: s.end, entry, of: s.players.length }] : [];
  });
  return { covered: salarySeasons(today), seasons };
}

/** A team's payroll and league rank in each season the Salaries page offers, newest first. */
export async function teamPayrolls(teamId: string, today: string): Promise<{ end: number; payroll: TeamPayroll }[]> {
  return (await allSeasons(today)).flatMap((s) => {
    const payroll = s.teams.find((t) => t.team === teamId);
    return payroll ? [{ end: s.end, payroll }] : [];
  });
}
