import { describe, expect, it } from "vitest";
import { archetype, percentile, playerProfile, positionGroup, rotationPool, tierOf } from "@/features/players/profile";
import type { PlayerStats } from "@/features/stats/model";

/** A season line with only what the profile reads; the rest left at zero. */
function line(over: Partial<PlayerStats>): PlayerStats {
  return {
    games: 30,
    min: 25,
    pts: 10,
    reb: 4,
    ast: 2,
    stl: 0.8,
    blk: 0.4,
    tov: 1,
    tpm: 1,
    tpa: 3,
    tpPct: 33,
    tsPct: 56,
    gameScore: 8,
    ...over,
  } as PlayerStats;
}

/** A league of `n` ordinary players whose numbers rise with their index. */
const league = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    line({
      gameScore: 2 + i / 10,
      pts: 5 + i / 5,
      reb: 2 + i / 20,
      ast: 1 + i / 30,
      stl: 0.3 + i / 200,
      blk: 0.2 + i / 200,
      tpm: i / 50,
      tpPct: 25 + i / 10,
      tsPct: 50 + i / 10,
    }),
  );

describe("percentile", () => {
  it("counts ties as half and keeps to 1-99", () => {
    expect(percentile(5, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe(45);
    expect(percentile(100, [1, 2, 3])).toBe(99);
    expect(percentile(0, [1, 2, 3])).toBe(1);
  });
});

describe("rotationPool", () => {
  it("leaves out players with few games or minutes", () => {
    const pool = rotationPool([line({ games: 40 }), line({ games: 10 }), line({ min: 8 }), line({ games: 20 })]);
    expect(pool.map((s) => s.games)).toEqual([40, 20]);
  });
});

describe("positionGroup", () => {
  it("reads ESPN's positions by the first one named", () => {
    expect(positionGroup("Point Guard")).toBe("G");
    expect(positionGroup("Forward-Center")).toBe("F");
    expect(positionGroup("Center")).toBe("C");
    expect(positionGroup(undefined)).toBeUndefined();
  });
});

describe("archetype", () => {
  const flat = { scoring: 50, shooting: 50, efficiency: 50, rebounding: 50, defense: 50, playmaking: 50 };
  it("names the shapes", () => {
    expect(archetype({ ...flat, scoring: 95, playmaking: 90 }, "G")).toBe("creator");
    expect(archetype({ ...flat, playmaking: 92, rebounding: 95 }, "C")).toBe("playmakingBig");
    expect(archetype({ ...flat, rebounding: 95, defense: 90 }, "C")).toBe("rimProtector");
    expect(archetype({ ...flat, shooting: 80, defense: 70, scoring: 40 }, "F")).toBe("threeAndD");
    expect(archetype({ ...flat, shooting: 92, defense: 20 }, "G")).toBe("shooter");
    expect(
      archetype({ scoring: 80, shooting: 76, efficiency: 78, rebounding: 80, defense: 77, playmaking: 81 }, "F"),
    ).toBe("allround");
    expect(archetype({ ...flat, scoring: 20, shooting: 30 }, "G")).toBe("role");
    expect(archetype(flat, "F")).toBe("versatile");
  });
});

describe("tierOf", () => {
  it("sizes the levels to the league", () => {
    expect([1, 10, 11, 30, 31, 75, 150, 151, 240, 241].map(tierOf)).toEqual([
      "superstar",
      "superstar",
      "allStar",
      "allStar",
      "qualityStarter",
      "qualityStarter",
      "starter",
      "rotation",
      "rotation",
      "bench",
    ]);
  });
});

describe("playerProfile", () => {
  it("ranks a player against the pool and picks strengths and a weak spot", () => {
    const all = league(100);
    const star = line({ gameScore: 30, pts: 32, reb: 5, ast: 8, stl: 1, blk: 0.2, tpm: 4, tpPct: 41, tsPct: 64 });
    const profile = playerProfile(star, [...all, star], "Guard")!;
    const pct = Object.fromEntries(profile.axes.map((a) => [a.axis, a.pct]));
    expect(pct.scoring).toBe(99);
    expect(pct.playmaking).toBe(99);
    expect(profile.archetype).toBe("creator");
    expect(profile.strengths.map((a) => a.axis)).toHaveLength(2);
    expect(profile.qualified).toBe(true);
    expect(profile.poolSize).toBe(101);
    expect(profile.rank).toBe(1);
    expect(profile.tier).toBe("superstar");
  });

  it("scores defense by the better of steals and blocks", () => {
    const all = league(100);
    const blocker = line({ stl: 0.3, blk: 3 });
    const pct = playerProfile(blocker, [...all, blocker], "Center")!.axes.find((a) => a.axis === "defense")!.pct;
    expect(pct).toBe(99);
  });

  it("counts too few threes as no three-point shooting", () => {
    const all = league(100);
    const big = line({ tpm: 0.1, tpa: 0.2, tpPct: 50 });
    const shooting = playerProfile(big, [...all, big], "Center")!.axes.find((a) => a.axis === "shooting")!.pct;
    expect(shooting).toBeLessThan(10);
  });

  it("says so when the player isn't a rotation player, and needs a big enough pool", () => {
    const all = league(100);
    const rookie = line({ games: 4, min: 9 });
    expect(playerProfile(rookie, [...all, rookie], "Guard")!.qualified).toBe(false);
    expect(playerProfile(rookie, league(10), "Guard")).toBeUndefined();
  });
});
