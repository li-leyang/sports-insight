import { describe, expect, it } from "vitest";
import type { NewsItem, Story } from "@/features/brief/model";
import {
  EMPTY_CARDS,
  MAX_TRIES,
  parseTradeCard,
  readTradeCards,
  type TradeCard,
  tradeCardPrompt,
  tradeToCard,
  withCard,
  withFailure,
} from "@/features/brief/trade-card";

const now = new Date("2026-12-29T22:00:00Z").getTime();
const item = (over: Partial<NewsItem>): NewsItem => ({
  id: "hr:1",
  source: "hoopsrumors",
  kind: "news",
  topic: "trade",
  title: "Wizards To Trade Anthony Davis To Warriors",
  summary: "The Wizards are trading Anthony Davis to Golden State, reports Shams Charania of ESPN.",
  publishedAt: "2026-12-29T18:25:00Z",
  reporter: "Shams Charania",
  players: ["6583", "6589"],
  teams: ["27", "9"],
  ...over,
});
const story = (over: Partial<Story> = {}): Story & { itemRows: NewsItem[] } => ({
  id: "ad",
  topic: "trade",
  status: "report",
  headlineId: "hr:1",
  players: ["6583", "6589"],
  teams: ["27", "9"],
  firstAt: "2026-12-29T18:25:00Z",
  lastAt: "2026-12-29T21:00:00Z",
  firstReporter: "Shams Charania",
  outlets: 5,
  score: 20,
  heat: {},
  items: ["hr:1"],
  itemRows: [item({})],
  ...over,
});
const fame = (id: string) => ({ "6583": 60 })[id] ?? 0;

const text = {
  summary: "据 Shams Charania 报道，勇士送出格林等人换来戴维斯。",
  grades: [
    { team: "9", grade: "B+", reason: "冲击季后赛。" },
    { team: "27", grade: "B", reason: "换来远期首轮。" },
  ],
  risk: "戴维斯的伤病。",
};
const card = (storyId: string): TradeCard => ({ storyId, model: "gemini-helium", at: "x", zh: text, en: text });

describe("tradeToCard", () => {
  it("picks a fresh star trade Shams reported or ESPN lists, once", () => {
    expect(tradeToCard([story()], EMPTY_CARDS, fame, now)?.id).toBe("ad");
    expect(tradeToCard([story({ status: "official", firstReporter: undefined })], EMPTY_CARDS, fame, now)?.id).toBe(
      "ad",
    );
    expect(tradeToCard([story()], withCard(EMPTY_CARDS, card("ad")), fame, now)).toBeUndefined();
  });

  it("skips rumors, other insiders' reports, small and old trades, and one that failed too often", () => {
    expect(tradeToCard([story({ firstReporter: undefined })], EMPTY_CARDS, fame, now)).toBeUndefined();
    expect(tradeToCard([story({ firstReporter: "Marc Stein" })], EMPTY_CARDS, fame, now)).toBeUndefined();
    expect(tradeToCard([story({ players: ["1"], outlets: 2 })], EMPTY_CARDS, fame, now)).toBeUndefined();
    expect(tradeToCard([story({ players: ["1"], outlets: 3 })], EMPTY_CARDS, fame, now)?.id).toBe("ad");
    expect(tradeToCard([story({ firstAt: "2026-12-28T12:00:00Z" })], EMPTY_CARDS, fame, now)).toBeUndefined();
    expect(tradeToCard([story({ topic: "signing" })], EMPTY_CARDS, fame, now)).toBeUndefined();
    let cards = EMPTY_CARDS;
    for (let i = 0; i < MAX_TRIES; i++) cards = withFailure(cards, "ad");
    expect(tradeToCard([story()], cards, fame, now)).toBeUndefined();
  });
});

describe("the prompt and the answer", () => {
  it("gives the status, the teams, contracts, the cap lines and the outlets' words", () => {
    const prompt = tradeCardPrompt(
      story(),
      [
        { id: "9", en: "Warriors", zh: "勇士", payroll: "$218,529,427, over the first apron" },
        { id: "27", en: "Wizards", zh: "奇才" },
      ],
      [{ name: "Anthony Davis", contract: "$58,456,566 this season" }],
      "cap $164,961,000",
      (id) => (id === "hoopsrumors" ? "Hoops Rumors" : id),
    );
    expect(prompt).toContain("Shams Charania 报道，尚待官方确认");
    expect(prompt).toContain("- 9：Warriors / 勇士；$218,529,427, over the first apron");
    expect(prompt).toContain("- Anthony Davis；合同：$58,456,566 this season");
    expect(prompt).toContain("cap $164,961,000");
    expect(prompt).toContain(
      "- Hoops Rumors（2026-12-29，Shams Charania）Wizards To Trade Anthony Davis To Warriors：",
    );
  });

  it("keeps an answer that grades each team in the trade once, without long dashes", () => {
    const answer = { zh: { ...text, risk: "伤病\u2014年龄。" }, en: text };
    expect(parseTradeCard(answer, ["27", "9"])?.zh.risk).toBe("伤病, 年龄。");
    expect(parseTradeCard({ zh: text, en: { ...text, grades: [text.grades[0], text.grades[0]] } }, ["27", "9"])).toBe(
      undefined,
    );
    expect(parseTradeCard({ zh: text, en: text }, ["27", "13"])).toBeUndefined();
    expect(
      parseTradeCard({ zh: { ...text, grades: [{ ...text.grades[0], grade: "Excellent" }] }, en: text }, ["9"]),
    ).toBe(undefined);
  });

  it("stores the latest cards, and reads back only what parses", () => {
    const stored = withCard(withFailure(EMPTY_CARDS, "ad"), card("ad"));
    expect(stored.failed).toEqual({});
    expect(readTradeCards(JSON.parse(JSON.stringify(stored))).cards.map((c) => c.storyId)).toEqual(["ad"]);
    expect(readTradeCards({ cards: [{ storyId: "x" }], failed: {} }).cards).toEqual([]);
    expect(readTradeCards(undefined)).toEqual(EMPTY_CARDS);
  });
});
