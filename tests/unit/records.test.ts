import { describe, expect, it } from "vitest";
import { milestones, withLiveTotals, type Board } from "@/features/records/model";

const board: Board = {
  key: "points",
  source: "List of NBA career scoring leaders",
  asOf: "2026-12-24",
  leaders: [
    { espnId: "1966", name: "LeBron James", total: 43850, active: true },
    { espnId: "1", name: "Kareem Abdul-Jabbar", total: 38387, active: false },
    { espnId: "2", name: "Karl Malone", total: 36928, active: false },
    { espnId: "3", name: "Kobe Bryant", total: 33643, active: false },
    { espnId: "3202", name: "Kevin Durant", total: 32980, active: true },
    { espnId: "4", name: "Michael Jordan", total: 32292, active: false },
  ],
};

describe("live record boards", () => {
  it("updates active players' totals and re-ranks", () => {
    const live = withLiveTotals(
      board,
      new Map([
        ["3202", 33700],
        ["1966", 43874],
      ]),
    );
    expect(live.leaders.map((l) => [l.name, l.total])).toEqual([
      ["LeBron James", 43874],
      ["Kareem Abdul-Jabbar", 38387],
      ["Karl Malone", 36928],
      ["Kevin Durant", 33700],
      ["Kobe Bryant", 33643],
      ["Michael Jordan", 32292],
    ]);
    expect(live.leaders[3].live).toBe(true);
  });

  it("never lowers a total, if ESPN lags behind the snapshot", () => {
    expect(withLiveTotals(board, new Map([["1966", 43000]])).leaders[0]).toMatchObject({ total: 43850 });
  });

  it("finds who an active player just passed, and whom they chase next", () => {
    const live = withLiveTotals(board, new Map([["3202", 33700]]));
    const { passed, next } = milestones(board, live);
    expect(passed.map((m) => [m.player.name, m.other.name, m.rank])).toEqual([["Kevin Durant", "Kobe Bryant", 4]]);
    // Karl Malone is 3,228 ahead: more than 5% of 33,700, so not a chase to call out yet.
    expect(next).toEqual([]);
  });

  it("only calls a chase close within 5% of the player's total", () => {
    const live = withLiveTotals(board, new Map([["3202", 33000]]));
    const { next } = milestones(board, live);
    expect(next.map((m) => [m.player.name, m.other.name, m.needed])).toEqual([["Kevin Durant", "Kobe Bryant", 644]]);
  });
});

describe("this season's climbs", () => {
  it("groups everyone a player passed on a board, main boards and higher ranks first", async () => {
    const { climbs } = await import("@/features/records/model");
    const p = (name: string, total: number) => ({ espnId: name, name, total, active: false });
    const curry = { ...p("Stephen Curry", 27045), active: true };
    const found = climbs(
      [
        { key: "threePointers", player: curry, other: p("Ray Allen", 2973), rank: 1 },
        { key: "points", player: curry, other: p("Oscar Robertson", 26710), rank: 15 },
        { key: "points", player: curry, other: p("Hakeem Olajuwon", 26946), rank: 15 },
      ],
      ["points", "threePointers"],
    );
    expect(found.map((c) => [c.key, c.rank, c.passed.map((o) => o.name)])).toEqual([
      ["points", 15, ["Hakeem Olajuwon", "Oscar Robertson"]],
      ["threePointers", 1, ["Ray Allen"]],
    ]);
  });
});
