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

/** The contracts for a season, when data/contracts.json covers it. */
export function seasonContracts(end: number): Contract[] | undefined {
  return end === contractsEnd ? contracts.players : undefined;
}

const capSchema = z.object({
  seasons: z.record(
    z.string().regex(/^\d{4}$/),
    z.object({ minimum: money, cap: money, tax: money, firstApron: money, secondApron: money }),
  ),
});
const capLevels = capSchema.parse(capData).seasons;

/** A season's cap lines, when announced and saved in data/cap-levels.json. */
export const seasonCapLevels = (end: number): CapLevels | undefined => capLevels[String(end)];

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
 * A season's ranked players and teams. Finished seasons never change; the current one follows the rosters
 * (refreshed every few hours). `today` is `YYYY-MM-DD`.
 */
export async function seasonSalaries(end: number, today: string): Promise<SeasonSalaries> {
  "use cache";
  const current = end >= currentSeasonEnd(today);
  if (current) cacheLife("hours");
  else cacheLife("weeks");
  cacheTag(`salaries:${end}`);
  const saved = (await savedSeason(end)) ?? [];
  if (!current) return rankSeason(end, saved);
  const signed = seasonContracts(end) ?? [];
  return rankSeason(end, currentSalaries(end, saved, await getAllPlayers(), signed), deadMoneyByTeam(signed));
}

/** Every season covered, newest first. */
async function allSeasons(today: string): Promise<SeasonSalaries[]> {
  return Promise.all(salarySeasons(today).map((end) => seasonSalaries(end, today)));
}

export interface PlayerSeasonSalary {
  end: number;
  entry: RankedPlayer;
  /** Players ranked that season. */
  of: number;
}

/** The seasons covered, and a player's salary and league rank in each he is ranked in, newest first. */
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

/** A team's payroll and league rank in each season covered, newest first. */
export async function teamPayrolls(teamId: string, today: string): Promise<{ end: number; payroll: TeamPayroll }[]> {
  return (await allSeasons(today)).flatMap((s) => {
    const payroll = s.teams.find((t) => t.team === teamId);
    return payroll ? [{ end: s.end, payroll }] : [];
  });
}
