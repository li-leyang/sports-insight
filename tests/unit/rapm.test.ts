import { describe, expect, it } from "vitest";
import { defensePrior, rapm } from "@/features/stats/rapm";
import type { Stint } from "@/lib/nba/types";

const five = (team: string, ...ids: string[]) =>
  [...ids, ...["1", "2", "3", "4", "5"].map((n) => `${team}${n}`)].slice(0, 5);

describe("RAPM", () => {
  it("credits the defender whose stints keep points off, not the teammates who play with and without them", () => {
    const stints: Stint[] = [];
    // The same opponents all season; "stopper" and "sub" swap in for each other on team A.
    for (let i = 0; i < 40; i++) {
      stints.push({ players: [five("a", "stopper"), five("b")], pts: [110, 95], poss: 100 });
      stints.push({ players: [five("a", "sub"), five("b")], pts: [110, 115], poss: 100 });
    }
    const r = rapm(stints, 2000);
    expect(r.get("stopper")!.defense).toBeGreaterThan(5);
    expect(r.get("sub")!.defense).toBeLessThan(-5);
    // Teammates on the floor in both: no credit either way.
    expect(Math.abs(r.get("a2")!.defense)).toBeLessThan(1);
    // Scoring didn't change with either, so neither did their offense.
    expect(Math.abs(r.get("stopper")!.offense - r.get("sub")!.offense)).toBeLessThan(1);
    expect(r.get("stopper")!.poss).toBe(40 * 200);
  });

  it("keeps players seen little near average", () => {
    const stints: Stint[] = [
      { players: [five("a", "cameo"), five("b")], pts: [10, 0], poss: 5 },
      ...Array.from({ length: 50 }, (): Stint => ({ players: [five("a"), five("b")], pts: [100, 100], poss: 100 })),
    ];
    expect(Math.abs(rapm(stints).get("cameo")!.defense)).toBeLessThan(0.5);
  });

  it("is empty without stints", () => {
    expect(rapm([]).size).toBe(0);
  });
});

describe("RAPM with a prior", () => {
  it("starts from the prior, and moves off it only as far as the stints say", () => {
    const stints: Stint[] = Array.from({ length: 40 }, (): Stint => ({
      players: [five("a"), five("b")],
      pts: [100, 100],
      poss: 100,
    }));
    // Nothing tells the ten apart: each stays at what the prior expects.
    const r = rapm(stints, 2000, (id) => (id === "a1" ? 2 : 0));
    expect(r.get("a1")!.defense).toBeCloseTo(2, 0);
    expect(Math.abs(r.get("b1")!.defense)).toBeLessThan(0.5);
  });

  it("expects more of a defender with more steals and blocks, and less of one who fouls", () => {
    const base = { stlPct: 1.5, blkPct: 1.5, drebPct: 15, pf: 2, min: 30 };
    expect(defensePrior({ ...base, stlPct: 2.5 })).toBeGreaterThan(defensePrior(base));
    expect(defensePrior({ ...base, blkPct: 5 })).toBeGreaterThan(defensePrior(base));
    expect(defensePrior({ ...base, pf: 4 })).toBeLessThan(defensePrior(base));
  });
});
