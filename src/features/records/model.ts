import type { StatLine } from "@/lib/nba/types";

/**
 * All-time record boards and the milestones active players are chasing. Pure functions, unit tested in
 * tests/unit/records.test.ts; the data comes from data/nba-records.json (npm run sync:records) and ESPN.
 */

export type CareerKey =
  | "points"
  | "rebounds"
  | "assists"
  | "steals"
  | "blocks"
  | "threePointers"
  | "tripleDoubles"
  | "doubleDoubles"
  | "turnovers"
  | "fouls"
  | "technicalFouls"
  | "flagrantFouls";

export interface Leader {
  espnId?: string;
  name: string;
  total: number;
  games?: number;
  /** Plays in the NBA now. */
  active: boolean;
  hallOfFame?: boolean;
  /** The total is ESPN's live one, not the board's snapshot. */
  live?: boolean;
}

export interface Board {
  key: CareerKey;
  /** Where the snapshot comes from: a Wikipedia page title, or "ESPN" for boards added up from ESPN. */
  source: string;
  /** Date of the snapshot, `YYYY-MM-DD`. */
  asOf?: string;
  /** Counted from this season (end year) on, when the stat wasn't complete before. */
  since?: number;
  leaders: Leader[];
}

export interface Milestone {
  key: CareerKey;
  player: Leader;
  /** The player they passed, or are chasing. */
  other: Leader;
  /** All-time rank they reached (passed) or would reach (next). */
  rank: number;
  /** For "next": how many more they need to pass. */
  needed?: number;
}

/**
 * Replaces active players' totals with live ones and re-sorts the board; their games played too, when the board
 * counts games and `games` has them. The snapshot's totals stay for everyone else; their careers are over.
 */
export function withLiveTotals(board: Board, live: Map<string, number>, games?: Map<string, number>): Board {
  const leaders = board.leaders
    .map((l) => {
      const now = l.espnId && l.active ? live.get(l.espnId) : undefined;
      if (now === undefined || now < l.total) return l;
      const played = l.games !== undefined && l.espnId ? games?.get(l.espnId) : undefined;
      return { ...l, total: now, live: true, ...(played !== undefined && played >= l.games! && { games: played }) };
    })
    .sort((a, b) => b.total - a.total);
  return { ...board, leaders };
}

/** A single-game record entry, as the boards list them. */
export interface RecordGame {
  espnId?: string;
  name: string;
  value: number;
  /** `YYYY-MM-DD`, US Eastern. */
  date?: string;
  team?: string;
  opponent?: string;
  /** Found in this season's box scores, not yet on the board's snapshot. */
  live?: boolean;
}

/**
 * Adds this season's games to a single-game board: any at or above the board's lowest value that it doesn't list
 * yet (same player, same day). New games go after the listed ones they tie with, and the board keeps its length.
 */
export function withSeasonGames<G extends RecordGame>(games: G[], found: G[]): G[] {
  if (!games.length) return games;
  const floor = games[games.length - 1].value;
  const listed = new Set(games.map((g) => `${g.espnId ?? g.name}|${g.date}`));
  const added = found.filter((g) => g.value >= floor && !listed.has(`${g.espnId ?? g.name}|${g.date}`));
  if (!added.length) return games;
  // A stable sort keeps listed games ahead of new ones with the same value.
  return [...games, ...added.map((g) => ({ ...g, live: true }))]
    .sort((a, b) => b.value - a.value)
    .slice(0, games.length);
}

/**
 * Who active players passed since the snapshot (their live total moved them above someone), and whom they
 * are closest to passing next. "Close" is within `nearShare` of their own total (5% by default).
 */
export function milestones(snapshot: Board, live: Board, nearShare = 0.05): { passed: Milestone[]; next: Milestone[] } {
  const before = new Map(snapshot.leaders.map((l, i) => [l.espnId ?? l.name, { rank: i + 1, total: l.total }]));
  const passed: Milestone[] = [];
  const next: Milestone[] = [];
  live.leaders.forEach((player, i) => {
    if (!player.active || !player.live) return;
    const was = before.get(player.espnId ?? player.name);
    if (!was) return;
    // Everyone now below them who was at or above their old total. Passing one of them took the player to
    // the rank just above everyone else they passed who is ranked higher now (they were passed later).
    const overtaken: number[] = [];
    for (let j = i + 1; j < live.leaders.length; j++) {
      const otherBefore = before.get(live.leaders[j].espnId ?? live.leaders[j].name);
      if (otherBefore && otherBefore.rank < was.rank) overtaken.push(j);
    }
    overtaken.forEach((j, k) => passed.push({ key: live.key, player, other: live.leaders[j], rank: i + 1 + k }));
    const above = live.leaders[i - 1];
    if (above && above.total - player.total < player.total * nearShare)
      next.push({ key: live.key, player, other: above, rank: i, needed: above.total - player.total + 1 });
  });
  return { passed, next };
}

