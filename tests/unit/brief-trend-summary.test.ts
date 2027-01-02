import { describe, expect, it } from "vitest";
import type { NewsItem, Story } from "@/features/brief/model";
import type { NameEntry } from "@/features/brief/translate";
import {
  DAILY_CALLS,
  factsFor,
  groundEvents,
  hashFacts,
  isDue,
  MAX_TRIES,
  nextMemo,
  numbersIn,
  pendingTrends,
  problemOf,
  readMemo,
  readSummaries,
  REST_GAP_MS,
  summaryPrompt,
  type SummaryMemo,
  TOP_GAP_MS,
  type TrendFacts,
} from "@/features/brief/trend-summary";
import type { BoxScore, Game } from "@/lib/nba/types";

const NOW = Date.UTC(2026, 11, 30, 11);
const HOUR = 3_600_000;
const ago = (hours: number) => new Date(NOW - hours * HOUR).toISOString();
const DAY = "2026-12-30";

const davis: NameEntry = { en: "Anthony Davis", zh: "安东尼·戴维斯", enShort: "Davis", zhShort: "戴维斯" };
const green: NameEntry = { en: "Draymond Green", zh: "德雷蒙德·格林", enShort: "Green", zhShort: "格林" };
const warriors: NameEntry = { en: "Warriors", zh: "勇士", enShort: "Warriors", zhShort: "勇士" };

// From the news job's facts for the trade on 30 December 2026.
const trade: TrendFacts = {
  id: "story:trade",
  term: "奇才将浓眉交易到勇士，得到追梦波神穆迪和2032勇士首轮签",
  also: ["追梦结束14年勇士生涯", "Draymond"],
  facts: [
    "2026-12-29 athletic: Wizards trade Anthony Davis to Warriors for package that includes Draymond Green: Sources | The Warriors send Green, Kristaps Porzingis, Moses Moody and an unprotected 2032 first-round pick. | 中文: 消息人士：奇才将安东尼·戴维斯交易至勇士，换取包含德雷蒙德·格林等筹码",
  ],
  names: [davis, green, warriors],
};

