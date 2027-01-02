import { describe, expect, it } from "vitest";
import { amount, describeAlert, describeItem, type DescribeContext } from "@/features/milestones/describe";
import {
  buildBaseline,
  countsInStats,
  liveAlerts,
  nextRound,
  pregameItems,
  reachOf,
  type LogEntry,
  type RankBoard,
} from "@/features/milestones/model";
import { en } from "@/i18n/messages/en";
import { zh } from "@/i18n/messages/zh";
import { opponentName } from "@/i18n/names";
import { createTranslator } from "@/i18n/translator";

/**
 * Fixtures shaped like ESPN's: a game log entry's stat line as the adapter maps it ("3-7" threes), and career and
 * season totals as strings with thousands separators. The numbers follow LeBron James's 2026-27 season as ESPN
 * had it on January 2, 2027: 43,890 points after 26 games, with ESPN's season totals one game behind the log.
 */
let day = 0;
function game(
  line: { pts: number; reb?: number; ast?: number; tpm?: number; stl?: number; blk?: number },
  opts: { id?: string; date?: string; note?: string; opponent?: string } = {},
): LogEntry {
  day++;
  return {
    gameId: opts.id ?? `40190${String(day).padStart(4, "0")}`,
    // Ten minutes apart, so a few hundred games all come before tonight's; only their order matters.
    date: opts.date ?? new Date(Date.UTC(2026, 9, 21) + day * 600_000).toISOString(),
    ...(opts.note && { note: opts.note }),
    opponent: { abbreviation: opts.opponent ?? "BOS" },
    stats: {
      points: String(line.pts),
      rebounds: String(line.reb ?? 7),
      assists: String(line.ast ?? 7),
      threePointers: `${line.tpm ?? 2}-6`,
      steals: String(line.stl ?? 1),
      blocks: String(line.blk ?? 0),
    },
  };
}

const totals = (t: { pts: number; reb: number; ast: number; tpm: number; stl: number; blk: number; gp: number }) => ({
  points: t.pts.toLocaleString("en-US"),
  rebounds: t.reb.toLocaleString("en-US"),
  assists: t.ast.toLocaleString("en-US"),
  threePointers: `${t.tpm.toLocaleString("en-US")}-9,999`,
  steals: String(t.stl),
  blocks: String(t.blk),
  gamesPlayed: t.gp.toLocaleString("en-US"),
});

/** `n` games with the same line, oldest first. */
const games = (n: number, line: Parameters<typeof game>[0]) => Array.from({ length: n }, () => game(line));

const TONIGHT = { id: "401910250", date: "2027-01-03T00:30:00.000Z" };

describe("countsInStats", () => {
  it("leaves out the NBA Cup final only", () => {
    expect(countsInStats({ note: "NBA Cup Championship" })).toBe(false);
    expect(countsInStats({ note: "NBA Cup - Final" })).toBe(false);
    expect(countsInStats({ note: "NBA Cup - Semifinals" })).toBe(true);
    expect(countsInStats({ note: "NBA Cup - Group Play" })).toBe(true);
    expect(countsInStats({ note: "Rescheduled from Jan 11" })).toBe(true);
    expect(countsInStats({})).toBe(true);
  });
});