/** The game in which a player passed someone. */
export interface PassGame {
  gameId: string;
  /** ISO tip-off. */
  date: string;
  atVs: "vs" | "@";
  opponentId: string;
}

/** A pass this season, with the game it happened in when the game log tells. */
export interface Pass extends Milestone {
  at?: PassGame;
}

/** One game's line, as the boards count it. */
export interface LoggedGame {
  gameId: string;
  date: string;
  atVs: "vs" | "@";
  opponent: { id: string };
  stats: StatLine;
}

/**
 * What one game adds to a board: points, threes made ("6-13" -> 6), a double-double or triple-double (two or
 * three of points, rebounds, assists, steals and blocks in double figures). Undefined for what game logs
 * don't have (technical and flagrant fouls).
 */
export function gameValue(key: CareerKey, stats: StatLine): number | undefined {
  const n = (v?: string) => Number(v?.split("-")[0] ?? NaN);
  const tens = () =>
    [stats.points, stats.rebounds, stats.assists, stats.steals, stats.blocks].filter((v) => n(v) >= 10).length;
  const value =
    key === "threePointers"
      ? n(stats.threePointers)
      : key === "doubleDoubles"
        ? Number(tens() >= 2)
        : key === "tripleDoubles"
          ? Number(tens() >= 3)
          : key === "technicalFouls" || key === "flagrantFouls"
            ? NaN
            : n(stats[key]);
  return Number.isFinite(value) ? value : undefined;
}

/**
 * The game in which `player` passed `other`: the first of his games this season after which his running total
 * is above the other's at that date (the other's own games count too while he is active). Totals are the live
 * ones; the season began at the live total less the season's games.
 */
export function passedIn(
  key: CareerKey,
  player: { total: number; games: LoggedGame[] },
  other: { total: number; games?: LoggedGame[] },
): PassGame | undefined {
  const values = (games: LoggedGame[]) =>
    [...games].sort((a, b) => a.date.localeCompare(b.date)).map((g) => ({ g, v: gameValue(key, g.stats) }));
  const mine = values(player.games);
  if (mine.some((m) => m.v === undefined)) return undefined;
  const theirs = values(other.games ?? []);
  let total = player.total - mine.reduce((sum, m) => sum + m.v!, 0);
  const theirStart = other.total - theirs.reduce((sum, m) => sum + (m.v ?? 0), 0);
  for (const { g, v } of mine) {
    total += v!;
    const theirTotal = theirStart + theirs.filter((o) => o.g.date <= g.date).reduce((sum, o) => sum + (o.v ?? 0), 0);
    if (total > theirTotal) return { gameId: g.gameId, date: g.date, atVs: g.atVs, opponentId: g.opponent.id };
  }
  return undefined;
}

/**
 * This season's passes, newest first (those without a known game last), each with its game. `logs` has
 * active players' game logs this season by ESPN id; players without one keep their pass undated.
 */
export function datedPasses(passed: Milestone[], logs: Map<string, LoggedGame[]>, order: CareerKey[]): Pass[] {
  return passed
    .map((m): Pass => {
      const games = m.player.espnId ? logs.get(m.player.espnId) : undefined;
      const theirs = m.other.active && m.other.espnId ? logs.get(m.other.espnId) : undefined;
      const at = games && passedIn(m.key, { total: m.player.total, games }, { total: m.other.total, games: theirs });
      return at ? { ...m, at } : m;
    })
    .sort(
      (a, b) =>
        (b.at?.date ?? "").localeCompare(a.at?.date ?? "") ||
        order.indexOf(a.key) - order.indexOf(b.key) ||
        a.rank - b.rank,
    );
}