describe("the facts behind a trend", () => {
  const item = (id: string, over: Partial<NewsItem> = {}): NewsItem => ({
    id,
    source: "espn",
    kind: "news",
    topic: "other",
    title: `Headline ${id}`,
    publishedAt: ago(3),
    players: [],
    teams: [],
    ...over,
  });
  const story = (id: string, items: NewsItem[], over: Partial<Story> = {}): Story & { itemRows: NewsItem[] } => ({
    id,
    topic: "other",
    status: "report",
    headlineId: items[0].id,
    players: [],
    teams: [],
    firstAt: ago(5),
    lastAt: ago(3),
    outlets: items.length,
    score: 12,
    heat: {},
    items: items.map((i) => i.id),
    itemRows: items,
    ...over,
  });
  const side = (id: string, score: number, winner: boolean) => ({
    team: { id, abbreviation: id, name: id, shortName: id, logo: "" },
    score,
    winner,
  });
  const game: Game = {
    id: "401",
    date: ago(14),
    name: "Heat at Mavericks",
    state: "post",
    statusDetail: "Final",
    home: side("6", 115, true),
    away: side("14", 99, false),
    neutralSite: false,
    broadcasts: [],
  };
  const line = {
    reb: 11,
    ast: 10,
    stl: 1,
    blk: 0,
    fgm: 13,
    fga: 29,
    tpm: 3,
    tpa: 8,
    ftm: 10,
    fta: 12,
    tov: 3,
    oreb: 1,
    dreb: 10,
    pf: 2,
  };
  const box = {
    gameId: "401",
    date: game.date,
    season: 2027,
    seasonType: 2,
    teams: [
      { id: "6", players: [{ id: "5041939", name: "Cooper Flagg", pts: 39, min: 38, ...line }] },
      { id: "14", players: [{ id: "4395725", name: "Tyler Herro", pts: 12, min: 30, ...line }] },
    ],
  } as unknown as BoxScore;
  const names = { player: () => undefined, team: (id: string) => ({ "6": "Mavericks", "14": "Heat" })[id] };

  it("makes a game of its final score and best lines, and a story about it part of the game", () => {
    const recap = item("recap", { title: "Cooper Flagg scores 39 as Mavs beat Heat", topic: "game", gameId: "401" });
    const events = groundEvents(
      [story("recap", [recap], { topic: "game", gameId: "401", players: ["5041939"] })],
      [game],
      [box],
      names,
      NOW,
    );
    expect(events).toHaveLength(1);
    expect(events[0].id).toBe("game:401");
    expect(events[0].facts).toEqual([
      "2026-12-29 final: Mavericks 115, Heat 99 (at home)",
      "Cooper Flagg (Mavericks): 39 pts, 11 reb, 10 ast, 1 stl, 0 blk, 13-29 FG, 3-8 3PT, 38 min",
      "Tyler Herro (Heat): 12 pts, 11 reb, 10 ast, 1 stl, 0 blk, 13-29 FG, 3-8 3PT, 30 min",
      "2026-12-30 espn: Cooper Flagg scores 39 as Mavs beat Heat",
    ]);
    expect(events[0].players).toEqual(["5041939"]);
  });

  it("gives a story its headline with the dek and the Chinese, then the latest of other outlets", () => {
    const head = item("a", {
      source: "athletic",
      title: "Wizards trade Anthony Davis to Warriors",
      summary: "The deal  sends Green east.",
      zh: { title: "奇才将戴维斯交易至勇士", model: "m" },
    });
    const later = item("b", { source: "hoopsrumors", title: "Warriors trade for Davis", publishedAt: ago(1) });
    const same = item("c", { source: "athletic", title: "More from The Athletic", publishedAt: ago(0.5) });
    const [e] = groundEvents([story("a", [head, later, same], { topic: "trade" })], [], [], names, NOW);
    expect(e.id).toBe("story:a");
    expect(e.topic).toBe("trade");
    expect(e.facts).toEqual([
      "2026-12-30 athletic: Wizards trade Anthony Davis to Warriors | The deal sends Green east. | 中文: 奇才将戴维斯交易至勇士",
      "2026-12-30 hoopsrumors: Warriors trade for Davis",
    ]);
  });

  it("reads what an 'other' story is about from its headline, and leaves out old stories and games", () => {
    const grades = item("g", { title: "LeBron James ties Gary Payton for fifth on the NBA's steals list" });
    const old = item("o", { title: "Old news" });
    const events = groundEvents(
      [story("g", [grades]), story("o", [old], { lastAt: ago(60) })],
      [{ ...game, date: ago(50) }],
      [],
      names,
      NOW,
    );
    expect(events.map((e) => [e.id, e.topic])).toEqual([["story:g", "record"]]);
  });

  it("adds the first line of the other stories in the family", () => {
    const events = [
      {
        id: "story:trade",
        topic: "trade" as const,
        players: ["6583", "6589"],
        teams: [],
        at: NOW,
        weight: 24,
        facts: ["trade 1", "trade 2"],
      },
      {
        id: "story:grades",
        topic: "trade" as const,
        players: ["6583"],
        teams: [],
        at: NOW,
        weight: 15,
        facts: ["grades 1", "grades 2"],
      },
      {
        id: "story:knee",
        topic: "injury" as const,
        players: ["3975"],
        teams: [],
        at: NOW,
        weight: 22,
        facts: ["knee"],
      },
    ];
    expect(factsFor("story:grades", events)).toEqual(["grades 1", "grades 2", "trade 1"]);
    expect(factsFor("story:knee", events)).toEqual(["knee"]);
    expect(factsFor("story:none", events)).toEqual([]);
  });
});