describe("buildBaseline", () => {
  // 25 games of 18 points, then last night's 17, which ESPN's season totals don't count yet.
  const season = [...games(25, { pts: 18 }), game({ pts: 17 }, { date: "2027-01-02T01:00:00.000Z" })];
  // The Cup final is in the log but in no totals; tonight's game is in the log while it is played.
  const cupFinal = game({ pts: 40 }, { note: "NBA Cup Championship", date: "2026-12-17T01:00:00.000Z" });
  const live = game({ pts: 12 }, TONIGHT);
  const base = () =>
    buildBaseline({
      playerId: "1966",
      gameId: TONIGHT.id,
      gameDate: TONIGHT.date,
      seasonYear: 2027,
      career: totals({ pts: 43_873, reb: 12_264, ast: 12_183, tpm: 2_683, stl: 2_445, blk: 1_198, gp: 1_646 }),
      seasons: [
        { seasonYear: 2026, stats: totals({ pts: 1_500, reb: 500, ast: 500, tpm: 100, stl: 60, blk: 30, gp: 60 }) },
        { seasonYear: 2027, stats: totals({ pts: 450, reb: 175, ast: 175, tpm: 50, stl: 25, blk: 0, gp: 25 }) },
      ],
      current: [...season, cupFinal, live],
      past: new Map([[2026, games(60, { pts: 25, reb: 8, ast: 8, tpm: 2, stl: 1, blk: 0 })]]),
    });

  it("adds this season's games from the log to ESPN's total through last season", () => {
    const b = base();
    // 43,873 - 450 = 43,423 through last season, + 25 x 18 + 17 this season.
    expect(b.before.pts).toBe(43_423);
    expect(b.season.pts).toBe(467);
    expect(b.career.pts).toBe(43_890);
    expect(b.season.gp).toBe(26);
    expect(b.career.gp).toBe(1_647);
  });

  it("knows ESPN's season totals are one game behind the log, and that the rest adds up", () => {
    expect(base().check).toEqual({ lag: 1, ok: true });
  });

  it("flags totals and a log that don't agree", () => {
    const b = buildBaseline({
      playerId: "1966",
      gameId: TONIGHT.id,
      gameDate: TONIGHT.date,
      seasonYear: 2027,
      career: totals({ pts: 43_873, reb: 0, ast: 0, tpm: 0, stl: 0, blk: 0, gp: 1_646 }),
      seasons: [
        { seasonYear: 2027, stats: totals({ pts: 455, reb: 175, ast: 175, tpm: 50, stl: 25, blk: 0, gp: 25 }) },
      ],
      current: season,
      past: new Map(),
    });
    expect(b.check.ok).toBe(false);
  });

  it("never counts tonight's game or the Cup final", () => {
    const b = base();
    expect(b.highs.season.pts?.value).toBe(18);
    expect(b.highs.career.pts?.value).toBe(25);
  });

  it("marks career highs incomplete when an earlier season's log is short or missing", () => {
    expect(base().complete).toBe(true);
    const short = buildBaseline({
      playerId: "1966",
      gameId: TONIGHT.id,
      gameDate: TONIGHT.date,
      seasonYear: 2027,
      career: totals({ pts: 43_873, reb: 0, ast: 0, tpm: 0, stl: 0, blk: 0, gp: 1_646 }),
      seasons: [
        { seasonYear: 2026, stats: totals({ pts: 1_500, reb: 500, ast: 500, tpm: 100, stl: 60, blk: 30, gp: 60 }) },
      ],
      current: season,
      past: new Map([[2026, games(59, { pts: 25 })]]),
    });
    expect(short.complete).toBe(false);
  });

  it("reads form over the last 10 games, into last season when this one has fewer", () => {
    const b = base();
    expect(b.form).toMatchObject({ basis: "recent", games: 10, spansSeasons: false });
    expect(b.form?.max?.pts).toBe(18);
    expect(b.form?.avg.pts).toBeCloseTo(17.9);
    const early = buildBaseline({
      playerId: "1966",
      gameId: TONIGHT.id,
      gameDate: TONIGHT.date,
      seasonYear: 2027,
      career: totals({ pts: 1_536, reb: 0, ast: 0, tpm: 0, stl: 0, blk: 0, gp: 62 }),
      seasons: [
        { seasonYear: 2026, stats: totals({ pts: 1_500, reb: 480, ast: 480, tpm: 120, stl: 60, blk: 0, gp: 60 }) },
        { seasonYear: 2027, stats: totals({ pts: 36, reb: 14, ast: 14, tpm: 4, stl: 2, blk: 0, gp: 2 }) },
      ],
      current: games(2, { pts: 18 }),
      past: new Map([[2026, games(60, { pts: 25, reb: 8, ast: 8, tpm: 2 })]]),
    });
    expect(early.form).toMatchObject({ games: 10, spansSeasons: true });
    expect(early.form?.max?.pts).toBe(25);
  });
});

