import { describe, expect, it } from "vitest";
import {
  archetype,
  type Entry,
  percentile,
  playerProfile,
  positionGroup,
  rotationPool,
  tierOf,
} from "@/features/players/profile";
import type { PlayerStats } from "@/features/stats/model";

/** A season line with only what the profile reads. */
function line(over: Partial<PlayerStats>): PlayerStats {
  return {
    games: 30,
    min: 25,
    pts: 10,
    reb: 4,
    ast: 2,
    tpm: 1,
    tpa: 3,
    tpPct: 33,
    fta: 2,
    ftPct: 75,
    tsPct: 56,
    usgPct: 18,
    rebPct: 9,
    stlPct: 1.4,
    blkPct: 1.5,
    astPct: 12,
    astTo: 1.5,
    gameScore: 8,
    ...over,
  } as PlayerStats;
}

const POSITIONS = ["Guard", "Forward", "Center"];

/** A league of `n` ordinary players at rotating positions, whose numbers rise with their index. */
const league = (n: number): Entry[] =>
  Array.from({ length: n }, (_, i) => ({
    position: POSITIONS[i % 3],
    stats: line({
      gameScore: 2 + i / 10,
      pts: 5 + i / 5,
      tpm: i / 50,
      tpPct: 25 + i / 10,
      ftPct: 60 + i / 5,
      tsPct: 50 + i / 10,
      usgPct: 12 + i / 10,
      rebPct: 5 + i / 10,
      stlPct: 0.8 + i / 100,
      blkPct: 0.5 + i / 100,
      astPct: 6 + i / 5,
      astTo: 0.8 + i / 50,
    }),
  }));

const pctOf = (axes: { axis: string; pct: number }[], axis: string) => axes.find((a) => a.axis === axis)!.pct;

describe("percentile", () => {
  it("counts ties as half and keeps to 1-99", () => {
    expect(percentile(5, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe(45);
    expect(percentile(100, [1, 2, 3])).toBe(99);
    expect(percentile(0, [1, 2, 3])).toBe(1);
  });
});

describe("rotationPool", () => {
  it("leaves out players with few games or minutes", () => {
    const pool = rotationPool(
      [line({ games: 40 }), line({ games: 10 }), line({ min: 8 }), line({ games: 20 })].map((stats) => ({ stats })),
    );
    expect(pool.map((e) => e.stats.games)).toEqual([40, 20]);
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

describe("playerProfile", () => {
  it("ranks a star first, league-wide and at the position", () => {
    const star: Entry = {
      position: "Point Guard",
      stats: line({
        gameScore: 30,
        pts: 32,
        min: 30,
        tpm: 4.5,
        tpPct: 41,
        ftPct: 92,
        tsPct: 64,
        usgPct: 33,
        rebPct: 16,
        stlPct: 2.5,
        astPct: 45,
        astTo: 3.5,
      }),
    };
    const profile = playerProfile(star, [...league(100), star])!;
    expect(pctOf(profile.league.axes, "scoring")).toBe(99);
    expect(pctOf(profile.league.axes, "playmaking")).toBe(99);
    expect(profile.archetype).toBe("allround");
    expect(profile.rank).toBe(1);
    expect(profile.tier).toBe("superstar");
    expect(profile.qualified).toBe(true);
    expect(profile.league.poolSize).toBe(101);
    expect(profile.position).toMatchObject({ group: "G", poolSize: 35 });
    expect(profile.position!.strengths.length).toBeGreaterThan(0);
  });

  it("scores rates, not minutes: a bench player's skills show", () => {
    const all = league(100);
    // Few minutes, but rebounds at a top rate.
    const bench: Entry = { position: "Center", stats: line({ min: 16, reb: 6, rebPct: 20 }) };
    expect(pctOf(playerProfile(bench, [...all, bench])!.league.axes, "rebounding")).toBe(99);
  });

  it("weighs efficiency by the load carried", () => {
    const all = league(100);
    // Both well above the league; the one carrying the load ranks higher among the two and the league.
    const dunker: Entry = { stats: line({ tsPct: 70, usgPct: 10 }) };
    const star: Entry = { stats: line({ tsPct: 63, usgPct: 32 }) };
    const many = (e: Entry) => Array.from({ length: 30 }, () => ({ stats: { ...e.stats } }));
    const everyone = [...all, ...many(dunker), ...many(star), dunker, star];
    const eff = (e: Entry) => pctOf(playerProfile(e, everyone)!.league.axes, "efficiency");
    expect(eff(star)).toBeGreaterThan(eff(dunker));
  });

  it("scores defense by the better of steals and blocks", () => {
    const all = league(100);
    const blocker: Entry = { stats: line({ stlPct: 0.5, blkPct: 8 }) };
    expect(pctOf(playerProfile(blocker, [...all, blocker])!.league.axes, "defense")).toBe(99);
  });

  it("counts too few threes as none, and leaves too few free throws out", () => {
    const all = league(100);
    const big: Entry = { stats: line({ tpm: 0.1, tpa: 0.2, tpPct: 50, fta: 0.5, ftPct: 100 }) };
    expect(pctOf(playerProfile(big, [...all, big])!.league.axes, "shooting")).toBeLessThan(10);
  });

  it("has no position comparison without a position, and needs a big enough pool", () => {
    const all = league(100);
    const unknown: Entry = { stats: line({}) };
    expect(playerProfile(unknown, [...all, unknown])!.position).toBeUndefined();
    const rookie: Entry = { stats: line({ games: 4, min: 9 }) };
    expect(playerProfile(rookie, [...all, rookie])!.qualified).toBe(false);
    expect(playerProfile(rookie, league(10))).toBeUndefined();
  });
});
