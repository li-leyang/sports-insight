import { describe, expect, it } from "vitest";
import {
  busyUntil,
  gameWindow,
  GAME_MS,
  HORIZON_MS,
  liveWindows,
  LONGEST_MS,
  mayMatter,
  OVERTIME_MS,
  windowSettings,
} from "@/features/schedule/live-window";
import type { GameClock } from "@/lib/nba/types";

const MIN = 60_000;
const TIP = Date.parse("2026-12-30T03:30:00Z");
const S = windowSettings({});
const iso = (ms: number) => new Date(ms).toISOString();

const game = (over: Partial<GameClock> = {}): GameClock => ({
  id: "401",
  date: iso(TIP),
  state: "pre",
  calledOff: false,
  ...over,
});

/** Whether a window is on at `now` for these games, as the jobs see it. */
const busyAt = (games: GameClock[], now: number) => busyUntil(liveWindows(games, now, S), now);

describe("windowSettings", () => {
  it("defaults to 30 minutes before tip-off and 2 hours after the final", () => {
    expect(S).toEqual({ beforeMs: 30 * MIN, afterMs: 120 * MIN });
  });

  it("reads the minutes from the environment, keeping the default for unset, empty or bad values", () => {
    expect(windowSettings({ LIVE_WINDOW_BEFORE_MINUTES: "45", LIVE_WINDOW_AFTER_MINUTES: " 90 " })).toEqual({
      beforeMs: 45 * MIN,
      afterMs: 90 * MIN,
    });
    expect(windowSettings({ LIVE_WINDOW_BEFORE_MINUTES: "", LIVE_WINDOW_AFTER_MINUTES: "soon" })).toEqual(S);
    expect(windowSettings({ LIVE_WINDOW_BEFORE_MINUTES: "-5" }).beforeMs).toBe(30 * MIN);
    expect(windowSettings({ LIVE_WINDOW_BEFORE_MINUTES: "0", LIVE_WINDOW_AFTER_MINUTES: "0" })).toEqual({
      beforeMs: 0,
      afterMs: 0,
    });
  });
});

describe("gameWindow", () => {
  it("opens 30 minutes before tip-off and, ahead of a game, expects it to end 2.5 hours after it", () => {
    expect(gameWindow(game(), TIP - 10 * 60 * MIN, S)).toEqual({
      from: TIP - 30 * MIN,
      until: TIP + GAME_MS + 120 * MIN,
    });
  });

  it("closes 2 hours after the final buzzer once the game is over", () => {
    const ended = TIP + 140 * MIN;
    expect(gameWindow(game({ state: "post", period: 4, endedAt: iso(ended) }), ended + MIN, S)).toEqual({
      from: TIP - 30 * MIN,
      until: ended + 120 * MIN,
    });
  });

  it("estimates the end of a final game whose last play has no time, overtimes included", () => {
    expect(gameWindow(game({ state: "post", period: 4 }), TIP, S)?.until).toBe(TIP + GAME_MS + 120 * MIN);
    expect(gameWindow(game({ state: "post", period: 6 }), TIP, S)?.until).toBe(
      TIP + GAME_MS + 2 * OVERTIME_MS + 120 * MIN,
    );
    // A last play before tip-off is a bad time, not the end.
    expect(gameWindow(game({ state: "post", endedAt: iso(TIP - MIN) }), TIP, S)?.until).toBe(TIP + GAME_MS + 120 * MIN);
  });

  it("keeps a game in overtime open for 2 hours past now, however long it runs", () => {
    const now = TIP + 200 * MIN;
    expect(gameWindow(game({ state: "in", period: 5 }), now, S)?.until).toBe(now + 120 * MIN);
    const later = TIP + 230 * MIN;
    expect(gameWindow(game({ state: "in", period: 6 }), later, S)?.until).toBe(later + 120 * MIN);
  });

  it("keeps a late tip-off open past its time while it hasn't started", () => {
    const now = TIP + 170 * MIN;
    expect(gameWindow(game({ state: "pre" }), now, S)?.until).toBe(now + 120 * MIN);
  });

  it("stops waiting on a game ESPN never calls final 6 hours after tip-off", () => {
    expect(gameWindow(game({ state: "in", period: 4 }), TIP + 9 * 60 * MIN, S)?.until).toBe(
      TIP + LONGEST_MS + 120 * MIN,
    );
  });

  it("has no window for a postponed or canceled game, or one without a time", () => {
    expect(gameWindow(game({ state: "post", calledOff: true }), TIP, S)).toBeUndefined();
    expect(gameWindow(game({ state: "pre", calledOff: true }), TIP, S)).toBeUndefined();
    expect(gameWindow(game({ date: "TBD" }), TIP, S)).toBeUndefined();
  });

  it("follows the settings", () => {
    const s = windowSettings({ LIVE_WINDOW_BEFORE_MINUTES: "60", LIVE_WINDOW_AFTER_MINUTES: "30" });
    const ended = TIP + 150 * MIN;
    expect(gameWindow(game({ state: "post", endedAt: iso(ended) }), ended, s)).toEqual({
      from: TIP - 60 * MIN,
      until: ended + 30 * MIN,
    });
  });
});

