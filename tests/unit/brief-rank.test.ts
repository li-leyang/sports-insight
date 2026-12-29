import { describe, expect, it } from "vitest";
import type { NewsItem, Story } from "@/features/brief/model";
import { kindScore, liveScore, MY_GAMES_BOOST, type RankContext, storyScore } from "@/features/brief/rank";

const ctx = (over: Partial<RankContext> = {}): RankContext => ({
  fame: (id) => ({ "3975": 78, "4433247": 21 })[id] ?? 0,
  weight: (s) => ({ espn: 5, yahoo: 1, hoopsrumors: 4 })[s] ?? 1,
  heat: () => ({}),
  playingSoon: new Set(),
  ...over,
});

const story = (over: Partial<Story> = {}): Omit<Story, "score" | "heat"> => ({
  id: "s",
  topic: "other",
  status: "official",
  headlineId: "s",
  players: [],
  teams: [],
  firstAt: "2026-12-28T12:00:00Z",
  lastAt: "2026-12-28T12:00:00Z",
  outlets: 1,
  items: ["s"],
  ...over,
});
const items = (...sources: string[]) => sources.map((source) => ({ source }) as NewsItem);

describe("kindScore", () => {
  it("puts trades first, an official one over a report", () => {
    expect(kindScore(story({ topic: "trade" }), ctx())).toBe(10);
    expect(kindScore(story({ topic: "trade", status: "report" }), ctx())).toBe(8);
    expect(kindScore(story({ topic: "signing" }), ctx())).toBe(5);
    expect(kindScore(story({ topic: "game" }), ctx())).toBe(3);
    expect(kindScore(story(), ctx())).toBe(2);
  });

  it("lifts an injury of a star, or of a team playing soon", () => {
    expect(kindScore(story({ topic: "injury", players: ["4433247"] }), ctx())).toBe(4);
    expect(kindScore(story({ topic: "injury", players: ["3975"] }), ctx())).toBe(8);
    expect(
      kindScore(story({ topic: "injury", players: ["4433247"], teams: ["16"] }), ctx({ playingSoon: new Set(["16"]) })),
    ).toBe(8);
  });
});

describe("storyScore", () => {
  it("adds fame, outlets, the heaviest source and heat", () => {
    const base = storyScore(story({ players: ["4433247"] }), items("yahoo"), ctx()).score;
    const more = storyScore(story({ players: ["4433247"], outlets: 4 }), items("yahoo", "espn"), ctx()).score;
    // Four outlets: +1.5 * log2(4) = 3; ESPN over Yahoo: +0.4 * (5 - 1).
    expect(more - base).toBeCloseTo(3 + 1.6, 5);
    const famous = storyScore(story({ players: ["3975"] }), items("yahoo"), ctx()).score;
    expect(famous - storyScore(story(), items("yahoo"), ctx()).score).toBeCloseTo(3, 5);
  });

  it("caps the hot lists' say", () => {
    const hot = ctx({ heat: () => ({ zh: 10, x: 10 }) });
    const { score, heat } = storyScore(story(), items("yahoo"), hot);
    expect(heat).toEqual({ zh: 10, x: 10 });
    expect(score - storyScore(story(), items("yahoo"), ctx()).score).toBeCloseTo(4.5, 5);
  });
});

describe("liveScore", () => {
  const now = new Date("2026-12-28T12:00:00Z").getTime();
  const s = { score: 10, teams: ["9"], lastAt: "2026-12-28T12:00:00Z" };

  it("halves every 12 hours", () => {
    expect(liveScore(s, now, new Set())).toBe(10);
    expect(liveScore({ ...s, lastAt: "2026-12-28T00:00:00Z" }, now, new Set())).toBeCloseTo(5, 5);
  });

  it("lifts a story about a team in her games", () => {
    expect(liveScore(s, now, new Set(["9"]))).toBe(10 + MY_GAMES_BOOST);
  });

  it("does not grow for a story from the future", () => {
    expect(liveScore({ ...s, lastAt: "2026-12-28T13:00:00Z" }, now, new Set())).toBe(10);
  });
});
