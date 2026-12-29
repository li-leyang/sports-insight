import { describe, expect, it } from "vitest";
import { milestones, type RecordGame, withLiveTotals, withSeasonGames, type Board } from "@/features/records/model";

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

  it("keeps active players' games played current too, when the board counts games", () => {
    const counted: Board = { ...board, leaders: board.leaders.map((l) => ({ ...l, games: 1000 })) };
    const live = withLiveTotals(counted, new Map([["1966", 43874]]), new Map([["1966", 1646]]));
    expect(live.leaders[0]).toMatchObject({ total: 43874, games: 1646, live: true });
    // Retired players keep the snapshot's count; boards without games don't grow one.
    expect(live.leaders[1].games).toBe(1000);
    expect(
      withLiveTotals(board, new Map([["1966", 43874]]), new Map([["1966", 1646]])).leaders[0].games,
    ).toBeUndefined();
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

describe("this season's passes", () => {
  const game = (date: string, points: string, extra: Record<string, string> = {}) => ({
    gameId: date,
    date: `${date}T00:00Z`,
    atVs: "vs" as const,
    opponent: { id: "13" },
    stats: { points, ...extra },
  });

  it("counts what a game adds to each board", async () => {
    const { gameValue } = await import("@/features/records/model");
    const line = { points: "31", rebounds: "12", assists: "10", steals: "1", blocks: "0", threePointers: "6-13" };
    expect(gameValue("points", line)).toBe(31);
    expect(gameValue("threePointers", line)).toBe(6);
    expect(gameValue("doubleDoubles", line)).toBe(1);
    expect(gameValue("tripleDoubles", line)).toBe(1);
    expect(gameValue("tripleDoubles", { ...line, assists: "9" })).toBe(0);
    expect(gameValue("technicalFouls", line)).toBeUndefined();
  });

  it("finds the game a player went past someone", async () => {
    const { passedIn } = await import("@/features/records/model");
    // Started the season at 100; 30, 20 and 25 since. The other retired at 145.
    const games = [game("2026-11-01", "30"), game("2026-11-05", "20"), game("2026-11-03", "25")];
    expect(passedIn("points", { total: 175, games }, { total: 145 })?.gameId).toBe("2026-11-03");
    // Exactly level isn't past.
    expect(passedIn("points", { total: 175, games }, { total: 155 })?.gameId).toBe("2026-11-05");
    // The other is still playing: 150 before Nov 5, 160 from then on.
    const theirs = [game("2026-11-02", "10")];
    expect(passedIn("points", { total: 175, games }, { total: 160, games: theirs })?.gameId).toBe("2026-11-05");
    expect(passedIn("technicalFouls", { total: 175, games }, { total: 145 })).toBeUndefined();
  });

  it("lists passes newest first, each with its game, undated ones last", async () => {
    const { datedPasses } = await import("@/features/records/model");
    const p = (name: string, total: number, active = false) => ({ espnId: name, name, total, active });
    const curry = p("curry", 175, true);
    const logs = new Map([["curry", [game("2026-11-01", "30"), game("2026-11-03", "25"), game("2026-11-05", "20")]]]);
    const found = datedPasses(
      [
        { key: "points", player: curry, other: p("a", 125), rank: 16 },
        { key: "points", player: curry, other: p("b", 160), rank: 15 },
        { key: "points", player: p("nolog", 10, true), other: p("c", 9), rank: 30 },
      ],
      logs,
      ["points"],
    );
    expect(found.map((m) => [m.other.name, m.at?.gameId])).toEqual([
      ["b", "2026-11-05"],
      ["a", "2026-11-01"],
      ["c", undefined],
    ]);
  });
});

describe("single-game boards with this season's games", () => {
  const listed: RecordGame[] = [
    { espnId: "1", name: "Wilt Chamberlain", value: 100, date: "1962-03-02" },
    { espnId: "2", name: "Bam Adebayo", value: 83, date: "2026-03-10" },
    { espnId: "3", name: "Kobe Bryant", value: 81, date: "2006-01-22" },
  ];

  it("adds a new game that makes the board, in order, and keeps its length", () => {
    const found = [
      { espnId: "4", name: "Luka Dončić", value: 82, date: "2026-12-28" },
      { espnId: "5", name: "Someone", value: 40, date: "2026-12-28" },
    ];
    const board = withSeasonGames(listed, found);
    expect(board.map((g) => [g.name, g.value])).toEqual([
      ["Wilt Chamberlain", 100],
      ["Bam Adebayo", 83],
      ["Luka Dončić", 82],
    ]);
    expect(board[2].live).toBe(true);
  });

  it("doesn't add a game the snapshot already lists, and puts ties after listed games", () => {
    expect(withSeasonGames(listed, [{ espnId: "2", name: "Bam Adebayo", value: 83, date: "2026-03-10" }])).toBe(listed);
    const tie = withSeasonGames(listed, [{ espnId: "6", name: "New", value: 83, date: "2026-12-01" }]);
    expect(tie.map((g) => g.name)).toEqual(["Wilt Chamberlain", "Bam Adebayo", "New"]);
  });
});
