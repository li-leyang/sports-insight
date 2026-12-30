import { describe, expect, it } from "vitest";
import { findRuns, readMoments } from "@/features/postgame/moments";
import { liveGame } from "../support/live-game";

describe("post-game moments from the plays", () => {
  it("finds an unanswered run and a 10-for-4-or-fewer run, each once, in game order", () => {
    const game = liveGame([
      [1, "11:00", "A", 2, "w"],
      // PHX 9-0.
      [1, "10:30", "H", 3, "b"],
      [1, "10:00", "H", 2, "m"],
      [1, "9:30", "H", 2, "b"],
      [1, "9:00", "H", 2, "b"],
      [1, "8:00", "A", 2, "w"],
      // GS 12-3.
      [2, "6:00", "A", 3, "w"],
      [2, "5:30", "A", 3, "w"],
      [2, "5:00", "H", 3, "b"],
      [2, "4:30", "A", 3, "w"],
      [2, "4:00", "A", 3, "w"],
    ]);
    const runs = findRuns(game);
    expect(runs.map((r) => [r.teamId, r.for, r.against])).toEqual([
      ["21", 9, 0],
      ["9", 14, 3],
    ]);
    expect(runs[0]).toMatchObject({
      start: { period: 1, clock: "10:30" },
      end: { period: 1, clock: "9:00" },
      before: { home: 0, away: 2 },
      after: { home: 9, away: 2 },
      scorers: [
        { playerId: "b", pts: 7 },
        { playerId: "m", pts: 2 },
      ],
    });
    // The GS run starts at the 8:00 basket: 2 + 12 for, 3 against.
    expect(runs[1].start).toEqual({ period: 1, clock: "8:00" });
  });

  it("counts lead changes across ties, ties after a lead, biggest leads and each scorer's periods", () => {
    const game = liveGame([
      [1, "11:00", "H", 2, "b"], // PHX leads
      [1, "10:00", "A", 2, "w"], // tie
      [1, "9:00", "A", 3, "w"], // GS leads: a lead change
      [2, "8:00", "H", 3, "b"], // tie
      [2, "7:00", "H", 2, "m"], // PHX leads: a lead change
      [4, "4:00", "H", 3, "b"], // PHX by 5
    ]);
    const m = readMoments(game);
    expect(m.leadChanges).toBe(2);
    expect(m.ties).toBe(2);
    expect(m.biggestLead["21"]).toEqual({ lead: 5, at: { period: 4, clock: "4:00" } });
    expect(m.biggestLead["9"]).toEqual({ lead: 3, at: { period: 1, clock: "9:00" } });
    expect(m.pointsByPeriod.get("b")).toEqual([2, 3, 0, 3]);
    // Late: the last 5 minutes of the fourth.
    expect(m.late.map((p) => p.clock)).toEqual(["4:00"]);
  });

  it("keeps the flashpoints: technicals, flagrants, ejections, challenges", () => {
    const flash = (type: string, text: string) => ({
      period: 3,
      clock: "6:00",
      homeScore: 60,
      awayScore: 58,
      teamId: "21",
      type,
      text,
      scoring: false,
      points: 0,
      playerIds: [],
    });
    const game = liveGame([[1, "11:00", "H", 2, "b"]], {}, [
      flash("Technical Foul", "Devin Booker technical foul"),
      flash("Jump Shot", "a miss"),
      flash("Ejection", "x ejected"),
    ]);
    expect(readMoments(game).flashpoints.map((p) => p.type)).toEqual(["Technical Foul", "Ejection"]);
  });
});