describe("streaks", () => {
  const baselineFrom = (current: LogEntry[], past: LogEntry[] = [], pastGp = past.length) =>
    buildBaseline({
      playerId: "3945274",
      gameId: TONIGHT.id,
      gameDate: TONIGHT.date,
      seasonYear: 2027,
      career: totals({ pts: 9_000, reb: 3_000, ast: 2_000, tpm: 500, stl: 300, blk: 100, gp: 500 }),
      seasons: [
        { seasonYear: 2026, stats: totals({ pts: 0, reb: 0, ast: 0, tpm: 0, stl: 0, blk: 0, gp: pastGp }) },
        { seasonYear: 2027, stats: totals({ pts: 0, reb: 0, ast: 0, tpm: 0, stl: 0, blk: 0, gp: current.length }) },
      ],
      current,
      past: new Map([[2026, past]]),
    });

  it("counts straight games, newest back, and only streaks long enough to mention", () => {
    // Oldest first: a 14-point game, then six of 20 or more (two of 30 or more).
    const b = baselineFrom([
      game({ pts: 14 }),
      ...games(4, { pts: 22 }),
      game({ pts: 31, reb: 11 }),
      game({ pts: 30, reb: 12 }),
    ]);
    const keys = Object.fromEntries(b.streaks.map((s) => [s.key, s.length]));
    expect(keys.pts20).toBe(6);
    // Two 30-point games and two 10-rebound games are too few to mention.
    expect(keys.pts30).toBeUndefined();
    expect(keys.reb10).toBeUndefined();
  });

  it("runs across seasons whose game logs are whole", () => {
    const b = baselineFrom(games(3, { pts: 25 }), games(4, { pts: 24 }));
    expect(b.streaks.find((x) => x.key === "pts20")).toEqual({ key: "pts20", length: 7, atLeast: false });
  });

  it("stops at a season whose log is short, as 'at least': a missing game could have ended it", () => {
    // Last season's log has 4 of his 70 games.
    const b = baselineFrom(games(6, { pts: 25 }), games(4, { pts: 24 }), 70);
    expect(b.streaks.find((x) => x.key === "pts20")).toEqual({ key: "pts20", length: 6, atLeast: true });
    expect(b.complete).toBe(false);
  });
});

describe("reach", () => {
  const form = {
    basis: "recent" as const,
    games: 10,
    spansSeasons: false,
    avg: { pts: 24.3, reb: 5.2, ast: 6, tpm: 2.1, stl: 1, blk: 0.4 },
    max: { pts: 38, reb: 9, ast: 11, tpm: 5, stl: 3, blk: 2 },
  };

  it("is likely within his average, possible within his best of the last 10", () => {
    expect(reachOf(12, "pts", form)).toBe("likely");
    expect(reachOf(30, "pts", form)).toBe("possible");
    expect(reachOf(39, "pts", form)).toBeUndefined();
    expect(reachOf(9, "reb", form)).toBe("possible");
  });

  it("knows the next round number", () => {
    expect(nextRound("pts", 43_890)).toBe(44_000);
    expect(nextRound("pts", 44_000)).toBe(45_000);
    expect(nextRound("tpm", 4_339)).toBe(4_400);
    expect(nextRound("gp", 999)).toBe(1_000);
  });
});

/** A veteran 12 points from 20,000, on a scoring list with two names just ahead. */
function veteran() {
  const season = [...games(9, { pts: 24, reb: 6, ast: 5, tpm: 3 }), game({ pts: 31, reb: 6, ast: 5, tpm: 8 })];
  return buildBaseline({
    playerId: "3202",
    gameId: TONIGHT.id,
    gameDate: TONIGHT.date,
    seasonYear: 2027,
    career: totals({ pts: 19_988, reb: 4_995, ast: 3_000, tpm: 1_550, stl: 700, blk: 300, gp: 899 }),
    seasons: [
      { seasonYear: 2026, stats: totals({ pts: 1_800, reb: 450, ast: 400, tpm: 200, stl: 60, blk: 30, gp: 70 }) },
      { seasonYear: 2027, stats: totals({ pts: 247, reb: 60, ast: 50, tpm: 35, stl: 10, blk: 0, gp: 10 }) },
    ],
    current: season,
    past: new Map([[2026, games(70, { pts: 25, reb: 6, ast: 5, tpm: 3 })]]),
  });
}

