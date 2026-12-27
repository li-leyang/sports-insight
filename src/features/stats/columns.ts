/**
 * The columns of the player and team stat tables: which number, how it is shown, and whether higher is
 * better (for ranks). Labels are `statCols.<key>.short` / `.long` in the messages.
 */
import type { PlayerStats, TeamStats } from "./model";

export type ColumnFormat = "integer" | "decimal" | "percent" | "signed" | "ratio";

export interface Column<K extends string = string> {
  key: K;
  format: ColumnFormat;
  better: "high" | "low";
  /** Advanced columns are grouped after the box score ones. */
  advanced?: boolean;
}

export const PLAYER_COLUMNS = [
  { key: "games", format: "integer", better: "high" },
  { key: "min", format: "decimal", better: "high" },
  { key: "pts", format: "decimal", better: "high" },
  { key: "reb", format: "decimal", better: "high" },
  { key: "ast", format: "decimal", better: "high" },
  { key: "stl", format: "decimal", better: "high" },
  { key: "blk", format: "decimal", better: "high" },
  { key: "tov", format: "decimal", better: "low" },
  { key: "pf", format: "decimal", better: "low" },
  { key: "fgPct", format: "percent", better: "high" },
  { key: "tpm", format: "decimal", better: "high" },
  { key: "tpPct", format: "percent", better: "high" },
  { key: "ftPct", format: "percent", better: "high" },
  { key: "doubleDoubles", format: "integer", better: "high" },
  { key: "tripleDoubles", format: "integer", better: "high" },
  { key: "plusMinus", format: "signed", better: "high" },
  { key: "tsPct", format: "percent", better: "high", advanced: true },
  { key: "efgPct", format: "percent", better: "high", advanced: true },
  { key: "usgPct", format: "percent", better: "high", advanced: true },
  { key: "astPct", format: "percent", better: "high", advanced: true },
  { key: "rebPct", format: "percent", better: "high", advanced: true },
  { key: "orebPct", format: "percent", better: "high", advanced: true },
  { key: "drebPct", format: "percent", better: "high", advanced: true },
  { key: "stlPct", format: "percent", better: "high", advanced: true },
  { key: "blkPct", format: "percent", better: "high", advanced: true },
  { key: "tovPct", format: "percent", better: "low", advanced: true },
  { key: "astTo", format: "ratio", better: "high", advanced: true },
  { key: "gameScore", format: "decimal", better: "high", advanced: true },
  { key: "threeRate", format: "percent", better: "high", advanced: true },
  { key: "ftRate", format: "percent", better: "high", advanced: true },
] as const satisfies readonly Column<keyof PlayerStats>[];
export type PlayerColumnKey = (typeof PLAYER_COLUMNS)[number]["key"];

export const TEAM_COLUMNS = [
  { key: "winPct", format: "percent", better: "high" },
  { key: "pts", format: "decimal", better: "high" },
  { key: "oppPts", format: "decimal", better: "low" },
  { key: "diff", format: "signed", better: "high" },
  { key: "reb", format: "decimal", better: "high" },
  { key: "ast", format: "decimal", better: "high" },
  { key: "stl", format: "decimal", better: "high" },
  { key: "blk", format: "decimal", better: "high" },
  { key: "tov", format: "decimal", better: "low" },
  { key: "fgPct", format: "percent", better: "high" },
  { key: "tpm", format: "decimal", better: "high" },
  { key: "tpPct", format: "percent", better: "high" },
  { key: "ftPct", format: "percent", better: "high" },
  { key: "oppFgPct", format: "percent", better: "low" },
  { key: "oppTpPct", format: "percent", better: "low" },
  { key: "ortg", format: "decimal", better: "high", advanced: true },
  { key: "drtg", format: "decimal", better: "low", advanced: true },
  { key: "netRtg", format: "signed", better: "high", advanced: true },
  { key: "pace", format: "decimal", better: "high", advanced: true },
  { key: "tsPct", format: "percent", better: "high", advanced: true },
  { key: "efgPct", format: "percent", better: "high", advanced: true },
  { key: "tovPct", format: "percent", better: "low", advanced: true },
  { key: "orebPct", format: "percent", better: "high", advanced: true },
  { key: "drebPct", format: "percent", better: "high", advanced: true },
  { key: "ftRate", format: "percent", better: "high", advanced: true },
  { key: "astPct", format: "percent", better: "high", advanced: true },
  { key: "threeRate", format: "percent", better: "high", advanced: true },
  { key: "oppEfgPct", format: "percent", better: "low", advanced: true },
  { key: "oppTovPct", format: "percent", better: "high", advanced: true },
  { key: "oppFtRate", format: "percent", better: "low", advanced: true },
] as const satisfies readonly Column<keyof TeamStats>[];
export type TeamColumnKey = (typeof TEAM_COLUMNS)[number]["key"];

/** A value as the tables show it: one decimal, signed or a ratio with two. */
export function formatValue(value: number, format: ColumnFormat): string {
  switch (format) {
    case "integer":
      return String(Math.round(value));
    case "ratio":
      return value.toFixed(2);
    case "signed":
      return `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
    default:
      return value.toFixed(1);
  }
}
