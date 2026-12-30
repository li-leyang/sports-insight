import { describe, expect, it } from "vitest";
import {
  checkpointsReached,
  DUAL_MODE_MARGIN,
  isDualMode,
  isSetCheckpoint,
  latestCheckpoint,
  secondsLeft,
  teamsToPrepare,
  timeline,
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
const ids = { home: "21", away: "9" };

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

  it("reaches 5 and 3 minutes left in the fourth", () => {
    expect(latestCheckpoint(game({ period: 4, clock: "5:00" }))).toBe("q4_5min");
    expect(latestCheckpoint(game({ period: 4, clock: "3:01" }))).toBe("q4_5min");
    expect(latestCheckpoint(game({ period: 4, clock: "3:00" }))).toBe("q4_3min");
    expect(checkpointsReached(game({ period: 4, clock: "42.1" }))).toEqual(["q3_end", "q4_5min", "q4_3min"]);
  });

  it("reaches 2 minutes left in and the end of each overtime", () => {
    expect(latestCheckpoint(game({ period: 5, clock: "5:00" }))).toBe("q4_3min");
    expect(latestCheckpoint(game({ period: 5, clock: "2:00" }))).toBe("ot_1_2min");
    expect(latestCheckpoint(game({ period: 5, clock: "0.0", betweenPeriods: true }))).toBe("ot_1_end");
    expect(checkpointsReached(game({ period: 6, clock: "1:12" }))).toEqual([
      "q3_end",
      "q4_5min",
      "q4_3min",
      "ot_1_2min",
      "ot_1_end",
      "ot_2_2min",
    ]);
  });

  it("ends at the final, and the overtime that ended the game ends there too", () => {
    const final = game({ state: "post", period: 4, clock: "0.0", homeScore: 110, awayScore: 107 });
    expect(checkpointsReached(final)).toEqual(["q3_end", "q4_5min", "q4_3min", "final"]);
    const ot = game({ state: "post", period: 6, clock: "0.0" });
    expect(checkpointsReached(ot)).toEqual([
      "q3_end",
      "q4_5min",
      "q4_3min",
      "ot_1_2min",
      "ot_1_end",
      "ot_2_2min",
      "final",
    ]);
    expect(latestCheckpoint(ot)).toBe("final");
  });

  it("lays out the timeline with each overtime as the game reaches it", () => {
    expect(timeline(game({ period: 2 })).map((s) => s.id)).toEqual(["q3_end", "q4_5min", "q4_3min", "final"]);
    expect(timeline(game({ period: 5, clock: "1:00" }))).toEqual([
      { id: "q3_end", reached: true },
      { id: "q4_5min", reached: true },
      { id: "q4_3min", reached: true },
      { id: "ot_1_2min", reached: true },
      { id: "ot_1_end", reached: false },
      { id: "final", reached: false },
    ]);
  });

  it("knows a set's checkpoint", () => {
    for (const id of ["q3_end", "q4_5min", "q4_3min", "ot_1_2min", "ot_12_end", "final", "manual"]) {
      expect(isSetCheckpoint(id)).toBe(true);
    }
    for (const id of ["q2_end", "ot_0_end", "ot_1_3min", "final "]) expect(isSetCheckpoint(id)).toBe(false);
  });
});

describe("dual mode", () => {
  it(`prepares both teams in the last 5 minutes of the fourth within ${DUAL_MODE_MARGIN} points`, () => {
    expect(isDualMode(game({ period: 4, clock: "5:00", homeScore: 100, awayScore: 92 }))).toBe(true);
    expect(isDualMode(game({ period: 4, clock: "4:59", homeScore: 100, awayScore: 91 }))).toBe(false);
    expect(isDualMode(game({ period: 4, clock: "5:01", homeScore: 100, awayScore: 99 }))).toBe(false);
    expect(isDualMode(game({ period: 3, clock: "1:00", homeScore: 70, awayScore: 70 }))).toBe(false);
  });

  it("holds through overtime while it is close, and ends once the game is over", () => {
    expect(isDualMode(game({ period: 5, clock: "4:00", homeScore: 112, awayScore: 110 }))).toBe(true);
    expect(isDualMode(game({ period: 4, clock: "0.0", betweenPeriods: true, homeScore: 104, awayScore: 104 }))).toBe(
      true,
    );
    expect(isDualMode(game({ state: "post", period: 5, clock: "0.0", homeScore: 115, awayScore: 113 }))).toBe(false);
  });

  it("prepares the leader alone, both in dual mode or while tied, and only the winner after the final", () => {
    expect(teamsToPrepare(game({ period: 3, clock: "0.0", homeScore: 80, awayScore: 78 }), ids)).toEqual(["21"]);
    expect(teamsToPrepare(game({ period: 3, clock: "0.0", homeScore: 78, awayScore: 80 }), ids)).toEqual(["9"]);
    expect(teamsToPrepare(game({ period: 3, clock: "0.0", homeScore: 80, awayScore: 80 }), ids)).toEqual(["21", "9"]);
    expect(teamsToPrepare(game({ period: 4, clock: "3:00", homeScore: 99, awayScore: 101 }), ids)).toEqual(["9", "21"]);
    expect(teamsToPrepare(game({ period: 4, clock: "3:00", homeScore: 80, awayScore: 101 }), ids)).toEqual(["9"]);
    const final = game({ state: "post", period: 4, clock: "0.0", homeScore: 110, awayScore: 107 });
    expect(teamsToPrepare(final, ids)).toEqual(["21"]);
    expect(teamsToPrepare(final, ids, "9")).toEqual(["9"]);
    expect(teamsToPrepare(game({ state: "pre", period: undefined }), ids)).toEqual([]);
  });
});