describe("the live window, as the jobs see it", () => {
  const ended = TIP + 145 * MIN;
  const final = game({ state: "post", period: 4, endedAt: iso(ended) });

  it("starts exactly 30 minutes before tip-off", () => {
    expect(busyAt([game()], TIP - 30 * MIN - 1)).toBeUndefined();
    expect(busyAt([game()], TIP - 30 * MIN)).toBe(iso(TIP + GAME_MS + 120 * MIN));
    expect(busyAt([game({ state: "in", period: 1 })], TIP + 5 * MIN)).toBe(iso(TIP + GAME_MS + 120 * MIN));
  });

  it("ends exactly 2 hours after the final", () => {
    expect(busyAt([final], ended + 120 * MIN - 1)).toBe(iso(ended + 120 * MIN));
    expect(busyAt([final], ended + 120 * MIN)).toBeUndefined();
  });

  it("stays on through overtime", () => {
    const now = TIP + 3 * 60 * MIN;
    expect(busyAt([game({ state: "in", period: 5 })], now)).toBe(iso(now + 120 * MIN));
    const otEnd = TIP + 200 * MIN;
    const otFinal = game({ state: "post", period: 5, endedAt: iso(otEnd) });
    expect(busyAt([otFinal], otEnd + 119 * MIN)).toBe(iso(otEnd + 120 * MIN));
    expect(busyAt([otFinal], otEnd + 120 * MIN)).toBeUndefined();
  });

  it("is off for a postponed game", () => {
    expect(busyAt([game({ state: "post", calledOff: true })], TIP)).toBeUndefined();
    expect(liveWindows([game({ state: "post", calledOff: true })], TIP - 60 * MIN, S)).toEqual([]);
  });

  it("is off with no covered games", () => {
    expect(liveWindows([], TIP, S)).toEqual([]);
    expect(busyUntil([], TIP)).toBeUndefined();
  });
});

describe("liveWindows", () => {
  it("lists the windows ahead in time order, without those already over", () => {
    const tomorrow = TIP + 24 * 60 * MIN;
    const yesterday = game({
      id: "400",
      date: iso(TIP - 24 * 60 * MIN),
      state: "post",
      endedAt: iso(TIP - 22 * 60 * MIN),
    });
    const windows = liveWindows([game({ id: "402", date: iso(tomorrow) }), yesterday, game()], TIP - 2 * 60 * MIN, S);
    expect(windows).toEqual([
      { from: iso(TIP - 30 * MIN), until: iso(TIP + GAME_MS + 120 * MIN) },
      { from: iso(tomorrow - 30 * MIN), until: iso(tomorrow + GAME_MS + 120 * MIN) },
    ]);
  });

  it("merges games whose windows overlap or touch into one, so one is on at a time", () => {
    const second = TIP + 3 * 60 * MIN;
    const windows = liveWindows([game({ id: "402", date: iso(second) }), game()], TIP - 60 * MIN, S);
    expect(windows).toEqual([{ from: iso(TIP - 30 * MIN), until: iso(second + GAME_MS + 120 * MIN) }]);
    expect(busyUntil(windows, TIP + 4 * 60 * MIN)).toBe(iso(second + GAME_MS + 120 * MIN));
  });

  it("keeps a gap between games far enough apart", () => {
    const later = TIP + 10 * 60 * MIN;
    const windows = liveWindows([game(), game({ id: "402", date: iso(later) })], TIP, S);
    expect(windows).toHaveLength(2);
    expect(busyUntil(windows, TIP + 6 * 60 * MIN)).toBeUndefined();
  });
});

describe("mayMatter", () => {
  it("looks at games from those just over to those within the horizon", () => {
    const now = TIP;
    expect(mayMatter(iso(now + HORIZON_MS), now, S)).toBe(true);
    expect(mayMatter(iso(now + HORIZON_MS + 30 * MIN), now, S)).toBe(false);
    expect(mayMatter(iso(now - LONGEST_MS - 119 * MIN), now, S)).toBe(true);
    expect(mayMatter(iso(now - LONGEST_MS - 120 * MIN), now, S)).toBe(false);
    expect(mayMatter("TBD", now, S)).toBe(false);
  });
});
