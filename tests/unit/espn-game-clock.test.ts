import { describe, expect, it } from "vitest";
import { mapGameClock, scheduledClock } from "@/lib/espn/mappers";
import { rawGameClock } from "@/lib/espn/schemas";
import type { Game } from "@/lib/nba/types";

/** ESPN's `/summary`, trimmed to what the live windows read (plus a field they ignore). */
function summary(type: object, plays: object[] = [], period?: number) {
  return rawGameClock.parse({
    header: { competitions: [{ date: "2026-12-29T00:30Z", status: { period, type }, competitors: [] }] },
    plays,
  });
}

const FINAL = { name: "STATUS_FINAL", state: "post", completed: true, detail: "Final" };

describe("when a game starts and ends, from its summary", () => {
  it("ends a final game at its last play's wall clock time", () => {
    const raw = summary(FINAL, [{ wallclock: "2026-12-29T00:41:03Z" }, { wallclock: "2026-12-29T03:00:44Z" }], 4);
    expect(mapGameClock("401", raw)).toEqual({
      id: "401",
      date: "2026-12-29T00:30Z",
      state: "post",
      period: 4,
      calledOff: false,
      endedAt: "2026-12-29T03:00:44Z",
    });
  });

  it("skips plays without a time, and has no end while the game is on", () => {
    const plays = [{ wallclock: "2026-12-29T03:20:00Z" }, {}];
    expect(mapGameClock("401", summary(FINAL, plays, 5)).endedAt).toBe("2026-12-29T03:20:00Z");
    const on = summary({ name: "STATUS_IN_PROGRESS", state: "in", detail: "5:21 - 1st OT" }, plays, 5);
    expect(mapGameClock("401", on)).toMatchObject({ state: "in", period: 5, calledOff: false });
    expect(mapGameClock("401", on).endedAt).toBeUndefined();
  });

  it("calls off a postponed or canceled game", () => {
    const postponed = summary({ name: "STATUS_POSTPONED", state: "post", completed: false, detail: "Postponed" });
    expect(mapGameClock("401", postponed)).toMatchObject({ state: "post", calledOff: true });
    expect(mapGameClock("401", postponed).endedAt).toBeUndefined();
    const canceled = summary({ name: "STATUS_CANCELED", state: "post", detail: "Canceled" });
    expect(mapGameClock("401", canceled).calledOff).toBe(true);
  });

  it("reads a summary without plays", () => {
    const raw = summary({ name: "STATUS_SCHEDULED", state: "pre", detail: "Tue, December 29th at 7:30 PM EST" });
    expect(mapGameClock("401", raw)).toEqual({
      id: "401",
      date: "2026-12-29T00:30Z",
      state: "pre",
      calledOff: false,
    });
  });
});

describe("when a game starts and ends, from its schedule entry", () => {
  const game = (over: Partial<Game>) =>
    ({ id: "401", date: "2026-12-29T00:30Z", state: "pre", statusDetail: "12/28 - 7:30 PM EST", ...over }) as Game;

  it("has the time and status, and no end", () => {
    expect(scheduledClock(game({}))).toEqual({
      id: "401",
      date: "2026-12-29T00:30Z",
      state: "pre",
      period: undefined,
      calledOff: false,
    });
  });

  it("calls off a game the schedule lists as postponed", () => {
    expect(scheduledClock(game({ state: "post", statusDetail: "Postponed" })).calledOff).toBe(true);
  });
});