const board: RankBoard = {
  stat: "pts",
  source: "List of NBA career scoring leaders",
  asOf: "2026-12-27",
  leaders: [
    { espnId: "1", name: "Dominique Wilkins", total: 26_668, active: false },
    { espnId: "2", name: "Pau Gasol", total: 20_894, active: false },
    { espnId: "3", name: "Chris Bosh", total: 17_189, active: false },
    { espnId: "3202", name: "Our Player", total: 19_900, active: true },
    { espnId: "4", name: "Joe Dumars", total: 20_000, active: false },
    { espnId: "5", name: "Ray Allen", total: 24_505, active: false },
    { espnId: "6", name: "Vince Carter", total: 20_010, active: false },
  ],
};

describe("pregameItems", () => {
  it("lists the round numbers, ranks, highs and streaks within reach", () => {
    const b = veteran();
    expect(b.career.pts).toBe(19_988);
    const items = pregameItems(b, [board]);
    const threshold = items.find((i) => i.kind === "threshold" && i.stat === "pts");
    expect(threshold).toMatchObject({ target: 20_000, needed: 12, reach: "likely" });
    // 5 rebounds from 5,000 with a best of 6 in his last 10: possible.
    expect(items.find((i) => i.kind === "threshold" && i.stat === "reb")).toMatchObject({
      needed: 5,
      reach: "likely",
    });
    // Games played: 899 -> 900.
    expect(items.find((i) => i.kind === "threshold" && i.stat === "gp")).toMatchObject({ target: 900, needed: 1 });
    const ranks = items.filter((i) => i.kind === "rank");
    // Dumars (20,000) needs 13, Carter (20,010) needs 23, both within his best of 31; Gasol needs 907.
    expect(ranks.map((r) => r.kind === "rank" && [r.other.name, r.needed, r.rank, r.reach])).toEqual([
      ["Joe Dumars", 13, 5, "likely"],
      ["Vince Carter", 23, 4, "likely"],
    ]);
    // His career high of 8 threes came in his last 10 games: tying it is possible.
    expect(items.find((i) => i.kind === "high" && i.stat === "tpm")).toMatchObject({
      scope: "career",
      high: { value: 8 },
      reach: "possible",
    });
    expect(items.find((i) => i.kind === "streak" && i.streak.key === "pts20")).toMatchObject({
      streak: { length: 80 },
      reach: "likely",
    });
  });

  it("lists nothing for a player ruled out", () => {
    expect(pregameItems(veteran(), [board], true)).toEqual([]);
  });
});

