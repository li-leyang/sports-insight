import { describe, expect, it } from "vitest";
import { gamesByPlayer, gamesByTeam, inWindow, playerStats, possessions, teamStats } from "@/features/stats/model";
import type { BoxLine, BoxPlayer, BoxScore, BoxTeam } from "@/lib/nba/types";

const zero: BoxLine = {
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
};

function player(id: string, line: Partial<BoxLine>, min = 48, extra: Partial<BoxPlayer> = {}): BoxPlayer {
  return { ...zero, ...line, id, name: id, starter: true, min, pm: 0, ...extra };
}

/** A team of one star (all the shots) and four teammates who only play; 240 minutes in all. */
function team(id: string, star: BoxPlayer, totals: Partial<BoxLine>, home: boolean): BoxTeam {
  const others = [1, 2, 3, 4].map((n) => player(`${id}-${n}`, {}, (240 - star.min) / 4));
  return { ...zero, ...totals, id, abbreviation: id, home, min: 240, players: [star, ...others] };
}

const line = {
  pts: 100,
  fgm: 40,
  fga: 80,
  tpm: 10,
  tpa: 30,
  ftm: 10,
  fta: 20,
  oreb: 10,
  dreb: 30,
  reb: 40,
  ast: 20,
  stl: 8,
  blk: 5,
  tov: 12,
  pf: 18,
};

function game(id: string, date: string, starPts: number, homePts: number, awayPts: number): BoxScore {
  const star = player(
    "star",
    {
      pts: starPts,
      fgm: 10,
      fga: 20,
      tpm: 2,
      tpa: 5,
      ftm: starPts - 22,
      fta: 10,
      reb: 10,
      oreb: 2,
      dreb: 8,
      ast: 10,
      tov: 3,
      stl: 2,
      blk: 1,
      pf: 2,
    },
    36,
    { pm: 5 },
  );
  return {
    gameId: id,
    date,
    season: 2027,
    seasonType: 2,
    teams: [
      team("A", star, { ...line, pts: homePts }, true),
      team("B", player("rival", {}), { ...line, pts: awayPts }, false),
    ],
  };
}

const games = [
  game("3", "2026-12-20T00:00Z", 30, 110, 100),
  game("2", "2026-12-18T00:00Z", 28, 90, 100),
  game("1", "2026-12-16T00:00Z", 26, 105, 95),
];

describe("stats over a window of games", () => {
  it("takes the newest games of a window", () => {
    expect(inWindow([1, 2, 3, 4], "3")).toEqual([1, 2, 3]);
    expect(inWindow([1, 2, 3, 4], "season")).toEqual([1, 2, 3, 4]);
  });

  it("estimates possessions like Basketball-Reference", () => {
    // 80 + 0.4*20 - 1.07*(10/40)*40 + 12 = 89.3 for both sides.
    expect(possessions(line, line)).toBeCloseTo(89.3, 5);
  });

  it("averages a player's games and adds shooting and advanced stats", () => {
    const rows = gamesByPlayer(games).get("star") ?? [];
    expect(rows.map((r) => r.game.gameId)).toEqual(["3", "2", "1"]);
    const last2 = playerStats(rows.slice(0, 2));
    expect(last2).toMatchObject({ games: 2, starts: 2, min: 36, pts: 29, reb: 10, ast: 10, plusMinus: 5 });
    expect(last2?.doubleDoubles).toBe(2);
    expect(last2?.tripleDoubles).toBe(2);
    // 58 points on 40 shots and 20 free throws: 58 / (2 * (40 + 8.8)).
    expect(last2?.tsPct).toBeCloseTo((100 * 58) / 97.6, 5);
    // (20 + 0.5 * 4) / 40.
    expect(last2?.efgPct).toBeCloseTo(55, 5);
    // On the floor 36 of 48 minutes: (40 + 8.8 + 6) / (0.75 * 2 * (80 + 8.8 + 12)).
    expect(last2?.usgPct).toBeCloseTo((100 * 54.8) / (0.75 * 201.6), 5);
    // 20 assists / (0.75 * 80 team field goals - 20 of their own).
    expect(last2?.astPct).toBeCloseTo(50, 5);
  });

  it("gives a team's record, ratings and Four Factors", () => {
    const rows = gamesByTeam(games).get("A") ?? [];
    const season = teamStats(rows);
    expect(season).toMatchObject({ games: 3, wins: 2, losses: 1 });
    expect(season?.pts).toBeCloseTo(305 / 3, 5);
    expect(season?.diff).toBeCloseTo(10 / 3, 5);
    expect(season?.ortg).toBeCloseTo((100 * 305) / (3 * 89.3), 5);
    expect(season?.pace).toBeCloseTo(89.3, 5);
    expect(season?.orebPct).toBeCloseTo(25, 5);
    expect(teamStats([])).toBeUndefined();
  });
});
