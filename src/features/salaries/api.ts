/**
 * Salaries for the seasons covered, from ESPN's salary lists saved in data/salaries (by `npm run
 * sync:salaries`); the current season also follows ESPN's team rosters, so trades and signings show at once.
 * Rankings are worked out once per season and cached, so pages read them at once.
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { getAllPlayers } from "@/lib/espn/client";
import {
  currentSalaries,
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
  return rankSeason(end, current ? currentSalaries(end, saved, await getAllPlayers()) : saved);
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
