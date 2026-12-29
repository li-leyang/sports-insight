import { describe, expect, it } from "vitest";
import type { Performance } from "@/features/brief/model";
import { flagsOf, gameScore, performancesOf, recapCareerHigh, standouts } from "@/features/brief/standouts";
import type { BoxPlayer, BoxScore } from "@/lib/nba/types";

const player = (over: Partial<BoxPlayer> = {}): BoxPlayer => ({
  id: "1",
  name: "A Player",
  starter: true,
  min: 34,
  pm: 0,
  pts: 0,
  fgm: 0,
  fga: 0,
  tpm: 0,
  tpa: 0,
  ftm: 0,
  fta: 0,
  oreb: 0,
  dreb: 0,
  reb: 0,
  ast: 0,
  stl: 0,
  blk: 0,
  tov: 0,
  pf: 0,
  ...over,
});

// Devin Booker against the Warriors on 28 December 2026: 32 points on 12-19, 1 rebound, 4 assists.
const booker = player({
  pts: 32,
  fgm: 12,
  fga: 19,
  tpm: 4,
  tpa: 8,
  ftm: 4,
  fta: 5,
  dreb: 1,
  reb: 1,
  ast: 4,
  stl: 1,
  tov: 2,
  pf: 2,
});

describe("gameScore", () => {
  it("is Hollinger's", () => {
    // 32 + 4.8 - 13.3 - 0.4 + 0.3 + 1 + 2.8 - 0.8 - 2
    expect(gameScore(booker)).toBeCloseTo(24.4, 5);
  });
});

describe("flagsOf", () => {
  it("marks big nights", () => {
    expect(flagsOf(player({ pts: 52, fga: 30, fgm: 18, fta: 12, ftm: 12 }))).toContain("50pts");
    expect(flagsOf(player({ pts: 41, fga: 30 }))).toEqual(["40pts"]);
    expect(flagsOf(player({ pts: 12, reb: 11, ast: 10, fga: 15 }))).toEqual(["tripleDouble"]);
    expect(flagsOf(player({ pts: 22, reb: 20, fga: 18 }))).toEqual(["20-20"]);
    expect(flagsOf(player({ pts: 9, reb: 8, ast: 7, stl: 5, blk: 5, fga: 10 }))).toEqual(["fiveByFive"]);
    expect(flagsOf(booker)).toEqual(["efficient"]);
  });

  it("marks a season high only after a few games, and a career high over it", () => {
    const night = player({ pts: 30, fga: 25 });
    expect(flagsOf(night, { seasonBest: { pts: 28, games: 10 } })).toEqual(["seasonHigh"]);
    expect(flagsOf(night, { seasonBest: { pts: 28, games: 3 } })).toEqual([]);
    expect(flagsOf(night, { seasonBest: { pts: 31, games: 10 } })).toEqual([]);
    expect(flagsOf(night, { seasonBest: { pts: 20, games: 10 }, careerHigh: true })).toEqual(["careerHigh"]);
  });
});

describe("performancesOf", () => {
  it("has each player with real minutes, his team's score first", () => {
    const box = {
      gameId: "401910209",
      date: "2026-12-29T03:00:00Z",
      teams: [
        { id: "21", pts: 110, players: [booker, player({ id: "2", min: 4, pts: 2 })] },
        { id: "9", pts: 107, players: [player({ id: "3", pts: 34, fga: 20, fgm: 15 })] },
      ],
    } as unknown as BoxScore;
    const list = performancesOf(box);
    expect(list.map((p) => [p.playerId, p.teamId, p.opponentId, p.line.score, p.line.won])).toEqual([
      ["1", "21", "9", [110, 107], true],
      ["3", "9", "21", [107, 110], false],
    ]);
    expect(list[0].gameScore).toBe(24.4);
  });
});

describe("standouts", () => {
  const perf = (playerId: string, teamId: string, gameScore: number, flags: Performance["flags"] = []) =>
    ({ playerId, teamId, gameScore, flags }) as Performance;

  it("ranks flags over a little Game Score, at most two from a team", () => {
    const list = [
      perf("a", "1", 30),
      perf("b", "1", 29),
      perf("c", "1", 28),
      perf("d", "2", 25, ["40pts"]),
      perf("e", "3", 20),
    ];
    expect(standouts(list, 4).map((p) => p.playerId)).toEqual(["d", "a", "b", "e"]);
  });
});

describe("recapCareerHigh", () => {
  it("reads a career high from the recap", () => {
    expect(recapCareerHigh("Jakob Poeltl scored a career-high 31 points as Toronto won.", "Jakob Poeltl")).toBe(true);
    expect(recapCareerHigh("Gary Trent Jr. had a career-best 40 points.", "Gary Trent Jr.")).toBe(true);
    expect(recapCareerHigh("Barrett scored 27. Poeltl had a career-high 18 rebounds.", "RJ Barrett")).toBe(false);
  });
});
