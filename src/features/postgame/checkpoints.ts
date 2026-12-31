/**
 * The game's key moments, when the questions are written by themselves (end of the third, 5 and 2 minutes left in
 * the fourth, 2 minutes left in and the end of each overtime, the final), and whether the game is close (胶着),
 * the one rule for preparing both teams, writing both at a key moment and two PR picks (which teams, in status.ts). Pure, shared by the server and the page, unit tested in
 * tests/unit/postgame-checkpoints.test.ts.
 */

/** Close (胶着): within this many points... */
export const CLOSE_MARGIN = 10;
/** ...in the last this many seconds of the fourth, or in any overtime. */
const CLOSE_SECONDS = 300;

const Q4_5MIN = 300;
const Q4_2MIN = 120;
const OT_2MIN = 120;

/** A checkpoint the game reaches, in the order it reaches them. */
export type Checkpoint = "q3_end" | "q4_5min" | "q4_2min" | `ot_${number}_2min` | `ot_${number}_end` | "final";
/**
 * What a question set was written for: a checkpoint, or her "Generate". `q4_3min` is the one 3 minutes left in the
 * fourth had before it moved to 2 minutes (0029), kept for the sets written then.
 */
export type SetCheckpoint = Checkpoint | "q4_3min" | "manual";

const CHECKPOINT = /^(q3_end|q4_5min|q4_[23]min|ot_([1-9]\d?)_(2min|end)|final|manual)$/;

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
  if (under(game, 4, Q4_2MIN)) out.push("q4_2min");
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
 * Close (胶着), the one rule everywhere: while the game is on, in the last 5 minutes of the fourth (5:00 left
 * included) or in any overtime, with a margin of `CLOSE_MARGIN` or less. The winner isn't decided, so both teams
 * are prepared (dual mode), a key moment writes for both, and PR can pick one on each team. Never at the final.
 */
export function isClose(game: Pick<GameClock, "state" | "period" | "clock" | "homeScore" | "awayScore">): boolean {
  if (game.state !== "in" || !game.period) return false;
  const late = game.period >= 5 || (game.period === 4 && (secondsLeft(game.clock) ?? 720) <= CLOSE_SECONDS);
  return late && Math.abs(game.homeScore - game.awayScore) <= CLOSE_MARGIN;
}
