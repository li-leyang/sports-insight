import { describe, expect, it } from "vitest";
import {
  checkpointsReached,
  CLOSE_MARGIN,
  isClose,
  isSetCheckpoint,
  latestCheckpoint,
  secondsLeft,
  type GameClock,
} from "@/features/postgame/checkpoints";

const game = (over: Partial<GameClock>): GameClock => ({
  state: "in",
  period: 1,
  clock: "12:00",
  betweenPeriods: false,
  homeScore: 0,
  awayScore: 0,
  ...over,
});

describe("post-game checkpoints", () => {
  it("reads ESPN's clock", () => {
    expect(secondsLeft("11:43")).toBe(703);
    expect(secondsLeft("45.2")).toBe(45.2);
    expect(secondsLeft("0.0")).toBe(0);
    expect(secondsLeft(undefined)).toBeUndefined();
  });

  it("has none before tip-off or in the first three quarters", () => {
    expect(checkpointsReached(game({ state: "pre", period: undefined, clock: undefined }))).toEqual([]);
    expect(checkpointsReached(game({ period: 3, clock: "0.4" }))).toEqual([]);
  });

  it("reaches the end of the third when its clock runs out, between periods, or once the fourth starts", () => {
    expect(latestCheckpoint(game({ period: 3, clock: "0.0" }))).toBe("q3_end");
    expect(latestCheckpoint(game({ period: 3, clock: "0.0", betweenPeriods: true }))).toBe("q3_end");
    expect(latestCheckpoint(game({ period: 4, clock: "12:00" }))).toBe("q3_end");
    expect(latestCheckpoint(game({ period: 4, clock: "5:01" }))).toBe("q3_end");
  });

  it("reaches 5 and 2 minutes left in the fourth", () => {
    expect(latestCheckpoint(game({ period: 4, clock: "5:00" }))).toBe("q4_5min");
    expect(latestCheckpoint(game({ period: 4, clock: "3:00" }))).toBe("q4_5min");
    expect(latestCheckpoint(game({ period: 4, clock: "2:01" }))).toBe("q4_5min");
    expect(latestCheckpoint(game({ period: 4, clock: "2:00" }))).toBe("q4_2min");
    expect(checkpointsReached(game({ period: 4, clock: "42.1" }))).toEqual(["q3_end", "q4_5min", "q4_2min"]);
  });

  it("reaches 2 minutes left in and the end of each overtime", () => {
    expect(latestCheckpoint(game({ period: 5, clock: "5:00" }))).toBe("q4_2min");
    expect(latestCheckpoint(game({ period: 5, clock: "2:00" }))).toBe("ot_1_2min");
    expect(latestCheckpoint(game({ period: 5, clock: "0.0", betweenPeriods: true }))).toBe("ot_1_end");
    expect(checkpointsReached(game({ period: 6, clock: "1:12" }))).toEqual([
      "q3_end",
      "q4_5min",
      "q4_2min",
      "ot_1_2min",
      "ot_1_end",
      "ot_2_2min",
    ]);
  });

  it("ends at the final, and the overtime that ended the game ends there too", () => {
    const final = game({ state: "post", period: 4, clock: "0.0", homeScore: 110, awayScore: 107 });
    expect(checkpointsReached(final)).toEqual(["q3_end", "q4_5min", "q4_2min", "final"]);
    const ot = game({ state: "post", period: 6, clock: "0.0" });
    expect(checkpointsReached(ot)).toEqual([
      "q3_end",
      "q4_5min",
      "q4_2min",
      "ot_1_2min",
      "ot_1_end",
      "ot_2_2min",
      "final",
    ]);
    expect(latestCheckpoint(ot)).toBe("final");
  });

  it("knows a set's checkpoint", () => {
    for (const id of ["q3_end", "q4_5min", "q4_2min", "ot_1_2min", "ot_12_end", "final", "manual"]) {
      expect(isSetCheckpoint(id)).toBe(true);
    }
    for (const id of ["q2_end", "ot_0_end", "ot_1_3min", "final "]) expect(isSetCheckpoint(id)).toBe(false);
  });
});

describe("close (胶着): one rule for dual mode, key moments and two PR picks", () => {
  const at = (over: Partial<Parameters<typeof game>[0]>) => isClose(game({ period: 4, clock: "3:00", ...over }));
  it(`is the last 5 minutes of the fourth, 5:00 left included, within ${CLOSE_MARGIN} points`, () => {
    expect(CLOSE_MARGIN).toBe(10);
    expect(at({ clock: "5:00", homeScore: 100, awayScore: 92 })).toBe(true);
    expect(at({ clock: "5:01", homeScore: 100, awayScore: 99 })).toBe(false);
    expect(at({ clock: "4:59", homeScore: 100, awayScore: 90 })).toBe(true);
    expect(at({ clock: "4:59", homeScore: 100, awayScore: 89 })).toBe(false);
    expect(at({ clock: "0.8", homeScore: 90, awayScore: 100 })).toBe(true);
    expect(at({ clock: "0.8", homeScore: 89, awayScore: 100 })).toBe(false);
  });

  it("is never earlier in the game, even tied", () => {
    expect(at({ period: 3, clock: "1:00", homeScore: 70, awayScore: 70 })).toBe(false);
    expect(at({ period: 3, clock: "0.0", betweenPeriods: true, homeScore: 80, awayScore: 76 })).toBe(false);
    expect(at({ period: 4, clock: "8:00", homeScore: 88, awayScore: 88 })).toBe(false);
  });

  it("is a tie late, and any overtime within 10", () => {
    expect(at({ clock: "2:00", homeScore: 99, awayScore: 99 })).toBe(true);
    expect(at({ clock: "0.0", betweenPeriods: true, homeScore: 104, awayScore: 104 })).toBe(true);
    expect(at({ period: 5, clock: "4:59", homeScore: 112, awayScore: 102 })).toBe(true);
    expect(at({ period: 5, clock: "4:59", homeScore: 113, awayScore: 102 })).toBe(false);
    expect(at({ period: 7, clock: "5:00", homeScore: 130, awayScore: 128 })).toBe(true);
  });

  it("is never at the final, or before tip-off", () => {
    expect(isClose(game({ state: "post", period: 4, clock: "0.0", homeScore: 101, awayScore: 100 }))).toBe(false);
    expect(isClose(game({ state: "post", period: 5, clock: "0.0", homeScore: 115, awayScore: 113 }))).toBe(false);
    expect(isClose(game({ state: "pre", period: 0, homeScore: 0, awayScore: 0 }))).toBe(false);
  });
});