describe("a summary's checks", () => {
  it("reads numbers as written, without thousands separators", () => {
    expect(numbersIn("13,152 replies, 1.78亿, 2032年首轮签, 115-99")).toEqual(["13152", "1.78", "2032", "115", "99"]);
  });

  it("takes one that says what the facts say in the site's names", () => {
    expect(
      problemOf(
        "据报道，奇才将安东尼·戴维斯交易至勇士，换来德雷蒙德·格林和2032年首轮签。",
        "The Wizards reportedly traded Anthony Davis to the Warriors for Draymond Green and a 2032 first.",
        trade,
      ),
    ).toBeUndefined();
  });

  it.each([
    ["no Chinese", "Davis traded", "Davis traded."],
    ["no English", "戴维斯被交易。", "戴维斯被交易。"],
    ["too long", `${"戴维斯".repeat(40)}。`, "Davis was traded."],
    ["more than two sentences", "戴维斯被交易。格林离队。勇士换帅。", "Davis was traded."],
    ["number 2031 not in the facts", "戴维斯被交易，勇士送出2031年首轮签。", "Davis was traded for a 2031 first."],
    ["number 3 not in the facts", "勇士送出3名球员换来戴维斯。", "The Warriors sent 3 players for Davis."],
    ["Anthony Davis not as 安东尼·戴维斯", "浓眉哥被交易到勇士。", "Davis was traded to the Warriors."],
    ["Anthony Davis left in English", "Anthony Davis被交易到勇士。", "Anthony Davis was traded to the Warriors."],
  ])("refuses one with %s", (problem, zh, en) => {
    expect(problemOf(zh, en, trade)).toBe(problem);
  });

  it("keeps the answers that pass, an unclear one as unclear, and counts the rest as bad", () => {
    const other: TrendFacts = {
      id: "story:other",
      term: "Curry",
      also: [],
      facts: ["2026-12-29 espn: Curry day-to-day"],
      names: [],
    };
    const third: TrendFacts = { ...other, id: "story:third" };
    const fourth: TrendFacts = { ...other, id: "story:fourth" };
    const read = readSummaries(
      {
        trends: [
          {
            key: "1",
            unclear: false,
            zh: "据报道，奇才将戴维斯交易至勇士。",
            en: "The Wizards reportedly traded Davis to the Warriors.",
          },
          { key: "2", unclear: true, zh: "", en: "" },
          { key: "3", unclear: false, zh: "库里缺阵5场。", en: "Curry will miss 5 games." },
        ],
      },
      [trade, other, third, fourth],
    );
    expect(read.ok.get("story:trade")).toEqual({
      zh: "据报道，奇才将戴维斯交易至勇士。",
      en: "The Wizards reportedly traded Davis to the Warriors.",
    });
    expect(read.ok.get("story:other")).toEqual({ unclear: true });
    expect(read.bad).toEqual(["story:third", "story:fourth"]);
    expect(readSummaries("not json", [trade]).bad).toEqual(["story:trade"]);
  });

  it("puts in the site's names for those left in English before checking", () => {
    const answer = {
      trends: [
        {
          key: "1",
          unclear: false,
          zh: "据报道，奇才将 Anthony Davis 交易至勇士。",
          en: "The Wizards reportedly traded Davis.",
        },
      ],
    };
    expect(readSummaries(answer, [trade]).bad).toEqual(["story:trade"]);
    const read = readSummaries(answer, [trade], (zh) => zh.replace(" Anthony Davis ", "安东尼·戴维斯"));
    expect(read.ok.get("story:trade")).toEqual({
      zh: "据报道，奇才将安东尼·戴维斯交易至勇士。",
      en: "The Wizards reportedly traded Davis.",
    });
  });
});

