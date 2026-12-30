/**
 * When the post-game questions are written: the game's checkpoints (end of the third, 5 and 3 minutes left in the
 * fourth, 2 minutes left in and the end of each overtime, the final), whether it is close enough late to prepare
 * both teams, and which teams to prepare. Pure, shared by the server and the page, unit tested in
 * tests/unit/postgame-checkpoints.test.ts.
 */

/** Within this many points in the last 5 minutes of the fourth or in overtime, both teams are prepared. */
export const DUAL_MODE_MARGIN = 8;
/** The last 5 minutes of the fourth: where dual mode can start. */
const DUAL_MODE_SECONDS = 300;

const Q4_5MIN = 300;
const Q4_3MIN = 180;
const OT_2MIN = 120;

/** A checkpoint the game reaches, in the order it reaches them. */
export type Checkpoint = "q3_end" | "q4_5min" | "q4_3min" | `ot_${number}_2min` | `ot_${number}_end` | "final";
/** What a question set was written for: a checkpoint, or her "Generate now". */
export type SetCheckpoint = Checkpoint | "manual";

const CHECKPOINT = /^(q3_end|q4_5min|q4_3min|ot_([1-9]\d?)_(2min|end)|final|manual)$/;

export const isSetCheckpoint = (value: string): value is SetCheckpoint => CHECKPOINT.test(value);

/** How the game stands, as far as checkpoints go. */
export interface GameClock {
  state: "pre" | "in" | "post";
  period?: number;
  /** Time left in the period: "5:21", "45.2", "0.0". */
  clock?: string;
  /** Between periods (the period's clock has run out). */
  betweenPeriods?: boolean;
  homeScore: number;
  awayScore: number;
}

/** Seconds left in the period from ESPN's clock: "11:43", or "45.2" in the last minute. */
export function secondsLeft(clock: string | undefined): number | undefined {
  if (!clock) return undefined;
  const [a, b] = clock.split(":");
  const n = b === undefined ? Number(a) : Number(a) * 60 + Number(b);
  return Number.isFinite(n) ? n : undefined;
}

/** Whether the period on the clock is over (its clock ran out, or the game has moved past it). */
function periodOver(game: GameClock, period: number): boolean {
  if (game.state === "post") return (game.period ?? 4) >= period;
  if (game.state !== "in" || !game.period) return false;
  if (game.period > period) return true;
  return game.period === period && (Boolean(game.betweenPeriods) || secondsLeft(game.clock) === 0);
}

/** Whether the clock in `period` is at or under `seconds` (or the period is over). */
function under(game: GameClock, period: number, seconds: number): boolean {
  if (game.state === "post") return (game.period ?? 4) >= period;
  if (game.state !== "in" || !game.period) return false;
  if (game.period > period) return true;
  const left = secondsLeft(game.clock);
  return game.period === period && left !== undefined && left <= seconds;
}

/** Every checkpoint the game has reached, in order. The overtime that ended the game ends at `final`. */
export function checkpointsReached(game: GameClock): Checkpoint[] {
  if (game.state === "pre" || !game.period) return [];
  const out: Checkpoint[] = [];
  if (periodOver(game, 3)) out.push("q3_end");
  if (under(game, 4, Q4_5MIN)) out.push("q4_5min");
  if (under(game, 4, Q4_3MIN)) out.push("q4_3min");
  for (let ot = 1; 4 + ot <= game.period; ot++) {
    const period = 4 + ot;
    if (under(game, period, OT_2MIN)) out.push(`ot_${ot}_2min`);
    const last = game.state === "post" && period === game.period;
    if (!last && periodOver(game, period)) out.push(`ot_${ot}_end`);
  }
  if (game.state === "post") out.push("final");
  return out;
}

/** The newest checkpoint reached: the only one worth writing for when the page opens late. */
export function latestCheckpoint(game: GameClock): Checkpoint | undefined {
  return checkpointsReached(game).at(-1);
}

/**
 * The checkpoints to show on the timeline: the regulation ones and the final, with each overtime's as the game
 * gets there.
 */
export function timeline(game: GameClock): { id: Checkpoint; reached: boolean }[] {
  const reached = new Set(checkpointsReached(game));
  const overtimes = Math.max(0, (game.period ?? 0) - 4);
  const ids: Checkpoint[] = ["q3_end", "q4_5min", "q4_3min"];
  for (let ot = 1; ot <= overtimes; ot++) {
    ids.push(`ot_${ot}_2min`);
    if (!(game.state === "post" && ot === overtimes)) ids.push(`ot_${ot}_end`);
  }
  ids.push("final");
  return ids.map((id) => ({ id, reached: reached.has(id) }));
}

/**
 * Dual mode: while the game is on, in the last 5 minutes of the fourth or in overtime, with the margin at
 * `DUAL_MODE_MARGIN` or less, the winner isn't decided, so both teams are prepared.
 */
export function isDualMode(game: GameClock): boolean {
  if (game.state !== "in" || !game.period) return false;
  const late = game.period >= 5 || (game.period === 4 && (secondsLeft(game.clock) ?? 720) <= DUAL_MODE_SECONDS);
  return late && Math.abs(game.homeScore - game.awayScore) <= DUAL_MODE_MARGIN;
}

/**
 * The teams to write questions for now, leader first: once the game is over, the winner only (post-game
 * interviews are for the winning team); in dual mode, both; otherwise the team ahead, or both while tied.
 */
export function teamsToPrepare(game: GameClock, ids: { home: string; away: string }, winner?: string): string[] {
  const leader = game.homeScore > game.awayScore ? ids.home : game.awayScore > game.homeScore ? ids.away : undefined;
  const other = leader === ids.home ? ids.away : ids.home;
  if (game.state === "post") return [winner ?? leader ?? ids.home];
  if (game.state !== "in") return [];
  if (!leader) return [ids.home, ids.away];
  return isDualMode(game) ? [leader, other] : [leader];
}

/** A checkpoint's overtime number, for its label ("OT 2:00", "2OT end"). */
export function overtimeOf(id: SetCheckpoint): { ot: number; at: "2min" | "end" } | undefined {
  const ot = id.match(/^ot_(\d+)_(2min|end)$/);
  return ot ? { ot: Number(ot[1]), at: ot[2] as "2min" | "end" } : undefined;
}
