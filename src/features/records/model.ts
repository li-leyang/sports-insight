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
 * Replaces active players' totals with live ones and re-sorts the board. The snapshot's totals stay for
 * everyone else; their careers are over.
 */
export function withLiveTotals(board: Board, live: Map<string, number>): Board {
  const leaders = board.leaders
    .map((l) => {
      const now = l.espnId && l.active ? live.get(l.espnId) : undefined;
      return now !== undefined && now >= l.total ? { ...l, total: now, live: true } : l;
    })
    .sort((a, b) => b.total - a.total);
  return { ...board, leaders };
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
    // Everyone now below them who was at or above their old total.
    for (let j = i + 1; j < live.leaders.length; j++) {
      const other = live.leaders[j];
      const otherBefore = before.get(other.espnId ?? other.name);
      if (otherBefore && otherBefore.rank < was.rank) passed.push({ key: live.key, player, other, rank: i + 1 });
    }
    const above = live.leaders[i - 1];
    if (above && above.total - player.total < player.total * nearShare)
      next.push({ key: live.key, player, other: above, rank: i, needed: above.total - player.total + 1 });
  });
  return { passed, next };
}

/** One player's climb on one board this season: everyone they passed, and where they stand now. */
export interface Climb {
  key: CareerKey;
  player: Leader;
  passed: Leader[];
  rank: number;
}

/**
 * Groups "passed" milestones by player and board, most important first: boards in `order`, then the
 * highest rank reached. Those passed are listed best first.
 */
export function climbs(passed: Milestone[], order: CareerKey[]): Climb[] {
  const groups = new Map<string, Climb>();
  for (const m of passed) {
    const id = `${m.key}:${m.player.espnId ?? m.player.name}`;
    const group = groups.get(id) ?? { key: m.key, player: m.player, passed: [], rank: m.rank };
    group.passed.push(m.other);
    groups.set(id, group);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, passed: g.passed.sort((a, b) => b.total - a.total) }))
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key) || a.rank - b.rank);
}