describe("when to write", () => {
  const memo = (over: Partial<SummaryMemo> = {}): SummaryMemo => ({ summaries: {}, tries: {}, ...over });

  it("writes a trend that is new or whose facts changed, not one failed twice on the same facts", () => {
    const changed = { ...trade, id: "story:changed" };
    const failed = { ...trade, id: "story:failed" };
    const m = memo({
      summaries: {
        "story:trade": { hash: hashFacts(trade.facts), zh: "z", en: "e", model: "m", at: ago(1) },
        "story:changed": { hash: hashFacts(["older facts"]), zh: "z", en: "e", model: "m", at: ago(1) },
      },
      tries: { "story:failed": { hash: hashFacts(failed.facts), n: MAX_TRIES } },
    });
    const fresh = { ...trade, id: "story:fresh" };
    expect(pendingTrends([trade, changed, failed, fresh], m).map((t) => t.id)).toEqual([
      "story:changed",
      "story:fresh",
    ]);
  });

  it("asks every run while one of the first trends waits, hourly for the rest, and not past the day's requests", () => {
    const last = (minutes: number) => memo({ lastCallAt: new Date(NOW - minutes * 60_000).toISOString() });
    expect(isDue({ top: 0, total: 0 }, memo(), NOW, DAY)).toBe(false);
    expect(isDue({ top: 1, total: 1 }, memo(), NOW, DAY)).toBe(true);
    expect(isDue({ top: 1, total: 1 }, last(TOP_GAP_MS / 60_000 - 1), NOW, DAY)).toBe(false);
    expect(isDue({ top: 1, total: 1 }, last(TOP_GAP_MS / 60_000), NOW, DAY)).toBe(true);
    expect(isDue({ top: 0, total: 3 }, last(30), NOW, DAY)).toBe(false);
    expect(isDue({ top: 0, total: 3 }, last(REST_GAP_MS / 60_000), NOW, DAY)).toBe(true);
    expect(isDue({ top: 1, total: 1 }, memo({ calls: { day: DAY, n: DAILY_CALLS } }), NOW, DAY)).toBe(false);
    expect(isDue({ top: 1, total: 1 }, memo({ calls: { day: "2026-12-29", n: DAILY_CALLS } }), NOW, DAY)).toBe(true);
    expect(isDue({ top: 1, total: 1 }, memo({ retryAt: new Date(NOW + 60_000).toISOString() }), NOW, DAY)).toBe(false);
  });

  it("remembers what it wrote and what failed, counts the day's requests, and forgets trends gone a day", () => {
    const before = memo({
      summaries: {
        "story:gone": { hash: "x", zh: "z", en: "e", model: "m", at: ago(30) },
        "story:recent": { hash: "x", zh: "z", en: "e", model: "m", at: ago(2) },
      },
      tries: { "story:gone": { hash: "x", n: 1 } },
      calls: { day: DAY, n: 3 },
    });
    const bad = { ...trade, id: "story:bad" };
    const after = nextMemo(before, {
      now: new Date(NOW).toISOString(),
      pacificDay: DAY,
      asked: true,
      written: [{ trend: trade, answer: { zh: "中文。", en: "English." }, model: "gemini-3.5-flash-lite" }],
      bad: [bad],
      current: ["story:trade", "story:bad"],
    });
    expect(Object.keys(after.summaries).sort()).toEqual(["story:recent", "story:trade"]);
    expect(after.summaries["story:trade"]).toMatchObject({
      hash: hashFacts(trade.facts),
      zh: "中文。",
      en: "English.",
    });
    expect(after.tries).toEqual({ "story:bad": { hash: hashFacts(bad.facts), n: 1 } });
    expect(after.calls).toEqual({ day: DAY, n: 4 });
    expect(after.lastCallAt).toBe(new Date(NOW).toISOString());
    // A new day counts from one.
    expect(
      nextMemo(after, { now: ago(-20), pacificDay: "2026-12-31", asked: true, written: [], bad: [], current: [] })
        .calls,
    ).toEqual({
      day: "2026-12-31",
      n: 1,
    });
  });

  it("reads back what it stored, and nothing from a shape it doesn't know", () => {
    expect(readMemo(undefined)).toEqual({ summaries: {}, tries: {} });
    expect(readMemo({ summaries: { a: { hash: "h", model: "m", at: ago(1) }, b: 3 }, lastCallAt: "never" })).toEqual({
      summaries: { a: { hash: "h", model: "m", at: ago(1) } },
      tries: {},
    });
  });
});

describe("the request", () => {
  it("gives the site's names once, and every trend a short key with its words and facts", () => {
    const prompt = summaryPrompt([trade, { ...trade, id: "story:b", also: [] }]);
    expect(prompt).toContain("- Anthony Davis = 安东尼·戴维斯 (alone: Davis = 戴维斯)");
    expect(prompt).toContain("- Warriors = 勇士\n");
    expect(prompt.match(/Anthony Davis =/g)).toHaveLength(1);
    const trends = JSON.parse(prompt.slice(prompt.indexOf("Trends:\n") + 8));
    expect(trends.map((t: { key: string }) => t.key)).toEqual(["1", "2"]);
    expect(trends[0]).toMatchObject({ trending: trade.term, alsoTrending: trade.also, facts: trade.facts });
    expect(trends[1].alsoTrending).toBeUndefined();
  });
});