describe("liveAlerts", () => {
  const line = (l: Partial<Record<"pts" | "reb" | "ast" | "tpm" | "stl" | "blk" | "min", number>>) => ({
    pts: 0,
    reb: 0,
    ast: 0,
    tpm: 0,
    stl: 0,
    blk: 0,
    min: 12,
    ...l,
  });

  it("flags the round number, the names passed and tied, and the career high tied", () => {
    const alerts = liveAlerts(veteran(), line({ pts: 22, tpm: 8, reb: 3 }), "in", [board]);
    const by = (kind: string, status: string) => alerts.filter((a) => a.kind === kind && a.status === status);
    expect(by("threshold", "reached")[0]).toMatchObject({ stat: "pts", target: 20_000, total: 20_010 });
    expect(by("threshold", "reached").find((a) => a.kind === "threshold" && a.stat === "gp")).toMatchObject({
      target: 900,
    });
    expect(by("rank", "passed").map((a) => a.kind === "rank" && a.other.name)).toEqual(["Joe Dumars"]);
    expect(by("rank", "tied")[0]).toMatchObject({ other: { name: "Vince Carter" }, rank: 4 });
    expect(by("high", "tied")[0]).toMatchObject({ stat: "tpm", scope: "career", tonight: 8 });
    // 2 rebounds from 5,000 is close.
    expect(by("threshold", "near").find((a) => a.kind === "threshold" && a.stat === "reb")).toMatchObject({
      needed: 2,
    });
  });

  it("flags a career high broken as the one alert for that stat", () => {
    const alerts = liveAlerts(veteran(), line({ pts: 20, tpm: 9 }), "in", [board]);
    const highs = alerts.filter((a) => a.kind === "high" && a.stat === "tpm");
    expect(highs).toEqual([expect.objectContaining({ status: "broken", scope: "career", alsoSeason: true })]);
    expect(alerts[0]).toMatchObject({ kind: "high", status: "broken" });
  });

  it("keeps a streak going, or ends it at the final", () => {
    const going = liveAlerts(veteran(), line({ pts: 20 }), "in", [board]);
    expect(going.find((a) => a.kind === "streak" && a.streak.key === "pts20")).toMatchObject({
      status: "extended",
      streak: { length: 81 },
    });
    const short = liveAlerts(veteran(), line({ pts: 14 }), "in", [board]);
    expect(short.find((a) => a.kind === "streak" && a.streak.key === "pts20")).toMatchObject({
      status: "near",
      needed: 6,
    });
    const ended = liveAlerts(veteran(), line({ pts: 14 }), "post", [board]);
    expect(ended.find((a) => a.kind === "streak" && a.streak.key === "pts20")).toMatchObject({ status: "ended" });
  });

  it("says nothing before he plays", () => {
    expect(liveAlerts(veteran(), line({ min: 0 }), "in", [board])).toEqual([]);
    expect(liveAlerts(veteran(), line({ pts: 30 }), "pre", [board])).toEqual([]);
  });
});

/** The no-break space the lines put between a number and its unit, written as a plain one here. */
const plain = (text: string) => text.replaceAll("\u00a0", " ");

