import { describe, expect, it } from "vitest";
import {
  ARCHETYPES,
  archetype,
  AXES,
  type Axis,
  closestTypes,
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
  const s = {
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
  // Shots to match the true shooting, as the model works it out again from them.
  return { ...s, fga: over.fga ?? s.pts / (2 * (s.tsPct! / 100)) - 0.44 * s.fta };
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
  const of = (v: number[]) => Object.fromEntries(AXES.map((a, i) => [a, v[i]])) as Record<Axis, number>;
  it("names the shapes, whatever the level", () => {
    // Scoring, shooting, efficiency, rebounding, defense, playmaking.
    expect(archetype(of([80, 60, 30, 30, 45, 85])).type).toBe("creator");
    expect(archetype(of([60, 75, 65, 25, 20, 40])).type).toBe("scorer");
    expect(archetype(of([30, 70, 60, 30, 45, 65])).type).toBe("shootingPlaymaker");
    expect(archetype(of([30, 35, 35, 55, 75, 70])).type).toBe("connector");
    expect(archetype(of([70, 40, 45, 75, 30, 50])).type).toBe("offensiveHub");
    expect(archetype(of([50, 50, 45, 60, 65, 20])).type).toBe("twoWayFrontcourt");
    expect(archetype(of([40, 10, 65, 90, 80, 25])).type).toBe("rimProtector");
    // The same shape twenty points up is the same type: the tier tells the level.
    expect(archetype(of([60, 30, 85, 99, 99, 45])).type).toBe("rimProtector");
  });
  it("names a second type when the shape sits between two", () => {
    const between = (a: number[], b: number[]) => of(a.map((x, i) => 50 + (x + b[i]) / 2));
    const { type, also } = archetype(between([19, 9, -27, -25, -6, 30], [13, 30, 18, -24, -30, -7]));
    expect([type, also].sort()).toEqual(["creator", "scorer"]);
    expect(archetype(of([40, 10, 65, 90, 80, 25])).also).toBeUndefined();
  });
  it("lists every type, closest first", () => {
    const types = closestTypes(of([40, 10, 65, 90, 80, 25]));
    expect(types.map((t) => t.type).sort()).toEqual([...ARCHETYPES].sort());
    expect(types[0].type).toBe("rimProtector");
    expect(types.every((t, i) => i === 0 || t.distance >= types[i - 1].distance)).toBe(true);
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
    expect(ARCHETYPES).toContain(profile.archetype);
    expect(profile.rank).toBe(1);
    expect(profile.tier).toBe("superstar");
    expect(profile.qualified).toBe(true);
    expect(profile.league.poolSize).toBe(101);
    expect(profile.position).toMatchObject({ group: "G", poolSize: 35 });
    expect(profile.positionRank).toEqual({ rank: 1, n: 35 });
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
