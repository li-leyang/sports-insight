/**
 * The columns of the player and team stat tables: which number, how it is shown, and whether higher is
 * better (for ranks). Labels are `statCols.<key>.short` / `.long` in the messages.
 */
import type { PlayerStats, TeamStats } from "./model";

export type ColumnFormat = "integer" | "decimal" | "percent" | "signed" | "ratio";

/** Sections of the column picker, in order. Labels are `statsView.group.<group>`. */
export const COLUMN_GROUPS = ["general", "scoring", "box", "shooting", "advanced", "opponent"] as const;
export type ColumnGroup = (typeof COLUMN_GROUPS)[number];

export interface Column<K extends string = string> {
  key: K;
  format: ColumnFormat;
  better: "high" | "low";
  group: ColumnGroup;
  /** Shown until the reader picks their own columns: the box score ones; advanced ones are opt-in. */
  shown?: boolean;
}

export const PLAYER_COLUMNS = [
  { key: "games", format: "integer", better: "high", group: "general", shown: true },
  { key: "starts", format: "integer", better: "high", group: "general" },
  { key: "min", format: "decimal", better: "high", group: "general", shown: true },
  { key: "pts", format: "decimal", better: "high", group: "box", shown: true },
  { key: "reb", format: "decimal", better: "high", group: "box", shown: true },
  { key: "oreb", format: "decimal", better: "high", group: "box" },
  { key: "dreb", format: "decimal", better: "high", group: "box" },
  { key: "ast", format: "decimal", better: "high", group: "box", shown: true },
  { key: "stl", format: "decimal", better: "high", group: "box", shown: true },
  { key: "blk", format: "decimal", better: "high", group: "box", shown: true },
  { key: "tov", format: "decimal", better: "low", group: "box", shown: true },
  { key: "pf", format: "decimal", better: "low", group: "box" },
  { key: "plusMinus", format: "signed", better: "high", group: "box", shown: true },
  { key: "doubleDoubles", format: "integer", better: "high", group: "box" },
  { key: "tripleDoubles", format: "integer", better: "high", group: "box" },
  { key: "fgm", format: "decimal", better: "high", group: "shooting" },
  { key: "fga", format: "decimal", better: "high", group: "shooting" },
  { key: "fgPct", format: "percent", better: "high", group: "shooting", shown: true },
  { key: "tpm", format: "decimal", better: "high", group: "shooting", shown: true },
  { key: "tpa", format: "decimal", better: "high", group: "shooting" },
  { key: "tpPct", format: "percent", better: "high", group: "shooting", shown: true },
  { key: "ftm", format: "decimal", better: "high", group: "shooting" },
  { key: "fta", format: "decimal", better: "high", group: "shooting" },
  { key: "ftPct", format: "percent", better: "high", group: "shooting", shown: true },
  { key: "efgPct", format: "percent", better: "high", group: "advanced" },
  { key: "tsPct", format: "percent", better: "high", group: "advanced" },
  { key: "threeRate", format: "percent", better: "high", group: "advanced" },
  { key: "ftRate", format: "percent", better: "high", group: "advanced" },
  { key: "usgPct", format: "percent", better: "high", group: "advanced" },
  { key: "astPct", format: "percent", better: "high", group: "advanced" },
  { key: "rebPct", format: "percent", better: "high", group: "advanced" },
  { key: "orebPct", format: "percent", better: "high", group: "advanced" },
  { key: "drebPct", format: "percent", better: "high", group: "advanced" },
  { key: "stlPct", format: "percent", better: "high", group: "advanced" },
  { key: "blkPct", format: "percent", better: "high", group: "advanced" },
  { key: "tovPct", format: "percent", better: "low", group: "advanced" },
  { key: "astTo", format: "ratio", better: "high", group: "advanced" },
  { key: "gameScore", format: "decimal", better: "high", group: "advanced" },
] as const satisfies readonly Column<keyof PlayerStats>[];
export type PlayerColumnKey = (typeof PLAYER_COLUMNS)[number]["key"];

export const TEAM_COLUMNS = [
  { key: "games", format: "integer", better: "high", group: "general", shown: true },
  { key: "winPct", format: "percent", better: "high", group: "general", shown: true },
  { key: "pts", format: "decimal", better: "high", group: "general", shown: true },
  { key: "oppPts", format: "decimal", better: "low", group: "general", shown: true },
  { key: "diff", format: "signed", better: "high", group: "general", shown: true },
  { key: "paintPts", format: "decimal", better: "high", group: "scoring", shown: true },
  { key: "fastBreakPts", format: "decimal", better: "high", group: "scoring", shown: true },
  { key: "ptsOffTov", format: "decimal", better: "high", group: "scoring", shown: true },
  { key: "reb", format: "decimal", better: "high", group: "box", shown: true },
  { key: "oreb", format: "decimal", better: "high", group: "box", shown: true },
  { key: "dreb", format: "decimal", better: "high", group: "box", shown: true },
  { key: "ast", format: "decimal", better: "high", group: "box", shown: true },
  { key: "stl", format: "decimal", better: "high", group: "box", shown: true },
  { key: "blk", format: "decimal", better: "high", group: "box", shown: true },
  { key: "tov", format: "decimal", better: "low", group: "box", shown: true },
  { key: "pf", format: "decimal", better: "low", group: "box" },
  { key: "fgm", format: "decimal", better: "high", group: "shooting" },
  { key: "fga", format: "decimal", better: "high", group: "shooting" },
  { key: "fgPct", format: "percent", better: "high", group: "shooting", shown: true },
  { key: "tpm", format: "decimal", better: "high", group: "shooting", shown: true },
  { key: "tpa", format: "decimal", better: "high", group: "shooting" },
  { key: "tpPct", format: "percent", better: "high", group: "shooting", shown: true },
  { key: "ftm", format: "decimal", better: "high", group: "shooting" },
  { key: "fta", format: "decimal", better: "high", group: "shooting" },
  { key: "ftPct", format: "percent", better: "high", group: "shooting", shown: true },
  { key: "ortg", format: "decimal", better: "high", group: "advanced" },
  { key: "drtg", format: "decimal", better: "low", group: "advanced" },
  { key: "netRtg", format: "signed", better: "high", group: "advanced" },
  { key: "pace", format: "decimal", better: "high", group: "advanced" },
  { key: "efgPct", format: "percent", better: "high", group: "advanced" },
  { key: "tsPct", format: "percent", better: "high", group: "advanced" },
  { key: "threeRate", format: "percent", better: "high", group: "advanced" },
  { key: "ftRate", format: "percent", better: "high", group: "advanced" },
  { key: "astPct", format: "percent", better: "high", group: "advanced" },
  { key: "tovPct", format: "percent", better: "low", group: "advanced" },
  { key: "orebPct", format: "percent", better: "high", group: "advanced" },
  { key: "drebPct", format: "percent", better: "high", group: "advanced" },
  { key: "astTo", format: "ratio", better: "high", group: "advanced" },
  { key: "oppPaintPts", format: "decimal", better: "low", group: "opponent" },
  { key: "oppFastBreakPts", format: "decimal", better: "low", group: "opponent" },
  { key: "oppPtsOffTov", format: "decimal", better: "low", group: "opponent" },
  { key: "oppFgPct", format: "percent", better: "low", group: "opponent" },
  { key: "oppTpPct", format: "percent", better: "low", group: "opponent" },
  { key: "oppEfgPct", format: "percent", better: "low", group: "opponent" },
  { key: "oppTovPct", format: "percent", better: "high", group: "opponent" },
  { key: "oppFtRate", format: "percent", better: "low", group: "opponent" },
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