describe("describe", () => {
  const ctx = (locale: "en" | "zh"): DescribeContext => ({
    t: createTranslator(locale === "zh" ? zh : en),
    locale,
    timeZone: "Asia/Shanghai",
    name: () => (locale === "zh" ? "勒布朗·詹姆斯" : "LeBron James"),
    otherName: (o) => o.name,
  });

  it("writes round ten thousands the way the Chinese press does", () => {
    expect(plain(amount("pts", 45_000, ctx("zh")))).toBe("4.5 万分");
    expect(plain(amount("pts", 12, ctx("zh")))).toBe("12 分");
    expect(plain(amount("tpm", 4_400, ctx("zh")))).toBe("4,400 记三分");
    expect(plain(amount("pts", 1, ctx("en")))).toBe("1 point");
    expect(plain(amount("pts", 45_000, ctx("en")))).toBe("45,000 points");
  });

  it("gives the line and its basis: the totals, the rule, the source and when it was read", () => {
    const b = veteran();
    const item = pregameItems(b, [board]).find((i) => i.kind === "threshold" && i.stat === "pts")!;
    const zhText = describeItem(item, b, "2027-01-02T02:32:00.000Z", ctx("zh"));
    expect(plain(zhText.text)).toBe("勒布朗·詹姆斯距生涯 2 万分还差 12 分");
    expect(zhText.basis.map(plain)).toEqual([
      "生涯 19,988 分：ESPN 截至上季 19,741 分，加本季 10 场 247 分",
      "近 10 场场均 24.7 分，单场最高 31 分",
      "ESPN 数据读取于 1月2日 10:32",
    ]);
    const enText = describeItem(item, b, "2027-01-02T02:32:00.000Z", ctx("en"));
    expect(plain(enText.text)).toBe("LeBron James needs 12 points for 20,000 points in his career");
  });

  it("keeps one short key line in view: the career total and his form", () => {
    const b = veteran();
    const item = pregameItems(b, [board]).find((i) => i.kind === "threshold" && i.stat === "pts")!;
    expect(plain(describeItem(item, b, "2027-01-02T02:32:00.000Z", ctx("zh")).key.join(" · "))).toBe(
      "生涯 19,988 分 · 近 10 场场均 24.7 分",
    );
    expect(plain(describeItem(item, b, "2027-01-02T02:32:00.000Z", ctx("en")).key.join(" · "))).toBe(
      "Career 19,988 points · Last 10: 24.7 points a game",
    );
  });

  it("names the opponent of a high in the page's language, never ESPN's code", () => {
    const b = veteran();
    const high = pregameItems(b, [board]).find((i) => i.kind === "high" && i.stat === "tpm")!;
    const zhText = describeItem(high, b, "2027-01-02T02:32:00.000Z", ctx("zh"));
    expect(zhText.key.join(" ")).toContain("对阵凯尔特人");
    expect(zhText.basis.join(" ")).toContain("对阵凯尔特人");
    const enText = describeItem(high, b, "2027-01-02T02:32:00.000Z", ctx("en"));
    expect(enText.key.join(" ")).toContain("vs Celtics");
    for (const line of [...zhText.key, ...zhText.basis, ...enText.key, ...enText.basis])
      expect(line).not.toMatch(/\bBOS\b/);
  });

  it("says where an all-time list is from without an English title on the Chinese page, with the date written out", () => {
    const b = veteran();
    const rank = pregameItems(b, [board]).find((i) => i.kind === "rank")!;
    const zhBasis = describeItem(rank, b, "2027-01-02T02:32:00.000Z", ctx("zh")).basis.map(plain);
    expect(zhBasis).toContain("历史榜：英文维基百科 NBA 历史得分榜，截至 2026年12月27日；在役球员总数为 ESPN 实时数据");
    expect(zhBasis.join(" ")).not.toMatch(/List of|Wikipedia|2026-12-27/);
    const enBasis = describeItem(rank, b, "2027-01-02T02:32:00.000Z", ctx("en")).basis.map(plain);
    expect(enBasis).toContain(
      'All-time list: Wikipedia, "List of NBA career scoring leaders", as of Dec 27, 2026; active players\' totals live from ESPN',
    );
    const espn = describeItem(
      { ...rank, board: { ...board, source: "ESPN", asOf: undefined, since: 2001 } } as typeof rank,
      b,
      "2027-01-02T02:32:00.000Z",
      ctx("zh"),
    );
    expect(espn.basis.map(plain)).toContain("历史榜：2000-01 赛季起的 ESPN 数据累计；在役球员总数为 ESPN 实时数据");
  });

  it("writes the injury report's status in Chinese", () => {
    const b = veteran();
    const item = pregameItems(b, [board]).find((i) => i.kind === "threshold")!;
    expect(describeItem(item, b, "2027-01-02T02:32:00.000Z", ctx("zh"), "Day-To-Day").warnings).toContain(
      "伤病报告：每日观察",
    );
  });

  it("says when the other name on the list is still active, and tonight's line", () => {
    const b = veteran();
    const active: RankBoard = {
      ...board,
      leaders: [{ espnId: "9", name: "Kevin Durant", total: 20_000, active: true }],
    };
    const passed = liveAlerts(b, { pts: 30, reb: 0, ast: 0, tpm: 0, stl: 0, blk: 0, min: 30 }, "in", [active]).find(
      (a) => a.kind === "rank",
    )!;
    const text = describeAlert(passed, b, "2027-01-02T02:32:00.000Z", ctx("zh"));
    expect(plain(text.text)).toBe("勒布朗·詹姆斯超越Kevin Durant，升至历史得分榜第 1 位");
    expect(text.warnings).toEqual(["Kevin Durant仍在役，其总数还会变化"]);
  });
});

describe("opponentName", () => {
  it("is the team's short name by its code, a former franchise's by its name, else the id's, else the code", () => {
    expect(opponentName({ abbreviation: "UTAH" }, "zh")).toBe("爵士");
    expect(opponentName({ abbreviation: "NO" }, "en")).toBe("Pelicans");
    expect(opponentName({ id: "25", abbreviation: "SEA", name: "Seattle SuperSonics" }, "zh")).toBe("西雅图超音速");
    expect(opponentName({ id: "25", abbreviation: "SEA", name: "Seattle SuperSonics" }, "en")).toBe(
      "Seattle SuperSonics",
    );
    expect(opponentName({ id: "8", abbreviation: "XYZ" }, "zh")).toBe("活塞");
    expect(opponentName({ abbreviation: "MEL" }, "zh")).toBe("MEL");
  });
});
