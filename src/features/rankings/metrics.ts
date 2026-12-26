/**
 * What the rankings tab ranks. Team metrics read the values of `TeamStatRow` ("offensive.avgPoints");
 * player metrics are ESPN sort keys for qualified-player leaderboards.
 */
import type { TeamStatRow } from "@/lib/nba/types";

export interface TeamMetric {
  key: string;
  /** Where the value comes from, or how to compute it. */
  value: (values: TeamStatRow["values"]) => number | undefined;
  /** Whether a higher number ranks first (points) or a lower one (points allowed, turnovers). */
  better: "high" | "low";
  format: "decimal" | "percent" | "signed";
}

const read = (name: string) => (values: TeamStatRow["values"]) => values[name];

export const TEAM_METRICS = [
  { key: "ppg", value: read("offensive.avgPoints"), better: "high", format: "decimal" },
  { key: "oppPpg", value: read("opponent.offensive.avgPoints"), better: "low", format: "decimal" },
  {
    key: "diff",
    value: (v) => {
      const own = v["offensive.avgPoints"];
      const opp = v["opponent.offensive.avgPoints"];
      return own === undefined || opp === undefined ? undefined : own - opp;
    },
    better: "high",
    format: "signed",
  },
  { key: "fgPct", value: read("offensive.fieldGoalPct"), better: "high", format: "percent" },
  { key: "threePct", value: read("offensive.threePointFieldGoalPct"), better: "high", format: "percent" },
  { key: "threePm", value: read("offensive.avgThreePointFieldGoalsMade"), better: "high", format: "decimal" },
  { key: "ftPct", value: read("offensive.freeThrowPct"), better: "high", format: "percent" },
  { key: "rpg", value: read("general.avgRebounds"), better: "high", format: "decimal" },
  { key: "orpg", value: read("offensive.avgOffensiveRebounds"), better: "high", format: "decimal" },
  { key: "apg", value: read("offensive.avgAssists"), better: "high", format: "decimal" },
  { key: "spg", value: read("defensive.avgSteals"), better: "high", format: "decimal" },
  { key: "bpg", value: read("defensive.avgBlocks"), better: "high", format: "decimal" },
  { key: "tov", value: read("offensive.avgTurnovers"), better: "low", format: "decimal" },
  { key: "oppFgPct", value: read("opponent.offensive.fieldGoalPct"), better: "low", format: "percent" },
  { key: "oppThreePct", value: read("opponent.offensive.threePointFieldGoalPct"), better: "low", format: "percent" },
] as const satisfies readonly TeamMetric[];
export type TeamMetricKey = (typeof TEAM_METRICS)[number]["key"];

export const PLAYER_METRICS = [
  { key: "pts", stat: "offensive.avgPoints" },
  { key: "reb", stat: "general.avgRebounds" },
  { key: "ast", stat: "offensive.avgAssists" },
  { key: "stl", stat: "defensive.avgSteals" },
  { key: "blk", stat: "defensive.avgBlocks" },
  { key: "threePm", stat: "offensive.avgThreePointFieldGoalsMade" },
  { key: "fgPct", stat: "offensive.fieldGoalPct" },
  { key: "threePct", stat: "offensive.threePointFieldGoalPct" },
  { key: "ftPct", stat: "offensive.freeThrowPct" },
  { key: "dd", stat: "general.doubleDouble" },
  { key: "td", stat: "general.tripleDouble" },
  { key: "min", stat: "general.avgMinutes" },
] as const;
export type PlayerMetricKey = (typeof PLAYER_METRICS)[number]["key"];

export function isTeamMetric(key: string | undefined): key is TeamMetricKey {
  return TEAM_METRICS.some((m) => m.key === key);
}

export interface RankedTeam {
  team: TeamStatRow["team"];
  /** Value and league rank (1-30, ties share a rank) for every metric the team has. */
  cells: Partial<Record<TeamMetricKey, { value: number; rank: number }>>;
}

/** Ranks every team on every metric, then orders the teams by `sortBy`. */
export function rankTeams(rows: TeamStatRow[], sortBy: TeamMetricKey): RankedTeam[] {
  const ranked: RankedTeam[] = rows.map((r) => ({ team: r.team, cells: {} }));
  for (const metric of TEAM_METRICS) {
    const scored = rows
      .map((r, i) => ({ i, value: metric.value(r.values) }))
      .filter((x): x is { i: number; value: number } => x.value !== undefined);
    const ordered = [...scored].sort((a, b) => (metric.better === "high" ? b.value - a.value : a.value - b.value));
    for (const x of scored) {
      // Compare at display precision, so teams showing the same number share a rank.
      const rank = ordered.findIndex((y) => oneDecimal(y.value) === oneDecimal(x.value)) + 1;
      ranked[x.i].cells[metric.key] = { value: x.value, rank };
    }
  }
  return ranked.sort((a, b) => (a.cells[sortBy]?.rank ?? 99) - (b.cells[sortBy]?.rank ?? 99));
}

/** Every metric is shown with one decimal. */
const oneDecimal = (value: number) => Math.round(value * 10) / 10;

export function formatMetric(value: number, format: TeamMetric["format"]): string {
  const text = value.toFixed(1);
  return format === "signed" && value > 0 ? `+${text}` : text;
}
