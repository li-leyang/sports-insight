/**
 * Live windows: while she covers a game, the background Gemini jobs (the brief's trade cards and the commentator
 * takes) leave the shared free quota to the post-game tool (docs/postgame.md). A window runs from
 * `LIVE_WINDOW_BEFORE_MINUTES` (default 30) before tip-off until `LIVE_WINDOW_AFTER_MINUTES` (default 120) after
 * the final. The rules are pure, so they are unit tested (tests/unit/live-window.test.ts); the schedule works the
 * windows out every tick (live.ts) and the jobs ask the database whether one is on.
 */
import type { GameClock } from "@/lib/nba/types";

export interface WindowSettings {
  beforeMs: number;
  afterMs: number;
}

const MINUTE = 60_000;
const DEFAULT_BEFORE_MINUTES = 30;
const DEFAULT_AFTER_MINUTES = 120;

/** How long a game not yet final is expected to last from tip-off, before any overtime. */
export const GAME_MS = 150 * MINUTE;
/** What an overtime adds, when ESPN doesn't say when a game ended. */
export const OVERTIME_MS = 20 * MINUTE;
/** A game ESPN hasn't called final this long after tip-off counts as over then (a stuck or late feed). */
export const LONGEST_MS = 6 * 60 * MINUTE;

/** Minutes from the environment: unset, empty or not a number of 0 or more is the default. */
function minutes(raw: string | undefined, fallback: number): number {
  const value = raw?.trim();
  const n = value ? Number(value) : NaN;
  return (Number.isFinite(n) && n >= 0 ? n : fallback) * MINUTE;
}

export function windowSettings(env: Record<string, string | undefined> = process.env): WindowSettings {
  return {
    beforeMs: minutes(env.LIVE_WINDOW_BEFORE_MINUTES, DEFAULT_BEFORE_MINUTES),
    afterMs: minutes(env.LIVE_WINDOW_AFTER_MINUTES, DEFAULT_AFTER_MINUTES),
  };
}

/** Overtimes played or being played: periods past the fourth. */
const overtimes = (period: number | undefined) => Math.max(0, (period ?? 4) - 4);

/**
 * One game's window in epoch milliseconds, or undefined for a game that won't be played (postponed or canceled)
 * or has no tip-off time. A final game ends at its last play, else at the expected length plus its overtimes; one
 * still to come or on ends no earlier than now (so overtime keeps the window open), and no later than
 * `LONGEST_MS` after tip-off.
 */
export function gameWindow(
  game: GameClock,
  now: number,
  s: WindowSettings,
): { from: number; until: number } | undefined {
  if (game.calledOff) return undefined;
  const tip = Date.parse(game.date);
  if (!Number.isFinite(tip)) return undefined;
  const expected = tip + GAME_MS + overtimes(game.period) * OVERTIME_MS;
  let end: number;
  if (game.state === "post") {
    const ended = game.endedAt ? Date.parse(game.endedAt) : NaN;
    end = Number.isFinite(ended) && ended >= tip ? ended : expected;
  } else {
    end = Math.min(Math.max(now, expected), tip + LONGEST_MS);
  }
  return { from: tip - s.beforeMs, until: end + s.afterMs };
}

export interface LiveWindow {
  /** ISO times; `from` is in it, `until` is not. */
  from: string;
  until: string;
}

/**
 * The windows of `games` not over at `now`, in time order, with overlapping or touching ones merged (back to back
 * games make one window), so at most one is on at any time.
 */
export function liveWindows(games: readonly GameClock[], now: number, s: WindowSettings): LiveWindow[] {
  const spans = games
    .flatMap((g) => gameWindow(g, now, s) ?? [])
    .filter((w) => w.until > now)
    .sort((a, b) => a.from - b.from);
  const merged: { from: number; until: number }[] = [];
  for (const w of spans) {
    const last = merged.at(-1);
    if (last && w.from <= last.until) last.until = Math.max(last.until, w.until);
    else merged.push({ ...w });
  }
  return merged.map((w) => ({ from: new Date(w.from).toISOString(), until: new Date(w.until).toISOString() }));
}

/** When the window on at `now` ends, or undefined when none is (as `live_busy_until` answers in the database). */
export function busyUntil(windows: readonly LiveWindow[], now: number): string | undefined {
  return windows.find((w) => Date.parse(w.from) <= now && now < Date.parse(w.until))?.until;
}

/** How far ahead the schedule stores windows: well past the next tick, even if a few are skipped. */
export const HORIZON_MS = 36 * 60 * MINUTE;

/** Whether a game scheduled at `date` may have a window between now and the horizon: worth looking at. */
export function mayMatter(date: string, now: number, s: WindowSettings): boolean {
  const tip = Date.parse(date);
  return Number.isFinite(tip) && tip - s.beforeMs < now + HORIZON_MS && tip + LONGEST_MS + s.afterMs > now;
}
